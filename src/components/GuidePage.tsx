import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  DollarSign,
  HelpCircle,
  Lock,
  ShieldAlert,
  Sliders,
  Sparkles,
} from "lucide-react";
import { KNOWLEDGE_PRESETS } from "../knowledge";
import { formatCurrency, type CurrencyCode } from "../utils/format";

interface GuidePageProps {
  currency: CurrencyCode;
  onStartCalculator: (presetId?: string) => void;
}

export function GuidePage({ currency, onStartCalculator }: GuidePageProps) {
  return (
    <div className="guide-shell">
      {/* HERO */}
      <section className="panel guide-hero">
        <div className="guide-hero-copy">
          <span className="guide-eyebrow">
            <Sparkles size={14} /> Plain-English Quick Start
          </span>
          <h2>
            Should we spend $250k on security tools—or are we overspending?
          </h2>
          <p className="guide-lead">
            Quantivis helps you answer that in plain financial terms. You enter
            rough estimates for a cyber threat and a few security tools;
            Quantivis runs 10,000 simulations in your browser and shows you{" "}
            <strong>how much money you save</strong>,{" "}
            <strong>which tools give the best bang for your buck</strong>, and{" "}
            <strong>what fits in your budget</strong>.
          </p>
          <div className="guide-hero-actions">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => onStartCalculator()}
            >
              Open Risk &amp; Budget Calculator <ArrowRight size={16} />
            </button>
            <span className="guide-privacy-note">
              <Lock size={14} /> Everything runs 100% in your browser. Nothing is
              uploaded or saved on any server.
            </span>
          </div>
        </div>
      </section>

      {/* SECTION 1: WHAT TO INPUT */}
      <section className="guide-section">
        <div className="guide-section-head">
          <h3>Part 1: What You Need to Enter (No Math Required)</h3>
          <p>
            For the threat scenario, just pick{" "}
            <strong>Low, Medium, High, or Critical</strong>. Quantivis
            automatically translates your choice into calibrated statistical
            ranges behind the scenes (click <strong>Show FAIR Math</strong> on
            the calculator anytime to see the exact numbers).
          </p>
        </div>

        <div className="guide-grid-2">
          <div className="panel guide-card">
            <div className="guide-card-title">
              <ShieldAlert size={18} className="icon-red" />
              <h4>1. Pick Your Risk Areas (Left Panel, Top)</h4>
            </div>
            <p className="guide-muted">
              Check the risks you care about (like <em>Ransomware</em>,{" "}
              <em>Wire Fraud</em>, and <em>Cloud Breach</em>) or add your own.
              Click the arrow on any risk to set{" "}
              <strong>Low / Medium / High / Critical</strong> for:
            </p>
            <ul className="guide-list">
              <li>
                <strong>How often is this attacked?</strong> Rare (Low) up to
                Constant (Critical).
              </li>
              <li>
                <strong>How easy is it to get past current defenses?</strong>{" "}
                Strong defenses (Low) up to Exposed (Critical).
              </li>
              <li>
                <strong>How big is the financial hit if it happens?</strong>{" "}
                Minor cleanup (Low) up to Catastrophic (Critical).
              </li>
            </ul>
          </div>

          <div className="panel guide-card">
            <div className="guide-card-title">
              <Sliders size={18} className="icon-accent" />
              <h4>2. Set Budget &amp; Shared Controls (Left Panel, Bottom)</h4>
            </div>
            <p className="guide-muted">
              Enter your enterprise budget once, then list your security tools
              once—even if a tool protects against multiple risks:
            </p>
            <ul className="guide-list">
              <li>
                <strong>Enterprise Budget Cap:</strong> Your total yearly
                allowance across all selected risk areas.
              </li>
              <li>
                <strong>Annual Cost (OpEx/yr):</strong> What the tool costs per
                year (counted <strong>once</strong>, never double-charged).
              </li>
              <li>
                <strong>Effectiveness per Risk Area:</strong> Set{" "}
                <strong>None / Low / Medium / High</strong> for each risk area
                (e.g., MFA is High for Wire Fraud, Medium for Ransomware).
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION 2: HOW TO READ THE RESULTS */}
      <section className="guide-section">
        <div className="guide-section-head">
          <h3>Part 2: How to Read the Results (Plain-English Decoder)</h3>
          <p>
            As soon as you type, the right-hand dashboard updates automatically.
            Here is what every box means:
          </p>
        </div>

        <div className="guide-grid-3">
          <div className="panel guide-card">
            <div className="guide-card-title">
              <DollarSign size={18} className="icon-red" />
              <h4>Baseline vs. Mitigated Loss</h4>
            </div>
            <p>
              <strong>Baseline Annual Loss</strong> is your average yearly cyber
              bill if you buy nothing. <strong>Mitigated Annual Loss</strong> is
              your new yearly risk after buying the recommended tools.
            </p>
            <p className="guide-tip">
              <strong>P90 Tail Risk</strong> = your &ldquo;bad year&rdquo;
              number (a 1-in-10 worst-case year). Boards love seeing this drop.
            </p>
          </div>

          <div className="panel guide-card">
            <div className="guide-card-title">
              <CheckCircle2 size={18} className="icon-green" />
              <h4>Net Benefit, ROSI &amp; Green Pills</h4>
            </div>
            <p>
              <strong>Net Benefit</strong> = Risk Saved minus Tool Cost. If
              it&apos;s <span className="text-green">green (positive)</span>,
              the tools save more money than they cost.
            </p>
            <p className="guide-tip">
              <span className="status-pill pill-green">Selected</span> means
              Quantivis picked this tool for your budget.{" "}
              <span className="status-pill pill-amber">Over Budget</span> means
              it didn&apos;t fit under your cap.
            </p>
          </div>

          <div className="panel guide-card">
            <div className="guide-card-title">
              <BarChart3 size={18} className="icon-accent" />
              <h4>Charts &amp; Ranked Table</h4>
            </div>
            <p>
              <strong>Loss Exceedance Curve:</strong> Lower &amp; further left =
              safer. The gap between the red line and green line is risk
              eliminated.
            </p>
            <p className="guide-tip">
              <strong>Ranked Table:</strong> Look at{" "}
              <strong>Return / $1</strong> (e.g., <code>4.2x</code> means $4.20
              of risk avoided for every $1 spent) and{" "}
              <strong>Payback</strong> (months to break even).
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 3: QUICK-START PRESETS */}
      <section className="guide-section">
        <div className="guide-section-head">
          <h3>Part 3: Jump Straight Into a Ready-Made Example</h3>
          <p>
            Click any scenario below to open the calculator with realistic
            starting numbers already filled in:
          </p>
        </div>

        <div className="preset-cards-grid">
          <button
            type="button"
            className="panel preset-launch-card"
            onClick={() => onStartCalculator("banking-onprem-usd")}
          >
            <div className="preset-launch-top">
              <strong>On-Premises Banking &amp; Financial Services (USD)</strong>
              <ArrowRight size={15} className="preset-arrow" />
            </div>
            <p>
              Calibrated for on-prem core banking, payment switches, PAM, DAM,
              NDR, DLP, and Managed SOC (security tooling in USD).
            </p>
            <div className="preset-launch-meta">
              <span>Budget Cap: $2.50M/yr</span>
              <span>8 shared controls</span>
            </div>
          </button>

          {KNOWLEDGE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="panel preset-launch-card"
              onClick={() => onStartCalculator(preset.id)}
            >
              <div className="preset-launch-top">
                <strong>{preset.name}</strong>
                <ArrowRight size={15} className="preset-arrow" />
              </div>
              <p>{preset.description}</p>
              <div className="preset-launch-meta">
                <span>
                  Default Budget:{" "}
                  {formatCurrency(preset.defaultBudgetCap, currency)}/yr
                </span>
                <span>{preset.controls.length} controls included</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* FOOTER TIPS */}
      <section className="panel guide-footer-tip">
        <HelpCircle size={18} className="icon-accent" />
        <div>
          <strong>Pro Tip for Board Meetings:</strong> Once you&apos;re happy
          with your numbers on the Calculator page, click{" "}
          <strong>Print Board Brief</strong> to save a clean PDF summary, or{" "}
          <strong>Share Link</strong> to send your exact scenario to your CFO.
        </div>
      </section>
    </div>
  );
}
