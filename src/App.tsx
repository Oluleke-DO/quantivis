import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Calculator,
  Copy,
  Download,
  Lock,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { KNOWLEDGE_PRESETS } from "./knowledge";
import {
  calculateAnnualizedTco,
  DEFAULT_CONFIG,
  type ControlExpenditure,
  type PortfolioResult,
  type ScenarioInput,
  type ThreePointEstimate,
} from "./quantivis_core";
import {
  LossExceedanceChart,
  SpendVsReductionChart,
} from "./components/Charts";
import { GuidePage } from "./components/GuidePage";
import {
  decodeStateFromHash,
  encodeStateToHash,
  formatCurrency,
  formatPct,
  type CurrencyCode,
} from "./utils/format";
import {
  formatRange,
  IMPACT_COST_TIERS,
  matchQualitativeLevel,
  THREAT_FREQUENCY_TIERS,
  VULNERABILITY_TIERS,
  type QualitativeOption,
} from "./utils/qualitative";
import type { WorkerRequest, WorkerResponse } from "./worker/simWorker";

interface PersistedState {
  presetId: string;
  currency: CurrencyCode;
  budgetCap: number;
  scenario: ScenarioInput;
  controls: ControlExpenditure[];
}

function getInitialState(): PersistedState {
  const fromHash = decodeStateFromHash<PersistedState>(window.location.hash);
  if (fromHash && fromHash.scenario && Array.isArray(fromHash.controls)) {
    return fromHash;
  }
  const first = KNOWLEDGE_PRESETS[0];
  return {
    presetId: first.id,
    currency: "USD",
    budgetCap: first.defaultBudgetCap,
    scenario: structuredClone(first.scenario),
    controls: structuredClone(first.controls),
  };
}

interface ThreePointRowProps {
  label: string;
  hint?: string;
  value: ThreePointEstimate;
  step?: number;
  min?: number;
  max?: number;
  onChange: (next: ThreePointEstimate) => void;
}

function ThreePointRow({
  label,
  hint,
  value,
  step = 1,
  min = 0,
  max,
  onChange,
}: ThreePointRowProps) {
  return (
    <div className="field-group">
      <div className="field-header">
        <span className="field-label">{label}</span>
        {hint && <span className="field-hint">{hint}</span>}
      </div>
      <div className="triple-grid">
        <label className="mini-field">
          <span>Low</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value.low}
            onChange={(e) =>
              onChange({ ...value, low: Number(e.target.value) || 0 })
            }
          />
        </label>
        <label className="mini-field">
          <span>Likely</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value.likely}
            onChange={(e) =>
              onChange({ ...value, likely: Number(e.target.value) || 0 })
            }
          />
        </label>
        <label className="mini-field">
          <span>High</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value.high}
            onChange={(e) =>
              onChange({ ...value, high: Number(e.target.value) || 0 })
            }
          />
        </label>
      </div>
    </div>
  );
}

interface QualitativeSelectorProps {
  label: string;
  question: string;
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
          <span className="qual-custom-tag">Preset / Custom</span>
        )}
      </div>
      <span className="field-hint">{question}</span>
      <div className="qual-grid" role="group" aria-label={label}>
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
  const [page, setPage] = useState<AppPage>(() => {
    const fromHash = decodeStateFromHash<PersistedState>(window.location.hash);
    return fromHash && fromHash.scenario ? "calculator" : "guide";
  });
  const [state, setState] = useState<PersistedState>(getInitialState);
  const [result, setResult] = useState<PortfolioResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [showMath, setShowMath] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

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
        scenario: state.scenario,
        controls: state.controls,
        budgetCap: state.budgetCap,
        config: DEFAULT_CONFIG,
      };
      workerRef.current.postMessage(payload);
    }, 90);

    return () => window.clearTimeout(timer);
  }, [state.scenario, state.controls, state.budgetCap]);

  const selectedIds = useMemo(
    () => new Set(result?.selectedControls.map((s) => s.control.id) ?? []),
    [result]
  );

  const handlePresetChange = (presetId: string) => {
    const preset = KNOWLEDGE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setState((prev) => ({
      ...prev,
      presetId: preset.id,
      budgetCap: preset.defaultBudgetCap,
      scenario: structuredClone(preset.scenario),
      controls: structuredClone(preset.controls),
    }));
  };

  const handleStartCalculator = (presetId?: string) => {
    if (presetId) {
      handlePresetChange(presetId);
    }
    setPage("calculator");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAddControl = () => {
    const newControl: ControlExpenditure = {
      id: `custom-${Date.now()}`,
      name: "New Security Initiative",
      category: "Custom",
      capex: 25_000,
      annualOpex: 35_000,
      horizonYears: 3,
      riskReductionPct: { low: 20, likely: 35, high: 50 },
      enabled: true,
    };
    setState((prev) => ({
      ...prev,
      controls: [...prev.controls, newControl],
    }));
  };

  const handleUpdateControl = (
    id: string,
    patch: Partial<ControlExpenditure>
  ) => {
    setState((prev) => ({
      ...prev,
      controls: prev.controls.map((c) => (c.id === id ? { ...c, ...patch } : c)),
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
    a.download = `quantivis-${state.scenario.id}.json`;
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
              Open-source CISO budget &amp; cyber risk quantification
            </p>
          </div>
          <span className="privacy-pill" title="All Monte Carlo calculations run locally in your browser">
            <Lock size={12} /> 100% Client-Side
          </span>
        </div>

        <div className="toolbar no-print">
          <select
            aria-label="Currency"
            className="select-input"
            value={state.currency}
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                currency: e.target.value as CurrencyCode,
              }))
            }
          >
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>

          {page === "calculator" && (
            <>
              <button
                type="button"
                className={`btn ${showMath ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setShowMath((v) => !v)}
              >
                <Calculator size={15} /> Show FAIR Math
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
        </div>
      </header>

      <nav className="page-tabs no-print" aria-label="Application pages">
        <button
          type="button"
          className={`page-tab ${page === "guide" ? "page-tab-active" : ""}`}
          onClick={() => setPage("guide")}
        >
          <BookOpen size={16} />
          <span>1. Easy Guide (Start Here)</span>
        </button>
        <button
          type="button"
          className={`page-tab ${page === "calculator" ? "page-tab-active" : ""}`}
          onClick={() => setPage("calculator")}
        >
          <Calculator size={16} />
          <span>2. Risk &amp; Budget Calculator</span>
        </button>
      </nav>

      {page === "guide" ? (
        <GuidePage
          currency={state.currency}
          onStartCalculator={handleStartCalculator}
        />
      ) : (
        <main className="main-grid">
        {/* LEFT COLUMN: PLAIN-ENGLISH INPUTS */}
        <section className="panel inputs-panel">
          <div className="panel-section">
            <h2>1. Threat Scenario</h2>
            <label className="field-group">
              <span className="field-label">Starter Preset (Knowledge Library)</span>
              <select
                className="select-input full-width"
                value={state.presetId}
                onChange={(e) => handlePresetChange(e.target.value)}
              >
                {KNOWLEDGE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-group">
              <span className="field-label">Scenario Name</span>
              <input
                type="text"
                className="text-input"
                value={state.scenario.name}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    scenario: { ...prev.scenario, name: e.target.value },
                  }))
                }
              />
            </label>

            <QualitativeSelector
              label="How often is this attacked?"
              question="Threat attempts per year"
              tiers={THREAT_FREQUENCY_TIERS}
              value={state.scenario.threatFrequencyPerYear}
              onSelectTier={(next) =>
                setState((prev) => ({
                  ...prev,
                  scenario: { ...prev.scenario, threatFrequencyPerYear: next },
                }))
              }
            />

            <QualitativeSelector
              label="How easy is it to get past current defenses?"
              question="Current control failure rate"
              tiers={VULNERABILITY_TIERS}
              value={state.scenario.controlFailureRatePct}
              onSelectTier={(next) =>
                setState((prev) => ({
                  ...prev,
                  scenario: { ...prev.scenario, controlFailureRatePct: next },
                }))
              }
            />

            <QualitativeSelector
              label="How big is the financial hit if it happens?"
              question={`Financial loss per incident (${state.currency})`}
              tiers={IMPACT_COST_TIERS}
              value={state.scenario.impactCost}
              onSelectTier={(next) =>
                setState((prev) => ({
                  ...prev,
                  scenario: { ...prev.scenario, impactCost: next },
                }))
              }
            />
          </div>

          <div className="panel-section">
            <div className="section-head">
              <h2>2. Budget &amp; Candidate Controls</h2>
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
                  Annualized Budget Cap ({state.currency}/yr)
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
                const tco = calculateAnnualizedTco(c);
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
                            handleUpdateControl(c.id, { name: e.target.value })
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
                        TCO: {formatCurrency(tco, state.currency)}/yr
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

                    <div className="triple-grid">
                      <label className="mini-field">
                        <span>CapEx</span>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={c.capex}
                          onChange={(e) =>
                            handleUpdateControl(c.id, {
                              capex: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </label>
                      <label className="mini-field">
                        <span>OpEx/yr</span>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={c.annualOpex}
                          onChange={(e) =>
                            handleUpdateControl(c.id, {
                              annualOpex: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </label>
                      <label className="mini-field">
                        <span>Horizon (yr)</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          step={1}
                          value={c.horizonYears}
                          onChange={(e) =>
                            handleUpdateControl(c.id, {
                              horizonYears: Math.max(
                                1,
                                Number(e.target.value) || 1
                              ),
                            })
                          }
                        />
                      </label>
                    </div>

                    <ThreePointRow
                      label="Risk reduction (%)"
                      step={5}
                      max={100}
                      value={c.riskReductionPct}
                      onChange={(next) =>
                        handleUpdateControl(c.id, { riskReductionPct: next })
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: EXECUTIVE DECISION DASHBOARD */}
        <section className="dashboard-col">
          {error && <div className="error-banner">{error}</div>}

          {result && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <span className="kpi-label">Baseline Annual Loss (ALE)</span>
                  <strong className="kpi-value text-red">
                    {formatCurrency(result.baselineStats.mean, state.currency)}
                  </strong>
                  <span className="kpi-sub">
                    P90 Tail Risk:{" "}
                    {formatCurrency(result.baselineStats.p90, state.currency)}
                  </span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">Mitigated Annual Loss (ALE)</span>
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
                    CapEx {formatCurrency(result.totalCapex, state.currency)} •
                    OpEx {formatCurrency(result.totalAnnualOpex, state.currency)}
                    /yr
                  </span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">Net Benefit &amp; ROSI</span>
                  <strong
                    className={`kpi-value ${
                      result.combinedNetBenefit >= 0 ? "text-green" : "text-red"
                    }`}
                  >
                    {formatCurrency(result.combinedNetBenefit, state.currency)}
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
                  <h3>FAIR + Monte Carlo Transparency</h3>
                  <p>
                    Quantivis maps your qualitative choices (
                    <strong>Low / Medium / High / Critical</strong>) to
                    calibrated 3-point ranges and runs{" "}
                    <strong>
                      {DEFAULT_CONFIG.iterations.toLocaleString()} deterministic
                      iterations
                    </strong>{" "}
                    (seed <code>{DEFAULT_CONFIG.seed}</code>, completed in{" "}
                    <code>{durationMs} ms</code>) in a browser Web Worker:
                  </p>
                  <ul>
                    <li>
                      <strong>Active Threat Frequency (TEF):</strong>{" "}
                      <code>
                        {formatRange(
                          state.scenario.threatFrequencyPerYear,
                          "attempts",
                          state.currency
                        )}
                      </code>{" "}
                      (
                      {matchQualitativeLevel(
                        state.scenario.threatFrequencyPerYear,
                        THREAT_FREQUENCY_TIERS
                      ).toUpperCase()}
                      )
                    </li>
                    <li>
                      <strong>Active Vulnerability (Failure Rate):</strong>{" "}
                      <code>
                        {formatRange(
                          state.scenario.controlFailureRatePct,
                          "pct",
                          state.currency
                        )}
                      </code>{" "}
                      (
                      {matchQualitativeLevel(
                        state.scenario.controlFailureRatePct,
                        VULNERABILITY_TIERS
                      ).toUpperCase()}
                      )
                    </li>
                    <li>
                      <strong>Active Loss Magnitude (Impact):</strong>{" "}
                      <code>
                        {formatRange(
                          state.scenario.impactCost,
                          "currency",
                          state.currency
                        )}
                      </code>{" "}
                      (
                      {matchQualitativeLevel(
                        state.scenario.impactCost,
                        IMPACT_COST_TIERS
                      ).toUpperCase()}
                      )
                    </li>
                    <li>
                      <strong>Sampling:</strong> Each Low/Likely/High range is
                      sampled from a Modified PERT distribution (
                      <code>λ = 4</code>).
                    </li>
                    <li>
                      <strong>Annual Loss Events:</strong> Drawn from{" "}
                      <code>Poisson(TEF × Vulnerability × ∏(1 − Efficacyᵢ))</code>
                      , summing per-event Impact Cost.
                    </li>
                    <li>
                      <strong>Annualized TCO:</strong>{" "}
                      <code>CapEx / Horizon + Annual OpEx</code>.
                    </li>
                    <li>
                      <strong>ROSI:</strong>{" "}
                      <code>(Risk Reduction − Annualized TCO) / Annualized TCO</code>.
                    </li>
                  </ul>

                  <div className="math-table-wrap">
                    <table className="math-table">
                      <thead>
                        <tr>
                          <th>Qualitative Tier</th>
                          <th>Threat Attempts / yr (TEF)</th>
                          <th>Control Failure Rate (Vuln)</th>
                          <th>Loss per Incident ({state.currency})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {THREAT_FREQUENCY_TIERS.map((tf, idx) => {
                          const vuln = VULNERABILITY_TIERS[idx];
                          const imp = IMPACT_COST_TIERS[idx];
                          return (
                            <tr key={tf.level}>
                              <td>
                                <strong>{tf.label}</strong>
                              </td>
                              <td>
                                <code>{formatRange(tf.range, "attempts")}</code>
                              </td>
                              <td>
                                <code>{formatRange(vuln.range, "pct")}</code>
                              </td>
                              <td>
                                <code>
                                  {formatRange(
                                    imp.range,
                                    "currency",
                                    state.currency
                                  )}
                                </code>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="charts-grid">
                <div className="panel">
                  <div className="panel-head-inline">
                    <h3>Loss Exceedance Curve</h3>
                    <span className="field-hint">
                      Probability of exceeding annual loss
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
                    <h3>Spend vs. Risk Reduction</h3>
                    <span className="field-hint">
                      Individual control cost-effectiveness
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
                  <h3>Ranked Investment Portfolio</h3>
                  <span className="field-hint">
                    Sorted by Risk Reduced per {state.currency} spent
                  </span>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Control / Initiative</th>
                        <th>Status</th>
                        <th className="num">Annualized TCO</th>
                        <th className="num">Risk Reduced / yr</th>
                        <th className="num">Return / $1</th>
                        <th className="num">ROSI</th>
                        <th className="num">Payback</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.controlAnalyses.map((item) => {
                        const isSelected = selectedIds.has(item.control.id);
                        return (
                          <tr key={item.control.id}>
                            <td>
                              <strong>{item.control.name}</strong>
                              <div className="table-sub">
                                {item.control.category}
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
    </div>
  );
}
export default App;
