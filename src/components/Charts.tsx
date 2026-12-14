import { useEffect, useRef } from "react";
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import type {
  ControlAnalysis,
  DistributionStats,
  EnterpriseControlAnalysis,
} from "../quantivis_core";
import { formatCurrency, type CurrencyCode } from "../utils/format";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend
);

interface ExceedanceChartProps {
  baseline: DistributionStats;
  mitigated: DistributionStats;
  currency: CurrencyCode;
}

export function LossExceedanceChart({
  baseline,
  mitigated,
  currency,
}: ExceedanceChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = baseline.exceedanceCurve.map((p) =>
      formatCurrency(p.threshold, currency, true)
    );

    chartRef.current = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Baseline Risk",
            data: baseline.exceedanceCurve.map((p) =>
              Number((p.probability * 100).toFixed(1))
            ),
            borderColor: "#ef4444",
            backgroundColor: "rgba(239, 68, 68, 0.10)",
            fill: true,
            tension: 0.3,
            pointRadius: 0,
            borderWidth: 2,
          },
          {
            label: "With Selected Controls",
            data: mitigated.exceedanceCurve.map((p) =>
              Number((p.probability * 100).toFixed(1))
            ),
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.14)",
            fill: true,
            tension: 0.3,
            pointRadius: 0,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            labels: { color: "#cbd5e1", boxWidth: 12, font: { size: 12 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}% chance/yr`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: "#94a3b8", maxTicksLimit: 7, font: { size: 11 } },
            grid: { color: "rgba(148, 163, 184, 0.08)" },
            title: {
              display: true,
              text: "Annual Loss Threshold",
              color: "#94a3b8",
              font: { size: 11 },
            },
          },
          y: {
            min: 0,
            max: 100,
            ticks: {
              color: "#94a3b8",
              callback: (v) => `${v}%`,
              font: { size: 11 },
            },
            grid: { color: "rgba(148, 163, 184, 0.08)" },
            title: {
              display: true,
              text: "Probability of Exceeding",
              color: "#94a3b8",
              font: { size: 11 },
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
    };
  }, [baseline, mitigated, currency]);

  return (
    <div className="chart-box">
      <canvas ref={canvasRef} />
    </div>
  );
}

interface SpendVsReductionChartProps {
  analyses: Array<ControlAnalysis | EnterpriseControlAnalysis>;
  currency: CurrencyCode;
}

export function SpendVsReductionChart({
  analyses,
  currency,
}: SpendVsReductionChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = analyses.map((a) =>
      a.control.name.length > 24
        ? `${a.control.name.slice(0, 22)}…`
        : a.control.name
    );

    chartRef.current = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Annualized Spend (TCO)",
            data: analyses.map((a) => Math.round(a.annualizedTco)),
            backgroundColor: "#64748b",
            borderRadius: 4,
          },
          {
            label: "Annual Risk Reduced",
            data: analyses.map((a) => Math.round(a.annualRiskReduction)),
            backgroundColor: "#38bdf8",
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "top",
            labels: { color: "#cbd5e1", boxWidth: 12, font: { size: 12 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) =>
                `${ctx.dataset.label}: ${formatCurrency(Number(ctx.parsed.y), currency)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: "#94a3b8", font: { size: 11 } },
            grid: { display: false },
          },
          y: {
            ticks: {
              color: "#94a3b8",
              callback: (v) => formatCurrency(Number(v), currency, true),
              font: { size: 11 },
            },
            grid: { color: "rgba(148, 163, 184, 0.08)" },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
    };
  }, [analyses, currency]);

  return (
    <div className="chart-box">
      <canvas ref={canvasRef} />
    </div>
  );
}
