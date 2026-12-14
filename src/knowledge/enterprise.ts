import { KNOWLEDGE_PRESETS } from "./index";
import type {
  EnterpriseControl,
  EnterpriseScenario,
} from "../quantivis_core";
import { RISK_REDUCTION_TIERS } from "../utils/qualitative";

const LOW = { ...RISK_REDUCTION_TIERS[0].range };
const MED = { ...RISK_REDUCTION_TIERS[1].range };
const HIGH = { ...RISK_REDUCTION_TIERS[2].range };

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
