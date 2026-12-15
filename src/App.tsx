import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Lock,
  MessageSquarePlus,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  DEFAULT_ENTERPRISE_BUDGET,
  getDefaultEnterpriseControls,
  getDefaultEnterpriseScenarios,
  getEnterpriseProfile,
  type EnterpriseProfileId,
} from "./knowledge/enterprise";
import {
  DEFAULT_CONFIG,
  type EnterpriseControl,
  type EnterprisePortfolioResult,
  type EnterpriseScenario,
  type ThreePointEstimate,
} from "./quantivis_core";
import {
  LossExceedanceChart,
  SpendVsReductionChart,
} from "./components/Charts";
import { FeedbackModal } from "./components/FeedbackModal";
import { GuidePage } from "./components/GuidePage";
import {
  decodeStateFromHash,
  encodeStateToHash,
  formatCurrency,
  formatPct,
  USD_TO_NGN,
  type CurrencyCode,
} from "./utils/format";
import {
  formatRange,
  getImpactCostTiers,
  matchQualitativeLevel,
  RISK_REDUCTION_TIERS,
  THREAT_FREQUENCY_TIERS,
  VULNERABILITY_TIERS,
  type QualitativeOption,
} from "./utils/qualitative";
import type { WorkerRequest, WorkerResponse } from "./worker/simWorker";

interface PersistedState {
  profileId?: EnterpriseProfileId;
  currency: CurrencyCode;
  budgetCap: number;
  scenarios: EnterpriseScenario[];
  controls: EnterpriseControl[];
}

function getInitialState(): PersistedState {
  const fromHash = decodeStateFromHash<PersistedState>(window.location.hash);
  if (
    fromHash &&
    Array.isArray(fromHash.scenarios) &&
    Array.isArray(fromHash.controls)
  ) {
    return fromHash;
  }
  const defaultProfile = getEnterpriseProfile("banking-onprem-usd");
  return {
    profileId: defaultProfile.id,
    currency: defaultProfile.currency,
    budgetCap: defaultProfile.budgetCap,
    scenarios: defaultProfile.scenarios,
    controls: defaultProfile.controls,
  };
}

interface QualitativeSelectorProps {
  label: string;
  question?: string;
  tiers: QualitativeOption[];
  value: ThreePointEstimate;
  onSelectTier: (next: ThreePointEstimate) => void;
}

function QualitativeSelector({
  label,
  question,
  tiers,
  value,
  onSelectTier,
}: QualitativeSelectorProps) {
  const activeLevel = matchQualitativeLevel(value, tiers);
  const activeTier = tiers.find((t) => t.level === activeLevel);

  return (
    <div className="field-group">
      <div className="field-header">
        <span className="field-label">{label}</span>
        {activeLevel === "custom" && (
          <span className="qual-custom-tag">Custom</span>
        )}
      </div>
      {question && <span className="field-hint">{question}</span>}
      <div
        className={tiers.length === 3 ? "qual-grid qual-grid-3" : "qual-grid"}
        role="group"
        aria-label={label}
      >
        {tiers.map((tier) => {
          const isActive = activeLevel === tier.level;
          return (
            <button
              key={tier.level}
              type="button"
              className={`qual-btn qual-${tier.level} ${
                isActive ? "qual-active" : ""
              }`}
              onClick={() => onSelectTier({ ...tier.range })}
            >
              {tier.label}
            </button>
          );
        })}
      </div>
      {activeTier && (
        <span className="qual-summary">{activeTier.plainSummary}</span>
      )}
    </div>
  );
}

type AppPage = "guide" | "calculator";

export function App() {
  const [page, setPage] = useState<AppPage>("calculator");
  const [state, setState] = useState<PersistedState>(getInitialState);
  const [expandedScenarioId, setExpandedScenarioId] = useState<string | null>(
    "onprem-ransomware"
  );
  const [result, setResult] = useState<EnterprisePortfolioResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [showMath, setShowMath] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [feedbackOpen, setFeedbackOpen] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);

  useEffect(() => {
    const worker = new Worker(
      new URL("./worker/simWorker.ts", import.meta.url),
      { type: "module" }
    );
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      if (e.data.requestId !== reqIdRef.current) return;
      if (e.data.error) {
        setError(e.data.error);
      } else if (e.data.result) {
        setError(null);
        setResult(e.data.result);
        setDurationMs(e.data.durationMs);
      }
    };

    return () => {
      worker.terminate();
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!workerRef.current) return;
      const nextId = ++reqIdRef.current;
      const payload: WorkerRequest = {
        requestId: nextId,
        scenarios: state.scenarios,
        controls: state.controls,
        budgetCap: state.budgetCap,
        config: DEFAULT_CONFIG,
      };
      workerRef.current.postMessage(payload);
    }, 90);

    return () => window.clearTimeout(timer);
  }, [state.scenarios, state.controls, state.budgetCap]);

  const selectedIds = useMemo(
    () => new Set(result?.selectedControls.map((s) => s.control.id) ?? []),
    [result]
  );

  const activeScenarios = useMemo(
    () => state.scenarios.filter((s) => s.enabled),
    [state.scenarios]
  );

  const impactTiers = useMemo(
    () => getImpactCostTiers(state.currency),
    [state.currency]
  );

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setState((prev) => {
      if (prev.currency === nextCurrency) return prev;
      const wasNgn = prev.currency === "NGN";
      const isNgn = nextCurrency === "NGN";
      const factor = !wasNgn && isNgn ? USD_TO_NGN : wasNgn && !isNgn ? 1 / USD_TO_NGN : 1;

      if (factor === 1) {
        return { ...prev, currency: nextCurrency };
      }

      return {
        ...prev,
        currency: nextCurrency,
        budgetCap: Math.round(prev.budgetCap * factor),
        controls: prev.controls.map((c) => ({
          ...c,
          capex: Math.round(c.capex * factor),
          annualOpex: Math.round(c.annualOpex * factor),
        })),
        scenarios: prev.scenarios.map((s) => ({
          ...s,
          impactCost: {
            low: Math.round(s.impactCost.low * factor),
            likely: Math.round(s.impactCost.likely * factor),
            high: Math.round(s.impactCost.high * factor),
          },
        })),
      };
    });
  };

  const handleProfileChange = (profileId: EnterpriseProfileId) => {
    const profile = getEnterpriseProfile(profileId);
    setState({
      profileId: profile.id,
      currency: profile.currency,
      budgetCap: profile.budgetCap,
      scenarios: profile.scenarios,
      controls: profile.controls,
    });
    setExpandedScenarioId(profile.scenarios[0]?.id ?? null);
  };

  const handleStartCalculator = (focusId?: string) => {
    if (focusId === "banking-onprem-usd" || focusId === "global-usd") {
      handleProfileChange(focusId);
    } else if (focusId) {
      setState((prev) => ({
        ...prev,
        profileId: "global-usd",
        currency: "USD",
        budgetCap: DEFAULT_ENTERPRISE_BUDGET,
        scenarios: getDefaultEnterpriseScenarios(focusId),
        controls: getDefaultEnterpriseControls(),
      }));
      setExpandedScenarioId(focusId);
    }
    setPage("calculator");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAddScenario = () => {
    const id = `risk-${Date.now()}`;
    const newScenario: EnterpriseScenario = {
      id,
      name: "New Risk Area",
      threatFrequencyPerYear: { ...THREAT_FREQUENCY_TIERS[1].range },
      controlFailureRatePct: { ...VULNERABILITY_TIERS[1].range },
      impactCost: { ...impactTiers[1].range },
      enabled: true,
    };
    setState((prev) => ({
      ...prev,
      scenarios: [...prev.scenarios, newScenario],
    }));
    setExpandedScenarioId(id);
  };

  const handleUpdateScenario = (
    id: string,
    patch: Partial<EnterpriseScenario>
  ) => {
    setState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    }));
  };

  const handleRemoveScenario = (id: string) => {
    setState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.filter((s) => s.id !== id),
    }));
    if (expandedScenarioId === id) {
      setExpandedScenarioId(null);
    }
  };

  const handleAddControl = () => {
    const firstActiveId = activeScenarios[0]?.id;
    const effectivenessByScenario: Record<string, ThreePointEstimate> = {};
    if (firstActiveId) {
      effectivenessByScenario[firstActiveId] = {
        ...RISK_REDUCTION_TIERS[1].range,
      };
    }
    const newControl: EnterpriseControl = {
      id: `custom-${Date.now()}`,
      name: "New Security Initiative",
      category: "Custom",
      capex: 0,
      annualOpex: 45_000,
      horizonYears: 1,
      effectivenessByScenario,
      enabled: true,
    };
    setState((prev) => ({
      ...prev,
      controls: [...prev.controls, newControl],
    }));
  };

  const handleUpdateControl = (
    id: string,
    patch: Partial<EnterpriseControl>
  ) => {
    setState((prev) => ({
      ...prev,
      controls: prev.controls.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleSetControlEffectiveness = (
    controlId: string,
    scenarioId: string,
    nextRange: ThreePointEstimate | null
  ) => {
    setState((prev) => ({
      ...prev,
      controls: prev.controls.map((c) => {
        if (c.id !== controlId) return c;
        const nextMap = { ...c.effectivenessByScenario };
        if (nextRange === null) {
          delete nextMap[scenarioId];
        } else {
          nextMap[scenarioId] = nextRange;
        }
        return { ...c, effectivenessByScenario: nextMap };
      }),
    }));
  };

  const handleRemoveControl = (id: string) => {
    setState((prev) => ({
      ...prev,
      controls: prev.controls.filter((c) => c.id !== id),
    }));
  };

  const handleCopyShareLink = async () => {
    const hash = encodeStateToHash(state);
    window.history.replaceState(null, "", hash);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ input: state, output: result }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quantivis-enterprise-portfolio.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1>Quantivis</h1>
            <p className="subtitle">
              Quick &amp; dirty cyber risk &amp; ROI quantifier for CISOs
            </p>
          </div>
          <span
            className="privacy-pill"
            title="All Monte Carlo calculations run locally in your browser"
          >
            <Lock size={12} /> 100% Client-Side
          </span>
        </div>

        <div className="toolbar no-print">
          <select
            aria-label="Currency"
            className="select-input"
            value={state.currency}
            onChange={(e) =>
              handleCurrencyChange(e.target.value as CurrencyCode)
            }
          >
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
            <option value="NGN">NGN (₦)</option>
          </select>

          {page === "calculator" && (
            <>
              <button
                type="button"
                className={`btn ${showMath ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setShowMath((v) => !v)}
              >
                <Calculator size={15} /> How Costs &amp; Math Work
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleCopyShareLink}
              >
                <Copy size={15} /> {copied ? "Link Copied" : "Share Link"}
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleExportJson}
              >
                <Download size={15} /> Export JSON
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.print()}
              >
                <Printer size={15} /> Print Board Brief
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setFeedbackOpen(true)}
          >
            <MessageSquarePlus size={15} /> Feedback
          </button>

          <a
            href="https://github.com/Oluleke-DO/quantivis"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost"
            title="View Quantivis Source on GitHub"
          >
            GitHub ↗
          </a>
        </div>
      </header>

      <nav className="page-tabs no-print" aria-label="Application pages">
        <button
          type="button"
          className={`page-tab ${
            page === "calculator" ? "page-tab-active" : ""
          }`}
          onClick={() => setPage("calculator")}
        >
          <Calculator size={16} />
          <span>1. Enterprise Risk &amp; Budget Calculator</span>
        </button>
        <button
          type="button"
          className={`page-tab ${page === "guide" ? "page-tab-active" : ""}`}
          onClick={() => setPage("guide")}
        >
          <BookOpen size={16} />
          <span>2. Easy Guide (How It Works)</span>
        </button>
      </nav>

      {page === "guide" ? (
        <GuidePage
          currency={state.currency}
          onStartCalculator={handleStartCalculator}
        />
      ) : (
        <main className="main-grid">
          {/* LEFT COLUMN: ENTERPRISE RISK AREAS & SHARED CONTROLS */}
          <section className="panel inputs-panel">
            <div className="panel-section">
              <label className="field-group">
                <span className="field-label">Starter Industry Profile</span>
                <select
                  className="select-input full-width"
                  value={state.profileId ?? "banking-onprem-usd"}
                  onChange={(e) =>
                    handleProfileChange(e.target.value as EnterpriseProfileId)
                  }
                >
                  <option value="global-usd">
                    Global Hybrid Enterprise (USD)
                  </option>
                  <option value="banking-onprem-usd">
                    On-Premises Banking &amp; Financial Services (USD)
                  </option>
                </select>
              </label>

              <div className="section-head">
                <h2>1. Risk Areas ({activeScenarios.length} active)</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm no-print"
                  onClick={handleAddScenario}
                >
                  <Plus size={14} /> Add Risk
                </button>
              </div>

              <div className="controls-list">
                {state.scenarios.map((s) => {
                  const isExpanded = expandedScenarioId === s.id;
                  const tefLvl = matchQualitativeLevel(
                    s.threatFrequencyPerYear,
                    THREAT_FREQUENCY_TIERS
                  );
                  const vulnLvl = matchQualitativeLevel(
                    s.controlFailureRatePct,
                    VULNERABILITY_TIERS
                  );
                  const impLvl = matchQualitativeLevel(
                    s.impactCost,
                    impactTiers
                  );

                  return (
                    <div
                      key={s.id}
                      className={`control-card ${
                        s.enabled ? "control-selected" : "control-disabled"
                      }`}
                    >
                      <div className="control-top">
                        <label className="checkbox-wrap">
                          <input
                            type="checkbox"
                            checked={s.enabled}
                            onChange={(e) =>
                              handleUpdateScenario(s.id, {
                                enabled: e.target.checked,
                              })
                            }
                          />
                          <input
                            type="text"
                            className="control-name-input"
                            value={s.name}
                            onChange={(e) =>
                              handleUpdateScenario(s.id, {
                                name: e.target.value,
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="icon-btn no-print"
                          aria-label={isExpanded ? "Collapse" : "Edit"}
                          onClick={() =>
                            setExpandedScenarioId(isExpanded ? null : s.id)
                          }
                        >
                          {isExpanded ? (
                            <ChevronDown size={15} />
                          ) : (
                            <ChevronRight size={15} />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${s.name}`}
                          className="icon-btn no-print"
                          onClick={() => handleRemoveScenario(s.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="control-meta">
                        <span className="badge">
                          Freq: {tefLvl.toUpperCase()}
                        </span>
                        <span className="badge">
                          Weakness: {vulnLvl.toUpperCase()}
                        </span>
                        <span className="badge">
                          Impact: {impLvl.toUpperCase()}
                        </span>
                      </div>

                      {isExpanded && (
                        <div className="scenario-expanded">
                          <QualitativeSelector
                            label="How often is this attacked?"
                            tiers={THREAT_FREQUENCY_TIERS}
                            value={s.threatFrequencyPerYear}
                            onSelectTier={(next) =>
                              handleUpdateScenario(s.id, {
                                threatFrequencyPerYear: next,
                              })
                            }
                          />
                          <QualitativeSelector
                            label="How easy is it to get past current defenses?"
                            tiers={VULNERABILITY_TIERS}
                            value={s.controlFailureRatePct}
                            onSelectTier={(next) =>
                              handleUpdateScenario(s.id, {
                                controlFailureRatePct: next,
                              })
                            }
                          />
                          <QualitativeSelector
                            label="How big is the financial hit if it happens?"
                            tiers={impactTiers}
                            value={s.impactCost}
                            onSelectTier={(next) =>
                              handleUpdateScenario(s.id, { impactCost: next })
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel-section">
              <div className="section-head">
                <h2>2. Budget &amp; Shared Controls</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm no-print"
                  onClick={handleAddControl}
                >
                  <Plus size={14} /> Add Control
                </button>
              </div>

              <label className="field-group budget-box">
                <div className="field-header">
                  <span className="field-label">
                    Enterprise Budget Cap ({state.currency}/yr)
                  </span>
                  <span className="budget-readout">
                    {formatCurrency(state.budgetCap, state.currency)}
                  </span>
                </div>
                <input
                  type="number"
                  className="text-input"
                  min={0}
                  step={10000}
                  value={state.budgetCap}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      budgetCap: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </label>

              <div className="controls-list">
                {state.controls.map((c) => {
                  const tco = c.annualOpex + c.capex / Math.max(c.horizonYears || 1, 1);
                  const isSelected = selectedIds.has(c.id);
                  return (
                    <div
                      key={c.id}
                      className={`control-card ${
                        !c.enabled
                          ? "control-disabled"
                          : isSelected
                            ? "control-selected"
                            : "control-overbudget"
                      }`}
                    >
                      <div className="control-top">
                        <label className="checkbox-wrap">
                          <input
                            type="checkbox"
                            checked={c.enabled}
                            onChange={(e) =>
                              handleUpdateControl(c.id, {
                                enabled: e.target.checked,
                              })
                            }
                          />
                          <input
                            type="text"
                            className="control-name-input"
                            value={c.name}
                            onChange={(e) =>
                              handleUpdateControl(c.id, {
                                name: e.target.value,
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          aria-label={`Remove ${c.name}`}
                          className="icon-btn no-print"
                          onClick={() => handleRemoveControl(c.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="control-meta">
                        <span className="badge">{c.category}</span>
                        <span className="tco-tag">
                          Cost: {formatCurrency(tco, state.currency)}/yr
                        </span>
                        <span
                          className={`status-pill ${
                            !c.enabled
                              ? "pill-muted"
                              : isSelected
                                ? "pill-green"
                                : "pill-amber"
                          }`}
                        >
                          {!c.enabled
                            ? "Disabled"
                            : isSelected
                              ? "Selected"
                              : "Over Budget"}
                        </span>
                      </div>

                      <label className="mini-field">
                        <span>Annual Cost (OpEx/yr — counted once)</span>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={Math.round(tco)}
                          onChange={(e) =>
                            handleUpdateControl(c.id, {
                              capex: 0,
                              annualOpex: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                              horizonYears: 1,
                            })
                          }
                        />
                      </label>

                      <div className="eff-matrix">
                        <span className="field-label">
                          Effectiveness per Risk Area
                        </span>
                        {activeScenarios.length === 0 ? (
                          <span className="field-hint">
                            Enable at least one Risk Area above.
                          </span>
                        ) : (
                          activeScenarios.map((s) => {
                            const currentEst = c.effectivenessByScenario[s.id];
                            const currentLevel =
                              currentEst && currentEst.high > 0
                                ? matchQualitativeLevel(
                                    currentEst,
                                    RISK_REDUCTION_TIERS
                                  )
                                : "none";
                            return (
                              <div key={s.id} className="eff-row">
                                <span className="eff-risk-name" title={s.name}>
                                  {s.name}
                                </span>
                                <div className="eff-pills">
                                  <button
                                    type="button"
                                    className={`eff-btn ${
                                      currentLevel === "none"
                                        ? "eff-none-active"
                                        : ""
                                    }`}
                                    onClick={() =>
                                      handleSetControlEffectiveness(
                                        c.id,
                                        s.id,
                                        null
                                      )
                                    }
                                  >
                                    None
                                  </button>
                                  {RISK_REDUCTION_TIERS.map((tier) => (
                                    <button
                                      key={tier.level}
                                      type="button"
                                      className={`eff-btn qual-${tier.level} ${
                                        currentLevel === tier.level
                                          ? "qual-active"
                                          : ""
                                      }`}
                                      onClick={() =>
                                        handleSetControlEffectiveness(
                                          c.id,
                                          s.id,
                                          { ...tier.range }
                                        )
                                      }
                                    >
                                      {tier.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: ENTERPRISE DECISION DASHBOARD */}
          <section className="dashboard-col">
            {error && <div className="error-banner">{error}</div>}

            {result && (
              <>
                <div className="kpi-grid">
                  <div className="kpi-card">
                    <span className="kpi-label">
                      Enterprise Baseline Loss (ALE)
                    </span>
                    <strong className="kpi-value text-red">
                      {formatCurrency(result.baselineStats.mean, state.currency)}
                    </strong>
                    <span className="kpi-sub">
                      P90 Tail Risk:{" "}
                      {formatCurrency(result.baselineStats.p90, state.currency)}
                    </span>
                  </div>

                  <div className="kpi-card">
                    <span className="kpi-label">
                      Enterprise Mitigated Loss (ALE)
                    </span>
                    <strong className="kpi-value text-green">
                      {formatCurrency(
                        result.combinedMitigatedStats.mean,
                        state.currency
                      )}
                    </strong>
                    <span className="kpi-sub">
                      P90 Tail Risk:{" "}
                      {formatCurrency(
                        result.combinedMitigatedStats.p90,
                        state.currency
                      )}
                    </span>
                  </div>

                  <div className="kpi-card">
                    <span className="kpi-label">Selected Portfolio Spend</span>
                    <strong className="kpi-value">
                      {formatCurrency(
                        result.totalAnnualizedSpend,
                        state.currency
                      )}
                      <small>/yr</small>
                    </strong>
                    <span className="kpi-sub">
                      {result.selectedControls.length} control
                      {result.selectedControls.length === 1 ? "" : "s"} selected
                      • Cost counted once
                    </span>
                  </div>

                  <div className="kpi-card">
                    <span className="kpi-label">
                      Enterprise Net Benefit &amp; ROSI
                    </span>
                    <strong
                      className={`kpi-value ${
                        result.combinedNetBenefit >= 0
                          ? "text-green"
                          : "text-red"
                      }`}
                    >
                      {formatCurrency(
                        result.combinedNetBenefit,
                        state.currency
                      )}
                      <small>/yr</small>
                    </strong>
                    <span className="kpi-sub">
                      ROSI: {formatPct(result.combinedRosiPct)} • Payback:{" "}
                      {result.combinedPaybackMonths !== null
                        ? `${result.combinedPaybackMonths.toFixed(1)} mo`
                        : "—"}
                    </span>
                  </div>
                </div>

                {showMath && (
                  <div className="panel math-panel">
                    <h3>How Incident Costs &amp; Risk Are Calculated (Plain English)</h3>
                    <p>
                      You don&apos;t need statistics to read this. Every incident
                      cost combines 4 real-world business bills:{" "}
                      <strong>1) Downtime &amp; lost revenue</strong>,{" "}
                      <strong>2) Forensics &amp; IT recovery</strong>,{" "}
                      <strong>3) Regulatory fines &amp; legal</strong>, and{" "}
                      <strong>4) Direct fraud, extortion, or customer churn</strong>.
                    </p>
                    <ul>
                      <li>
                        <strong>How we price a Ransomware attack (example):</strong>{" "}
                        If attackers try roughly <code>1.5×/yr</code> (Medium),
                        get past current defenses <code>25%</code> of the time
                        (Medium), and a full core outage costs{" "}
                        <code>
                          {formatCurrency(
                            impactTiers[2].range.likely,
                            state.currency,
                            true
                          )}
                        </code>{" "}
                        (High), your average yearly exposure before new tools is
                        roughly{" "}
                        <code>
                          1.5 × 25% ×{" "}
                          {formatCurrency(
                            impactTiers[2].range.likely,
                            state.currency,
                            true
                          )}{" "}
                          ≈{" "}
                          {formatCurrency(
                            1.5 * 0.25 * impactTiers[2].range.likely,
                            state.currency,
                            true
                          )}
                          /yr
                        </code>
                        .
                      </li>
                      <li>
                        <strong>Why 10,000 simulations?</strong> Instead of a
                        single guess, Quantivis rolls the dice{" "}
                        <strong>
                          {DEFAULT_CONFIG.iterations.toLocaleString()} times
                        </strong>{" "}
                        ({durationMs} ms in your browser). Most simulated years
                        have 0 attacks, some have 1, and a few unlucky years have
                        2+. The average is your <strong>Expected Yearly Loss</strong>,
                        and the worst 1-in-10 year is your{" "}
                        <strong>P90 Tail Risk</strong>.
                      </li>
                      <li>
                        <strong>Shared Controls:</strong> Each tool&apos;s
                        annual cost is counted <strong>once</strong>, while its
                        risk reduction is summed across every risk area it
                        protects.
                      </li>
                    </ul>

                    <div className="math-table-wrap">
                      <table className="math-table">
                        <thead>
                          <tr>
                            <th>Tier</th>
                            <th>What It Means in Real Life (Impact Cost)</th>
                            <th>Incident Cost Range ({state.currency})</th>
                            <th>Attempts / yr</th>
                            <th>Defense Weakness</th>
                            <th>Control Reduction</th>
                          </tr>
                        </thead>
                        <tbody>
                          {THREAT_FREQUENCY_TIERS.map((tf, idx) => {
                            const vuln = VULNERABILITY_TIERS[idx];
                            const imp = impactTiers[idx];
                            const rr = RISK_REDUCTION_TIERS[idx];
                            const realLifeExamples = [
                              "Contained to 1–2 systems, <1 day cleanup, no fine",
                              "Departmental / channel outage (1–3 days), IR engaged",
                              "Core service / Ransomware (3–7 days), forensics + fines",
                              "Bank-wide / systemic outage, major sanctions & churn",
                            ];
                            return (
                              <tr key={tf.level}>
                                <td>
                                  <strong>{tf.label}</strong>
                                </td>
                                <td>{realLifeExamples[idx]}</td>
                                <td>
                                  <code>
                                    {formatRange(
                                      imp.range,
                                      "currency",
                                      state.currency
                                    )}
                                  </code>
                                </td>
                                <td>
                                  <code>{formatRange(tf.range, "attempts")}</code>
                                </td>
                                <td>
                                  <code>{formatRange(vuln.range, "pct")}</code>
                                </td>
                                <td>
                                  {rr ? (
                                    <code>{formatRange(rr.range, "pct")}</code>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="panel">
                  <div className="panel-head-inline">
                    <h3>Risk Area Comparison (Enterprise Breakdown)</h3>
                    <span className="field-hint">
                      Side-by-side exposure before vs. after selected controls
                    </span>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Risk Area</th>
                          <th className="num">Baseline Loss / yr</th>
                          <th className="num">Mitigated Loss / yr</th>
                          <th className="num">Risk Reduced / yr</th>
                          <th className="num">Reduction</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.scenarioBreakdowns.map((b) => {
                          const pctDrop =
                            b.baselineStats.mean > 0
                              ? (b.annualRiskReduction / b.baselineStats.mean) *
                                100
                              : 0;
                          return (
                            <tr key={b.scenario.id}>
                              <td>
                                <strong>{b.scenario.name}</strong>
                              </td>
                              <td className="num text-red">
                                {formatCurrency(
                                  b.baselineStats.mean,
                                  state.currency
                                )}
                              </td>
                              <td className="num text-green">
                                {formatCurrency(
                                  b.mitigatedStats.mean,
                                  state.currency
                                )}
                              </td>
                              <td className="num">
                                {formatCurrency(
                                  b.annualRiskReduction,
                                  state.currency
                                )}
                              </td>
                              <td className="num text-green">
                                -{pctDrop.toFixed(0)}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="charts-grid">
                  <div className="panel">
                    <div className="panel-head-inline">
                      <h3>Enterprise Loss Exceedance Curve</h3>
                      <span className="field-hint">
                        Probability of exceeding total annual loss
                      </span>
                    </div>
                    <LossExceedanceChart
                      baseline={result.baselineStats}
                      mitigated={result.combinedMitigatedStats}
                      currency={state.currency}
                    />
                  </div>

                  <div className="panel">
                    <div className="panel-head-inline">
                      <h3>Spend vs. Enterprise Risk Reduction</h3>
                      <span className="field-hint">
                        Total value across all active risk areas
                      </span>
                    </div>
                    <SpendVsReductionChart
                      analyses={result.controlAnalyses}
                      currency={state.currency}
                    />
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head-inline">
                    <h3>Ranked Enterprise Investment Portfolio</h3>
                    <span className="field-hint">
                      Sorted by Enterprise Risk Reduced per {state.currency} spent
                    </span>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Control / Initiative</th>
                          <th>Status</th>
                          <th className="num">Annual Cost</th>
                          <th className="num">Enterprise Risk Reduced / yr</th>
                          <th className="num">Return / $1</th>
                          <th className="num">ROSI</th>
                          <th className="num">Payback</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.controlAnalyses.map((item) => {
                          const isSelected = selectedIds.has(item.control.id);
                          const protectedCount = activeScenarios.filter(
                            (s) =>
                              (item.control.effectivenessByScenario[s.id]
                                ?.high ?? 0) > 0
                          ).length;
                          return (
                            <tr key={item.control.id}>
                              <td>
                                <strong>{item.control.name}</strong>
                                <div className="table-sub">
                                  {item.control.category} • Protects{" "}
                                  {protectedCount} risk area
                                  {protectedCount === 1 ? "" : "s"}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`status-pill ${
                                    !item.control.enabled
                                      ? "pill-muted"
                                      : isSelected
                                        ? "pill-green"
                                        : "pill-amber"
                                  }`}
                                >
                                  {!item.control.enabled
                                    ? "Disabled"
                                    : isSelected
                                      ? "Selected"
                                      : "Over Budget"}
                                </span>
                              </td>
                              <td className="num">
                                {formatCurrency(
                                  item.annualizedTco,
                                  state.currency
                                )}
                              </td>
                              <td className="num">
                                {formatCurrency(
                                  item.annualRiskReduction,
                                  state.currency
                                )}
                              </td>
                              <td className="num">
                                {item.riskReducedPerDollar !== null
                                  ? `${item.riskReducedPerDollar.toFixed(1)}x`
                                  : "—"}
                              </td>
                              <td
                                className={`num ${
                                  (item.rosiPct ?? 0) >= 0
                                    ? "text-green"
                                    : "text-red"
                                }`}
                              >
                                {formatPct(item.rosiPct)}
                              </td>
                              <td className="num">
                                {item.paybackMonths !== null
                                  ? `${item.paybackMonths.toFixed(1)} mo`
                                  : "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        </main>
      )}

      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        contextSummary={`Profile: ${state.profileId ?? "banking-onprem-usd"} | Currency: ${state.currency} | Budget Cap: ${formatCurrency(state.budgetCap, state.currency)} | Active Risk Areas: ${activeScenarios.map((s) => s.name).join(", ")} | Controls: ${state.controls.length}`}
      />
    </div>
  );
}
export default App;
