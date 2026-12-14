import {
  computeDistributionStats,
  createRng,
  samplePert,
  samplePoisson,
} from "./math";
import type {
  ControlAnalysis,
  ControlExpenditure,
  DistributionStats,
  EnterpriseControl,
  EnterpriseControlAnalysis,
  EnterprisePortfolioResult,
  EnterpriseScenario,
  PortfolioResult,
  ScenarioBreakdown,
  ScenarioInput,
  SimulationConfig,
  ThreePointEstimate,
} from "./types";

export const DEFAULT_CONFIG: SimulationConfig = {
  iterations: 10_000,
  seed: 42,
};

export function validateThreePoint(
  est: ThreePointEstimate,
  label: string,
  minAllowed = 0,
  maxAllowed = Number.POSITIVE_INFINITY
): void {
  if (
    !Number.isFinite(est.low) ||
    !Number.isFinite(est.likely) ||
    !Number.isFinite(est.high)
  ) {
    throw new Error(`${label} estimates must be finite numbers.`);
  }
  if (est.low < minAllowed || est.high > maxAllowed) {
    throw new Error(
      `${label} must be within [${minAllowed}, ${maxAllowed}].`
    );
  }
  if (est.low > est.likely || est.likely > est.high) {
    throw new Error(`${label} must satisfy low <= likely <= high.`);
  }
}

export function validateScenario(scenario: ScenarioInput): void {
  validateThreePoint(
    scenario.threatFrequencyPerYear,
    "Threat frequency",
    0,
    10_000
  );
  validateThreePoint(
    scenario.controlFailureRatePct,
    "Control failure rate (%)",
    0,
    100
  );
  validateThreePoint(scenario.impactCost, "Impact cost", 0);
}

export function calculateAnnualizedTco(control: ControlExpenditure): number {
  const horizon = Math.max(control.horizonYears || 1, 1);
  const capex = Math.max(control.capex, 0);
  const opex = Math.max(control.annualOpex, 0);
  return capex / horizon + opex;
}

export function calculateTotalTcoHorizon(control: ControlExpenditure): number {
  const horizon = Math.max(control.horizonYears || 1, 1);
  return Math.max(control.capex, 0) + Math.max(control.annualOpex, 0) * horizon;
}

interface PairedSamples {
  baseline: Float64Array;
  mitigated: Float64Array;
}

/**
 * Runs paired Monte Carlo FAIR simulation using Common Random Numbers (CRN)
 * so baseline vs. mitigated comparisons are low-variance and deterministic.
 */
function runPairedSimulation(
  scenario: ScenarioInput,
  controls: ControlExpenditure[],
  config: SimulationConfig
): PairedSamples {
  validateScenario(scenario);
  for (const c of controls) {
    validateThreePoint(c.riskReductionPct, `Risk reduction (${c.name})`, 0, 100);
  }

  const iterations = Math.max(100, Math.min(config.iterations, 100_000));
  const rng = createRng(config.seed);
  const baseline = new Float64Array(iterations);
  const mitigated = new Float64Array(iterations);

  for (let i = 0; i < iterations; i++) {
    const tef = samplePert(scenario.threatFrequencyPerYear, rng);
    const baseVuln = samplePert(scenario.controlFailureRatePct, rng) / 100;

    // Multiplicative residual risk across active controls
    let residualMultiplier = 1;
    for (let cIdx = 0; cIdx < controls.length; cIdx++) {
      const eff = samplePert(controls[cIdx].riskReductionPct, rng) / 100;
      residualMultiplier *= 1 - eff;
    }

    const baseRate = tef * baseVuln;
    const mitRate = baseRate * residualMultiplier;

    const baseEvents = samplePoisson(baseRate, rng);
    let baseLoss = 0;
    for (let e = 0; e < baseEvents; e++) {
      baseLoss += samplePert(scenario.impactCost, rng);
    }

    // Use thinning / paired draw for mitigated events when mitRate <= baseRate
    const mitEvents = samplePoisson(mitRate, rng);
    let mitLoss = 0;
    for (let e = 0; e < mitEvents; e++) {
      mitLoss += samplePert(scenario.impactCost, rng);
    }

    baseline[i] = baseLoss;
    mitigated[i] = mitLoss;
  }

  return { baseline, mitigated };
}

export function simulateBaseline(
  scenario: ScenarioInput,
  config: SimulationConfig = DEFAULT_CONFIG
): DistributionStats {
  const { baseline } = runPairedSimulation(scenario, [], config);
  return computeDistributionStats(baseline);
}

export function analyzeSingleControl(
  scenario: ScenarioInput,
  control: ControlExpenditure,
  baselineStats: DistributionStats,
  config: SimulationConfig = DEFAULT_CONFIG
): ControlAnalysis {
  const { mitigated } = runPairedSimulation(scenario, [control], config);
  const mitigatedStats = computeDistributionStats(mitigated);
  const annualizedTco = calculateAnnualizedTco(control);
  const totalTcoHorizon = calculateTotalTcoHorizon(control);
  const annualRiskReduction = Math.max(0, baselineStats.mean - mitigatedStats.mean);
  const netAnnualBenefit = annualRiskReduction - annualizedTco;

  const rosiPct =
    annualizedTco > 0
      ? ((annualRiskReduction - annualizedTco) / annualizedTco) * 100
      : null;

  const paybackMonths =
    annualRiskReduction > 0 && totalTcoHorizon > 0
      ? (annualizedTco / annualRiskReduction) * 12
      : null;

  const riskReducedPerDollar =
    annualizedTco > 0 ? annualRiskReduction / annualizedTco : null;

  return {
    control,
    annualizedTco,
    totalTcoHorizon,
    mitigatedStats,
    annualRiskReduction,
    netAnnualBenefit,
    rosiPct,
    paybackMonths,
    riskReducedPerDollar,
  };
}

/**
 * Evaluates all candidate controls individually, simulates the combined active
 * portfolio, and recommends the optimal subset fitting within budgetCap.
 */
export function evaluatePortfolio(
  scenario: ScenarioInput,
  controls: ControlExpenditure[],
  budgetCap: number,
  config: SimulationConfig = DEFAULT_CONFIG
): PortfolioResult {
  const baselineStats = simulateBaseline(scenario, config);
  const controlAnalyses = controls.map((c) =>
    analyzeSingleControl(scenario, c, baselineStats, config)
  );

  // Rank candidates by Risk Reduced per Dollar (descending), then Net Benefit
  const ranked = [...controlAnalyses].sort((a, b) => {
    const ra = a.riskReducedPerDollar ?? 0;
    const rb = b.riskReducedPerDollar ?? 0;
    if (rb !== ra) return rb - ra;
    return b.netAnnualBenefit - a.netAnnualBenefit;
  });

  // Select controls that fit within budgetCap (greedy on efficiency, respecting enabled flag)
  const selectedControls: ControlAnalysis[] = [];
  const excludedControls: ControlAnalysis[] = [];
  let runningSpend = 0;

  for (const item of ranked) {
    if (
      item.control.enabled &&
      runningSpend + item.annualizedTco <= budgetCap + 1e-6
    ) {
      selectedControls.push(item);
      runningSpend += item.annualizedTco;
    } else {
      excludedControls.push(item);
    }
  }

  const activeControlObjects = selectedControls.map((s) => s.control);
  const { mitigated: combinedSamples } = runPairedSimulation(
    scenario,
    activeControlObjects,
    config
  );
  const combinedMitigatedStats = computeDistributionStats(combinedSamples);

  const totalAnnualizedSpend = selectedControls.reduce(
    (sum, s) => sum + s.annualizedTco,
    0
  );
  const totalCapex = selectedControls.reduce(
    (sum, s) => sum + Math.max(s.control.capex, 0),
    0
  );
  const totalAnnualOpex = selectedControls.reduce(
    (sum, s) => sum + Math.max(s.control.annualOpex, 0),
    0
  );

  const combinedRiskReduction = Math.max(
    0,
    baselineStats.mean - combinedMitigatedStats.mean
  );
  const combinedNetBenefit = combinedRiskReduction - totalAnnualizedSpend;
  const combinedRosiPct =
    totalAnnualizedSpend > 0
      ? ((combinedRiskReduction - totalAnnualizedSpend) / totalAnnualizedSpend) *
        100
      : null;
  const combinedPaybackMonths =
    combinedRiskReduction > 0 && totalAnnualizedSpend > 0
      ? (totalAnnualizedSpend / combinedRiskReduction) * 12
      : null;

  return {
    budgetCap,
    baselineStats,
    controlAnalyses: ranked,
    selectedControls,
    excludedControls,
    totalAnnualizedSpend,
    totalCapex,
    totalAnnualOpex,
    combinedMitigatedStats,
    combinedRiskReduction,
    combinedNetBenefit,
    combinedRosiPct,
    combinedPaybackMonths,
  };
}

function toControlForScenario(
  control: EnterpriseControl,
  scenarioId: string
): ControlExpenditure | null {
  const eff = control.effectivenessByScenario[scenarioId];
  if (!eff || eff.high <= 0) return null;
  return {
    id: control.id,
    name: control.name,
    category: control.category,
    description: control.description,
    capex: control.capex,
    annualOpex: control.annualOpex,
    horizonYears: control.horizonYears,
    riskReductionPct: eff,
    enabled: control.enabled,
  };
}

function calculateEnterpriseTco(control: EnterpriseControl): {
  annualizedTco: number;
  totalTcoHorizon: number;
} {
  const horizon = Math.max(control.horizonYears || 1, 1);
  const capex = Math.max(control.capex, 0);
  const opex = Math.max(control.annualOpex, 0);
  return {
    annualizedTco: capex / horizon + opex,
    totalTcoHorizon: capex + opex * horizon,
  };
}

/**
 * Evaluates a shared control portfolio across multiple active risk areas
 * under a single enterprise budget cap (controls are charged once, while
 * their risk reduction is summed across all risk areas they protect).
 */
export function evaluateEnterprisePortfolio(
  scenarios: EnterpriseScenario[],
  controls: EnterpriseControl[],
  budgetCap: number,
  config: SimulationConfig = DEFAULT_CONFIG
): EnterprisePortfolioResult {
  const activeScenarios = scenarios.filter((s) => s.enabled);
  const iterations = Math.max(100, Math.min(config.iterations, 100_000));

  if (activeScenarios.length === 0) {
    const zeroStats = computeDistributionStats(new Float64Array(iterations));
    const emptyAnalyses: EnterpriseControlAnalysis[] = controls.map((c) => {
      const { annualizedTco, totalTcoHorizon } = calculateEnterpriseTco(c);
      return {
        control: c,
        annualizedTco,
        totalTcoHorizon,
        annualRiskReduction: 0,
        riskReductionByScenario: {},
        netAnnualBenefit: -annualizedTco,
        rosiPct: annualizedTco > 0 ? -100 : null,
        paybackMonths: null,
        riskReducedPerDollar: annualizedTco > 0 ? 0 : null,
      };
    });
    return {
      budgetCap,
      baselineStats: zeroStats,
      scenarioBreakdowns: [],
      controlAnalyses: emptyAnalyses,
      selectedControls: [],
      excludedControls: emptyAnalyses,
      totalAnnualizedSpend: 0,
      totalCapex: 0,
      totalAnnualOpex: 0,
      combinedMitigatedStats: zeroStats,
      combinedRiskReduction: 0,
      combinedNetBenefit: 0,
      combinedRosiPct: null,
      combinedPaybackMonths: null,
    };
  }

  // 1. Simulate baseline for each active scenario & sum into enterprise baseline
  const totalBaselineSamples = new Float64Array(iterations);
  const perScenarioBaselineStats = new Map<string, DistributionStats>();

  activeScenarios.forEach((scenario, sIdx) => {
    const scenarioConfig = { ...config, seed: config.seed + sIdx * 101 };
    const { baseline } = runPairedSimulation(scenario, [], scenarioConfig);
    perScenarioBaselineStats.set(scenario.id, computeDistributionStats(baseline));
    for (let i = 0; i < iterations; i++) {
      totalBaselineSamples[i] += baseline[i];
    }
  });

  const baselineStats = computeDistributionStats(totalBaselineSamples);

  // 2. Evaluate each shared control across all active scenarios (cost counted once)
  const controlAnalyses: EnterpriseControlAnalysis[] = controls.map((c) => {
    const { annualizedTco, totalTcoHorizon } = calculateEnterpriseTco(c);
    const riskReductionByScenario: Record<string, number> = {};
    let totalReduction = 0;

    activeScenarios.forEach((scenario, sIdx) => {
      const adapted = toControlForScenario(c, scenario.id);
      if (!adapted) {
        riskReductionByScenario[scenario.id] = 0;
        return;
      }
      const scenarioConfig = { ...config, seed: config.seed + sIdx * 101 };
      const { mitigated } = runPairedSimulation(
        scenario,
        [adapted],
        scenarioConfig
      );
      const mitStats = computeDistributionStats(mitigated);
      const baseMean = perScenarioBaselineStats.get(scenario.id)?.mean ?? 0;
      const reduction = Math.max(0, baseMean - mitStats.mean);
      riskReductionByScenario[scenario.id] = reduction;
      totalReduction += reduction;
    });

    const netAnnualBenefit = totalReduction - annualizedTco;
    const rosiPct =
      annualizedTco > 0
        ? ((totalReduction - annualizedTco) / annualizedTco) * 100
        : null;
    const paybackMonths =
      totalReduction > 0 && totalTcoHorizon > 0
        ? (annualizedTco / totalReduction) * 12
        : null;
    const riskReducedPerDollar =
      annualizedTco > 0 ? totalReduction / annualizedTco : null;

    return {
      control: c,
      annualizedTco,
      totalTcoHorizon,
      annualRiskReduction: totalReduction,
      riskReductionByScenario,
      netAnnualBenefit,
      rosiPct,
      paybackMonths,
      riskReducedPerDollar,
    };
  });

  // 3. Rank by Enterprise Risk Reduced per $1 spent and select within budgetCap
  const ranked = [...controlAnalyses].sort((a, b) => {
    const ra = a.riskReducedPerDollar ?? 0;
    const rb = b.riskReducedPerDollar ?? 0;
    if (rb !== ra) return rb - ra;
    return b.netAnnualBenefit - a.netAnnualBenefit;
  });

  const selectedControls: EnterpriseControlAnalysis[] = [];
  const excludedControls: EnterpriseControlAnalysis[] = [];
  let runningSpend = 0;

  for (const item of ranked) {
    if (
      item.control.enabled &&
      runningSpend + item.annualizedTco <= budgetCap + 1e-6
    ) {
      selectedControls.push(item);
      runningSpend += item.annualizedTco;
    } else {
      excludedControls.push(item);
    }
  }

  // 4. Simulate combined enterprise portfolio & per-scenario mitigated breakdowns
  const totalMitigatedSamples = new Float64Array(iterations);
  const scenarioBreakdowns: ScenarioBreakdown[] = activeScenarios.map(
    (scenario, sIdx) => {
      const scenarioConfig = { ...config, seed: config.seed + sIdx * 101 };
      const applicableControls = selectedControls
        .map((s) => toControlForScenario(s.control, scenario.id))
        .filter((x): x is ControlExpenditure => x !== null);

      const { mitigated } = runPairedSimulation(
        scenario,
        applicableControls,
        scenarioConfig
      );
      for (let i = 0; i < iterations; i++) {
        totalMitigatedSamples[i] += mitigated[i];
      }

      const bStats = perScenarioBaselineStats.get(scenario.id)!;
      const mStats = computeDistributionStats(mitigated);
      return {
        scenario,
        baselineStats: bStats,
        mitigatedStats: mStats,
        annualRiskReduction: Math.max(0, bStats.mean - mStats.mean),
      };
    }
  );

  const combinedMitigatedStats = computeDistributionStats(totalMitigatedSamples);
  const totalAnnualizedSpend = selectedControls.reduce(
    (sum, s) => sum + s.annualizedTco,
    0
  );
  const totalCapex = selectedControls.reduce(
    (sum, s) => sum + Math.max(s.control.capex, 0),
    0
  );
  const totalAnnualOpex = selectedControls.reduce(
    (sum, s) => sum + Math.max(s.control.annualOpex, 0),
    0
  );

  const combinedRiskReduction = Math.max(
    0,
    baselineStats.mean - combinedMitigatedStats.mean
  );
  const combinedNetBenefit = combinedRiskReduction - totalAnnualizedSpend;
  const combinedRosiPct =
    totalAnnualizedSpend > 0
      ? ((combinedRiskReduction - totalAnnualizedSpend) / totalAnnualizedSpend) *
        100
      : null;
  const combinedPaybackMonths =
    combinedRiskReduction > 0 && totalAnnualizedSpend > 0
      ? (totalAnnualizedSpend / combinedRiskReduction) * 12
      : null;

  return {
    budgetCap,
    baselineStats,
    scenarioBreakdowns,
    controlAnalyses: ranked,
    selectedControls,
    excludedControls,
    totalAnnualizedSpend,
    totalCapex,
    totalAnnualOpex,
    combinedMitigatedStats,
    combinedRiskReduction,
    combinedNetBenefit,
    combinedRosiPct,
    combinedPaybackMonths,
  };
}

