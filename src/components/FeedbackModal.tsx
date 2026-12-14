import { useState } from "react";
import { Check, Copy, ExternalLink, MessageSquarePlus, X } from "lucide-react";

const REPO_ISSUES_URL = "https://github.com/Oluleke-DO/quantivis/issues/new";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  contextSummary: string;
}

export function FeedbackModal({
  isOpen,
  onClose,
  contextSummary,
}: FeedbackModalProps) {
  const [role, setRole] = useState("CISO / Head of Security");
  const [category, setCategory] = useState("Usability / Improvement");
  const [comment, setComment] = useState("");
  const [includeContext, setIncludeContext] = useState(true);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const buildMarkdown = () => {
    const lines = [
      `### CISO / User Feedback`,
      `- **Role:** ${role}`,
      `- **Category:** ${category}`,
      ``,
      `### Comments`,
      comment.trim() || "(No comment entered)",
    ];
    if (includeContext && contextSummary) {
      lines.push("", "### Current Setup Snapshot", "```", contextSummary, "```");
    }
    return lines.join("\n");
  };

  const handleOpenGitHubIssue = () => {
    const title = `[CISO Feedback] ${category} — ${role}`;
    const body = buildMarkdown();
    const params = new URLSearchParams({
      title,
      body,
      labels: "ciso-feedback",
    });
    window.open(`${REPO_ISSUES_URL}?${params.toString()}`, "_blank", "noopener,noreferrer");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={onClose}
    >
      <div className="panel modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="guide-card-title">
            <MessageSquarePlus size={18} className="icon-accent" />
            <h3 id="feedback-modal-title">Share CISO Feedback</h3>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close feedback form"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <p className="guide-muted">
          Tell us what worked, what felt confusing, or what controls/risks are
          missing. Submissions are collated in GitHub Issues so we can review and
          improve Quantivis.
        </p>

        <div className="modal-form">
          <div className="modal-row-2">
            <label className="field-group">
              <span className="field-label">Your Role</span>
              <select
                className="select-input full-width"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="CISO / Head of Security">
                  CISO / Head of Security
                </option>
                <option value="Security Architect / Engineer">
                  Security Architect / Engineer
                </option>
                <option value="Risk / Governance (GRC)">
                  Risk / Governance (GRC)
                </option>
                <option value="CFO / Finance / Executive">
                  CFO / Finance / Executive
                </option>
                <option value="Other">Other</option>
              </select>
            </label>

            <label className="field-group">
              <span className="field-label">Feedback Type</span>
              <select
                className="select-input full-width"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Usability / Improvement">
                  Usability / Improvement
                </option>
                <option value="Missing Control or Risk Area">
                  Missing Control or Risk Area
                </option>
                <option value="Cost / Risk Numbers Calibration">
                  Cost / Risk Numbers Calibration
                </option>
                <option value="Bug / Issue">Bug / Issue</option>
              </select>
            </label>
          </div>

          <label className="field-group">
            <span className="field-label">Your Comments</span>
            <textarea
              className="textarea-input"
              rows={4}
              placeholder="e.g., Would love to see X control added, or Y metric explained more clearly for my CFO..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>

          <label className="checkbox-wrap modal-check">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
            />
            <span>
              Include non-sensitive summary of active profile &amp; budget cap
            </span>
          </label>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleCopy}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copied!" : "Copy Comment"}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!comment.trim()}
              onClick={handleOpenGitHubIssue}
            >
              <ExternalLink size={15} /> Submit via GitHub Issue
            </button>
          </div>
          <p className="field-hint">
            No GitHub account? Click <strong>Copy Comment</strong> and send it
            directly to the maintainer.
          </p>
        </div>
      </div>
    </div>
  );
}
