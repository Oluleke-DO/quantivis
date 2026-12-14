# Architecture

## Guiding Principle
A simple, transparent, client-side modular monolith.

```text
Knowledge Library (YAML presets: scenarios & control benchmarks)
    ↓
Quantivis Core (Deterministic Monte Carlo FAIR + TCO + ROSI + Portfolio Optimizer)
    ↓
Interactive CISO Budget UI & Board Summary (Web Worker + Charts + JSON/Print Export)
```

## Technology
- TypeScript + Vite + React
- Web Worker for non-blocking Monte Carlo simulation
- Chart.js for loss exceedance & budget allocation visualizations
- YAML (`knowledge/`) for domain presets outside executable code
- Static deployment ($0 hosting on GitHub Pages, Cloudflare Pages, or any static host)
- Zero backend / zero telemetry: sensitive CISO financial & risk data never leaves the browser
