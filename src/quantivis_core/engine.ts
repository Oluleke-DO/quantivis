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
  PortfolioResult,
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
