import type { ThreePointEstimate } from "../quantivis_core";
import { formatCurrency, type CurrencyCode } from "./format";

export type QualitativeLevel = "low" | "medium" | "high" | "critical";

export interface QualitativeOption {
  level: QualitativeLevel;
  label: string;
  plainSummary: string;
  range: ThreePointEstimate;
}

export const THREAT_FREQUENCY_TIERS: QualitativeOption[] = [
  {
    level: "low",
    label: "Low",
    plainSummary: "Rare (roughly once every 1–2 years)",
    range: { low: 0.2, likely: 0.5, high: 1.5 },
  },
  {
    level: "medium",
    label: "Medium",
    plainSummary: "Occasional (1–4 attempts per year)",
    range: { low: 0.5, likely: 1.5, high: 4.0 },
  },
  {
    level: "high",
    label: "High",
    plainSummary: "Frequent (several times a year)",
    range: { low: 1.5, likely: 4.0, high: 10.0 },
  },
  {
    level: "critical",
    label: "Critical",
    plainSummary: "Constant (monthly or more)",
    range: { low: 4.0, likely: 10.0, high: 24.0 },
  },
];

export const VULNERABILITY_TIERS: QualitativeOption[] = [
  {
    level: "low",
    label: "Low",
    plainSummary: "Strong defenses (most attempts blocked)",
    range: { low: 5, likely: 12, high: 25 },
  },
  {
    level: "medium",
    label: "Medium",
    plainSummary: "Moderate defenses (some gaps remain)",
    range: { low: 12, likely: 25, high: 45 },
  },
  {
    level: "high",
    label: "High",
    plainSummary: "Weak defenses (nearly half get through)",
    range: { low: 25, likely: 45, high: 70 },
  },
  {
    level: "critical",
    label: "Critical",
    plainSummary: "Exposed (major unaddressed gaps)",
    range: { low: 45, likely: 70, high: 90 },
  },
];

export const IMPACT_COST_TIERS: QualitativeOption[] = [
  {
    level: "low",
    label: "Low",
    plainSummary: "Minor disruption & cleanup",
    range: { low: 50_000, likely: 150_000, high: 400_000 },
  },
  {
    level: "medium",
    label: "Medium",
    plainSummary: "Noticeable operational & recovery hit",
    range: { low: 200_000, likely: 600_000, high: 1_800_000 },
  },
  {
    level: "high",
    label: "High",
    plainSummary: "Severe outage, IR, & business loss",
    range: { low: 400_000, likely: 1_400_000, high: 4_500_000 },
  },
  {
    level: "critical",
    label: "Critical",
    plainSummary: "Catastrophic / existential event",
    range: { low: 1_500_000, likely: 5_000_000, high: 15_000_000 },
  },
];

export const IMPACT_COST_TIERS_NGN: QualitativeOption[] = [
  {
    level: "low",
    label: "Low",
    plainSummary: "Minor disruption & cleanup",
    range: { low: 50_000_000, likely: 150_000_000, high: 400_000_000 },
  },
  {
    level: "medium",
    label: "Medium",
    plainSummary: "Noticeable operational & recovery hit",
    range: { low: 200_000_000, likely: 600_000_000, high: 1_800_000_000 },
  },
  {
    level: "high",
    label: "High",
    plainSummary: "Severe outage, IR, & regulatory/fraud loss",
    range: { low: 500_000_000, likely: 1_500_000_000, high: 4_500_000_000 },
  },
  {
    level: "critical",
    label: "Critical",
    plainSummary: "Catastrophic / systemic banking event",
    range: { low: 1_500_000_000, likely: 5_000_000_000, high: 15_000_000_000 },
  },
];

export function getImpactCostTiers(currency: CurrencyCode): QualitativeOption[] {
  return currency === "NGN" ? IMPACT_COST_TIERS_NGN : IMPACT_COST_TIERS;
}

export const RISK_REDUCTION_TIERS: QualitativeOption[] = [
  {
    level: "low",
    label: "Low",
    plainSummary: "Modest risk reduction",
    range: { low: 15, likely: 25, high: 40 },
  },
  {
    level: "medium",
    label: "Medium",
    plainSummary: "Solid risk reduction",
    range: { low: 25, likely: 40, high: 55 },
  },
  {
    level: "high",
    label: "High",
    plainSummary: "Major risk reduction",
    range: { low: 40, likely: 55, high: 70 },
  },
];

export function matchQualitativeLevel(
  value: ThreePointEstimate,
  tiers: QualitativeOption[]
): QualitativeLevel | "custom" {
  const exact = tiers.find(
    (t) =>
      t.range.low === value.low &&
      t.range.likely === value.likely &&
      t.range.high === value.high
  );
  if (exact) return exact.level;

  // Closest match by likely value if within 20%, otherwise custom
  let best: QualitativeOption | null = null;
  let bestDist = Infinity;
  for (const t of tiers) {
    const dist = Math.abs(t.range.likely - value.likely) / Math.max(t.range.likely, 1);
    if (dist < bestDist) {
      bestDist = dist;
      best = t;
    }
  }
  return best && bestDist <= 0.25 ? best.level : "custom";
}

export function formatRange(
  range: ThreePointEstimate,
  unit: "attempts" | "pct" | "currency",
  currency: CurrencyCode = "USD"
): string {
  if (unit === "pct") {
    return `${range.low}% / ${range.likely}% / ${range.high}%`;
  }
  if (unit === "currency") {
    return `${formatCurrency(range.low, currency)} / ${formatCurrency(range.likely, currency)} / ${formatCurrency(range.high, currency)}`;
  }
  return `${range.low} / ${range.likely} / ${range.high} per yr`;
}
