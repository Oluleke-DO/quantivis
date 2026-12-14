export interface ThreePointEstimate {
  low: number;
  likely: number;
  high: number;
}

export interface ScenarioInput {
  id: string;
  name: string;
  description?: string;
  /** Threat Event Frequency per year (FAIR: TEF) */
  threatFrequencyPerYear: ThreePointEstimate;
  /** Percentage of threat events that succeed with current controls, 0-100 (FAIR: Vulnerability) */
  controlFailureRatePct: ThreePointEstimate;
  /** Financial loss per successful event in selected currency (FAIR: Loss Magnitude) */
  impactCost: ThreePointEstimate;
}

export interface ControlExpenditure {
  id: string;
  name: string;
  category: string;
  description?: string;
  /** One-time implementation / setup expenditure */
  capex: number;
  /** Recurring annual expenditure (licensing, MSSP, headcount) */
  annualOpex: number;
  /** Amortization period in years for CapEx (default: 3) */
  horizonYears: number;
  /** Expected percentage reduction in successful attack likelihood, 0-100 */
  riskReductionPct: ThreePointEstimate;
  enabled: boolean;
}

export interface SimulationConfig {
  iterations: number;
  seed: number;
}

export interface ExceedancePoint {
  threshold: number;
  /** Probability (0-1) that annual loss exceeds threshold */
  probability: number;
}

export interface DistributionStats {
  mean: number;
  median: number;
  p90: number;
  p95: number;
  min: number;
  max: number;
  lossEventProbability: number;
  exceedanceCurve: ExceedancePoint[];
}

export interface ControlAnalysis {
  control: ControlExpenditure;
  annualizedTco: number;
  totalTcoHorizon: number;
  mitigatedStats: DistributionStats;
  annualRiskReduction: number;
  netAnnualBenefit: number;
  rosiPct: number | null;
  paybackMonths: number | null;
  riskReducedPerDollar: number | null;
}

export interface PortfolioResult {
  budgetCap: number;
  baselineStats: DistributionStats;
  controlAnalyses: ControlAnalysis[];
  selectedControls: ControlAnalysis[];
  excludedControls: ControlAnalysis[];
  totalAnnualizedSpend: number;
  totalCapex: number;
  totalAnnualOpex: number;
  combinedMitigatedStats: DistributionStats;
  combinedRiskReduction: number;
  combinedNetBenefit: number;
  combinedRosiPct: number | null;
  combinedPaybackMonths: number | null;
}

export interface EnterpriseScenario extends ScenarioInput {
  enabled: boolean;
}

export interface EnterpriseControl {
  id: string;
  name: string;
  category: string;
  description?: string;
  capex: number;
  annualOpex: number;
  horizonYears: number;
  /** Map of scenario.id -> ThreePointEstimate (0-100 risk reduction %). Missing = 0% (no effect). */
  effectivenessByScenario: Record<string, ThreePointEstimate>;
  enabled: boolean;
}

export interface ScenarioBreakdown {
  scenario: EnterpriseScenario;
  baselineStats: DistributionStats;
  mitigatedStats: DistributionStats;
  annualRiskReduction: number;
}

export interface EnterpriseControlAnalysis {
  control: EnterpriseControl;
  annualizedTco: number;
  totalTcoHorizon: number;
  annualRiskReduction: number;
  riskReductionByScenario: Record<string, number>;
  netAnnualBenefit: number;
  rosiPct: number | null;
  paybackMonths: number | null;
  riskReducedPerDollar: number | null;
}

export interface EnterprisePortfolioResult {
  budgetCap: number;
  baselineStats: DistributionStats;
  scenarioBreakdowns: ScenarioBreakdown[];
  controlAnalyses: EnterpriseControlAnalysis[];
  selectedControls: EnterpriseControlAnalysis[];
  excludedControls: EnterpriseControlAnalysis[];
  totalAnnualizedSpend: number;
  totalCapex: number;
  totalAnnualOpex: number;
  combinedMitigatedStats: DistributionStats;
  combinedRiskReduction: number;
  combinedNetBenefit: number;
  combinedRosiPct: number | null;
  combinedPaybackMonths: number | null;
}

