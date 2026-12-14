import { KNOWLEDGE_PRESETS } from "./index";
import type {
  EnterpriseControl,
  EnterpriseScenario,
} from "../quantivis_core";
import type { CurrencyCode } from "../utils/format";
import {
  IMPACT_COST_TIERS,
  RISK_REDUCTION_TIERS,
  THREAT_FREQUENCY_TIERS,
  VULNERABILITY_TIERS,
} from "../utils/qualitative";

const LOW = { ...RISK_REDUCTION_TIERS[0].range };
const MED = { ...RISK_REDUCTION_TIERS[1].range };
const HIGH = { ...RISK_REDUCTION_TIERS[2].range };

export type EnterpriseProfileId = "global-usd" | "banking-onprem-usd";

export interface EnterpriseProfile {
  id: EnterpriseProfileId;
  name: string;
  description: string;
  currency: CurrencyCode;
  budgetCap: number;
  scenarios: EnterpriseScenario[];
  controls: EnterpriseControl[];
}

export const DEFAULT_ENTERPRISE_BUDGET = 350_000;

export function getDefaultEnterpriseScenarios(
  focusPresetId?: string
): EnterpriseScenario[] {
  const defaultEnabled = new Set([
    "ransomware-core",
    "bec-wire-fraud",
    "cloud-data-breach",
  ]);
  return KNOWLEDGE_PRESETS.map((preset) => ({
    ...structuredClone(preset.scenario),
    enabled: focusPresetId
      ? preset.id === focusPresetId
      : defaultEnabled.has(preset.id),
  }));
}

export function getDefaultEnterpriseControls(): EnterpriseControl[] {
  return [
    {
      id: "phishing-mfa",
      name: "Phishing-Resistant MFA (FIDO2)",
      category: "Identity",
      capex: 0,
      annualOpex: 45_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "ransomware-core": { ...MED },
        "bec-wire-fraud": { ...HIGH },
        "cloud-data-breach": { ...MED },
        "third-party-saas": { ...LOW },
      },
      enabled: true,
    },
    {
      id: "edr-mdr",
      name: "Managed EDR / 24x7 MDR",
      category: "Endpoint",
      capex: 0,
      annualOpex: 120_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "ransomware-core": { ...HIGH },
        "bec-wire-fraud": { ...LOW },
        "edge-vuln-exploit": { ...MED },
      },
      enabled: true,
    },
    {
      id: "immutable-backups",
      name: "Immutable Offline Backups",
      category: "Resilience",
      capex: 0,
      annualOpex: 65_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "ransomware-core": { ...HIGH },
        "cloud-data-breach": { ...LOW },
      },
      enabled: true,
    },
    {
      id: "email-api-sec",
      name: "API-Based Email Security + DMARC",
      category: "Email",
      capex: 0,
      annualOpex: 47_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "bec-wire-fraud": { ...HIGH },
        "ransomware-core": { ...LOW },
      },
      enabled: true,
    },
    {
      id: "cspm-ciam",
      name: "CSPM + Automated Cloud Guardrails",
      category: "Cloud",
      capex: 0,
      annualOpex: 85_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "cloud-data-breach": { ...HIGH },
        "third-party-saas": { ...MED },
      },
      enabled: true,
    },
    {
      id: "network-segmentation",
      name: "East-West Micro-Segmentation",
      category: "Network",
      capex: 0,
      annualOpex: 102_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "ransomware-core": { ...MED },
        "cloud-data-breach": { ...LOW },
        "edge-vuln-exploit": { ...MED },
      },
      enabled: true,
    },
    {
      id: "saas-oauth-gov",
      name: "SaaS & OAuth Governance (SSPM)",
      category: "SaaS",
      capex: 0,
      annualOpex: 52_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "third-party-saas": { ...HIGH },
        "bec-wire-fraud": { ...LOW },
        "cloud-data-breach": { ...LOW },
      },
      enabled: true,
    },
  ];
}

/**
 * On-Premises Banking & Financial Services profile in USD
 * (security tooling costs converted from NGN benchmarks at ~₦1,380/$1).
 */
export function getOnPremBankingUsdProfile(): EnterpriseProfile {
  const scenarios: EnterpriseScenario[] = [
    {
      id: "onprem-ransomware",
      name: "Core Banking & On-Prem Ransomware",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[1].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...IMPACT_COST_TIERS[2].range },
      enabled: true,
    },
    {
      id: "pam-db-compromise",
      name: "Privileged Access & Core DB Compromise",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[1].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...IMPACT_COST_TIERS[2].range },
      enabled: true,
    },
    {
      id: "payment-api-fraud",
      name: "Payment Switch / API & BEC Fraud",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[2].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...IMPACT_COST_TIERS[1].range },
      enabled: true,
    },
    {
      id: "dlp-regulatory",
      name: "Data Exfiltration & Regulatory Fines (NDPA/PCI)",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[1].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...IMPACT_COST_TIERS[1].range },
      enabled: false,
    },
    {
      id: "hybrid-fintech-thirdparty",
      name: "Hybrid Cloud & Fintech Integration Breach",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[0].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...IMPACT_COST_TIERS[1].range },
      enabled: false,
    },
    {
      id: "ai-framework-attacks",
      name: "AI / LLM Framework & Agent Attacks",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[2].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...IMPACT_COST_TIERS[1].range },
      enabled: false,
    },
  ];

  const controls: EnterpriseControl[] = [
    {
      id: "bank-pam",
      name: "Privileged Access Management (PAM)",
      category: "SOC",
      capex: 0,
      annualOpex: 65_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "pam-db-compromise": { ...HIGH },
        "onprem-ransomware": { ...MED },
        "hybrid-fintech-thirdparty": { ...LOW },
        "ai-framework-attacks": { ...LOW },
      },
      enabled: true,
    },
    {
      id: "bank-ndr",
      name: "Network Detection & Response (NDR)",
      category: "TIS",
      capex: 0,
      annualOpex: 125_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "onprem-ransomware": { ...HIGH },
        "pam-db-compromise": { ...MED },
        "payment-api-fraud": { ...MED },
      },
      enabled: true,
    },
    {
      id: "bank-email-sec",
      name: "Email Security & Phishing Defense",
      category: "SOC",
      capex: 0,
      annualOpex: 128_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "payment-api-fraud": { ...HIGH },
        "onprem-ransomware": { ...MED },
      },
      enabled: true,
    },
    {
      id: "bank-dam",
      name: "Database Activity Monitoring (DAM)",
      category: "TIS",
      capex: 0,
      annualOpex: 145_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "pam-db-compromise": { ...HIGH },
        "dlp-regulatory": { ...MED },
        "payment-api-fraud": { ...LOW },
      },
      enabled: true,
    },
    {
      id: "bank-dlp",
      name: "Data Classification & DLP",
      category: "SOC",
      capex: 0,
      annualOpex: 160_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "dlp-regulatory": { ...HIGH },
        "pam-db-compromise": { ...MED },
        "hybrid-fintech-thirdparty": { ...LOW },
        "ai-framework-attacks": { ...HIGH },
      },
      enabled: true,
    },
    {
      id: "bank-appsec",
      name: "AppSec (SAST/DAST) & Red Team Testing",
      category: "AppSec",
      capex: 0,
      annualOpex: 250_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "payment-api-fraud": { ...HIGH },
        "hybrid-fintech-thirdparty": { ...MED },
        "pam-db-compromise": { ...LOW },
        "ai-framework-attacks": { ...HIGH },
      },
      enabled: true,
    },
    {
      id: "bank-microseg",
      name: "East-West Micro-Segmentation",
      category: "SOC",
      capex: 0,
      annualOpex: 630_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "onprem-ransomware": { ...HIGH },
        "pam-db-compromise": { ...MED },
        "payment-api-fraud": { ...LOW },
      },
      enabled: true,
    },
    {
      id: "bank-managed-soc",
      name: "Managed SOC, SIEM & Anti-Ransomware",
      category: "SOC",
      capex: 0,
      annualOpex: 1_975_000,
      horizonYears: 1,
      effectivenessByScenario: {
        "onprem-ransomware": { ...HIGH },
        "pam-db-compromise": { ...MED },
        "payment-api-fraud": { ...MED },
        "dlp-regulatory": { ...MED },
        "hybrid-fintech-thirdparty": { ...LOW },
        "ai-framework-attacks": { ...MED },
      },
      enabled: true,
    },
  ];

  return {
    id: "banking-onprem-usd",
    name: "On-Premises Banking & Financial Services (USD)",
    description:
      "Calibrated for on-prem core banking, payment switches, PAM, DAM, NDR, and Managed SOC (security tooling in USD).",
    currency: "USD",
    budgetCap: 2_500_000,
    scenarios,
    controls,
  };
}

export function getEnterpriseProfile(
  profileId: EnterpriseProfileId
): EnterpriseProfile {
  if (profileId === "banking-onprem-usd") {
    return getOnPremBankingUsdProfile();
  }
  return {
    id: "global-usd",
    name: "Global Hybrid Enterprise (USD)",
    description:
      "Starter profile for cloud + hybrid enterprises covering Ransomware, BEC, and Cloud Data Breach.",
    currency: "USD",
    budgetCap: DEFAULT_ENTERPRISE_BUDGET,
    scenarios: getDefaultEnterpriseScenarios(),
    controls: getDefaultEnterpriseControls(),
  };
}
