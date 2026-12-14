# Quantivis

**Quantivis** is an open-source, 100% client-side Cyber Investment Intelligence tool that helps CISOs quantify security budget, expenditure, ROSI, and risk exposure using **FAIR** and **Monte Carlo simulation**.

All calculations run locally in your browser via a Web Worker—sensitive financial and risk data never leaves your machine, and the app deploys for **$0** on static hosting (GitHub Pages, Cloudflare Pages, etc.).

## Features
- **Plain-English CISO Workflow:** 3-point (`Low / Likely / High`) estimates with a **"Show FAIR Math"** toggle for full transparency.
- **Knowledge Library (`knowledge/presets.yaml`):** Ready-to-use scenarios (*Ransomware*, *BEC / Wire Fraud*, *Cloud Data Breach*, *Third-Party SaaS*, *Edge Vulnerabilities*).
- **Budget & Expenditure Modeling:** CapEx + OpEx TCO amortization, Return on Security Investment (**ROSI %**), Payback Period, and budget-constrained portfolio ranking.
- **Zero-Signup Sharing & Board Export:** Shareable URL state, JSON export, and a print-ready 1-page Board Brief.

## Quick Start

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

## Deploy for $0 (Static Hosting)
`npm run build` outputs a pure static bundle in `dist/`:
- **GitHub Pages:** Publish `dist/` via GitHub Actions or `gh-pages`.
- **Cloudflare Pages / Netlify:** Build command `npm run build`, output directory `dist`.

## Architecture
- [`src/quantivis_core/`](src/quantivis_core/) — Pure, deterministic FAIR + Monte Carlo + TCO/ROSI math engine (independently testable).
- [`knowledge/presets.yaml`](knowledge/presets.yaml) — Domain scenarios & control benchmarks outside code.
- [`src/worker/simWorker.ts`](src/worker/simWorker.ts) — Off-thread Monte Carlo Web Worker.
- [`docs/`](docs/) — Engineering principles, architecture, and ADRs.

## License
MIT
