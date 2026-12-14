import { describe, expect, it } from "vitest";
import {
  calculateAnnualizedTco,
  createRng,
  evaluatePortfolio,
  samplePert,
  simulateBaseline,
  validateScenario,
  type ControlExpenditure,
  type ScenarioInput,
} from "../src/quantivis_core";

const sampleScenario: ScenarioInput = {
  id: "ransomware-test",
  name: "Ransomware on Core Infrastructure",
  threatFrequencyPerYear: { low: 0.5, likely: 1.0, high: 2.0 },
  controlFailureRatePct: { low: 15, likely: 25, high: 45 },
  impactCost: { low: 500_000, likely: 1_500_000, high: 4_000_000 },
};

const sampleControls: ControlExpenditure[] = [
  {
    id: "immutable-backups",
    name: "Immutable Offline Backups",
    category: "Resilience",
    capex: 60_000,
    annualOpex: 40_000,
    horizonYears: 3,
    riskReductionPct: { low: 35, likely: 50, high: 65 },
    enabled: true,
  },
  {
    id: "phishing-resistant-mfa",
    name: "Phishing-Resistant MFA (FIDO2)",
    category: "Identity",
    capex: 45_000,
    annualOpex: 25_000,
    horizonYears: 3,
    riskReductionPct: { low: 30, likely: 45, high: 60 },
    enabled: true,
  },
  {
    id: "expensive-siem",
    name: "Enterprise SIEM Expansion",
    category: "Detection",
    capex: 300_000,
    annualOpex: 250_000,
    horizonYears: 3,
    riskReductionPct: { low: 10, likely: 20, high: 30 },
    enabled: true,
  },
];

describe("quantivis_core", () => {
  it("calculates annualized TCO accurately from CapEx, OpEx, and horizon", () => {
    const tco = calculateAnnualizedTco(sampleControls[0]);
    expect(tco).toBeCloseTo(60_000 / 3 + 40_000, 6);
  });

  it("samples PERT within [low, high] and is deterministic for a given seed", () => {
    const rng1 = createRng(123);
    const rng2 = createRng(123);
    for (let i = 0; i < 200; i++) {
      const a = samplePert({ low: 10, likely: 30, high: 80 }, rng1);
      const b = samplePert({ low: 10, likely: 30, high: 80 }, rng2);
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(10);
      expect(a).toBeLessThanOrEqual(80);
    }
  });

  it("validates scenario bounds and ordering", () => {
    expect(() =>
      validateScenario({
        ...sampleScenario,
        controlFailureRatePct: { low: 50, likely: 30, high: 80 },
      })
    ).toThrow(/low <= likely <= high/);

    expect(() =>
      validateScenario({
        ...sampleScenario,
        controlFailureRatePct: { low: 10, likely: 20, high: 120 },
      })
    ).toThrow(/\[0, 100\]/);
  });

  it("produces reproducible baseline Monte Carlo statistics", () => {
    const a = simulateBaseline(sampleScenario, { iterations: 3000, seed: 42 });
    const b = simulateBaseline(sampleScenario, { iterations: 3000, seed: 42 });

    expect(a.mean).toBe(b.mean);
    expect(a.p90).toBe(b.p90);
    expect(a.mean).toBeGreaterThan(100_000);
    expect(a.p95).toBeGreaterThanOrEqual(a.p90);
    expect(a.exceedanceCurve.length).toBeGreaterThan(10);
  });

  it("ranks controls by risk reduced per dollar and respects budget cap", () => {
    const result = evaluatePortfolio(sampleScenario, sampleControls, 120_000, {
      iterations: 3000,
      seed: 42,
    });

    // Immutable backups ($60k/yr) + FIDO2 MFA ($40k/yr) = $100k/yr <= $120k cap
    // Expensive SIEM ($350k/yr) must be excluded by budget cap
    expect(result.selectedControls.length).toBe(2);
    expect(result.excludedControls.map((e) => e.control.id)).toContain(
      "expensive-siem"
    );
    expect(result.totalAnnualizedSpend).toBeLessThanOrEqual(120_000);
    expect(result.combinedMitigatedStats.mean).toBeLessThan(
      result.baselineStats.mean
    );
    expect(result.combinedRosiPct).not.toBeNull();
    expect(result.combinedRosiPct!).toBeGreaterThan(0);
  });

  it("evaluates shared controls across multiple risk areas without double-counting cost", async () => {
    const { evaluateEnterprisePortfolio } = await import(
      "../src/quantivis_core"
    );
    const scenarios = [
      { ...sampleScenario, id: "ransomware", name: "Ransomware", enabled: true },
      {
        id: "bec",
        name: "BEC & Wire Fraud",
        threatFrequencyPerYear: { low: 1, likely: 3, high: 6 },
        controlFailureRatePct: { low: 10, likely: 20, high: 35 },
        impactCost: { low: 100_000, likely: 300_000, high: 900_000 },
        enabled: true,
      },
    ];
    const sharedControls = [
      {
        id: "fido2",
        name: "Phishing-Resistant MFA",
        category: "Identity",
        capex: 0,
        annualOpex: 50_000,
        horizonYears: 1,
        effectivenessByScenario: {
          ransomware: { low: 25, likely: 40, high: 55 },
          bec: { low: 40, likely: 55, high: 70 },
        },
        enabled: true,
      },
    ];

    const ent = evaluateEnterprisePortfolio(scenarios, sharedControls, 100_000, {
      iterations: 2000,
      seed: 42,
    });

    expect(ent.selectedControls.length).toBe(1);
    // Cost counted ONCE ($50k/yr), not $100k/yr
    expect(ent.totalAnnualizedSpend).toBeCloseTo(50_000, 6);
    expect(ent.scenarioBreakdowns.length).toBe(2);
    expect(ent.scenarioBreakdowns[0].annualRiskReduction).toBeGreaterThan(0);
    expect(ent.scenarioBreakdowns[1].annualRiskReduction).toBeGreaterThan(0);
    // Combined reduction equals sum of individual scenario reductions
    const summed =
      ent.controlAnalyses[0].riskReductionByScenario["ransomware"] +
      ent.controlAnalyses[0].riskReductionByScenario["bec"];
    expect(ent.controlAnalyses[0].annualRiskReduction).toBeCloseTo(summed, 2);
  });
});
