# ADR-004

Decision: Run Quantivis 100% client-side in the browser (TypeScript + Web Worker) with static hosting and no backend database for v1.

Reason:
1. CISO trust and privacy: breach impact estimates, vulnerabilities, and security budgets never leave the user's browser.
2. Zero-friction adoption: anyone can test scenarios and share/export JSON or printable Board summaries without creating an account.
3. Free, zero-ops hosting: static assets deploy for $0 on GitHub Pages or Cloudflare Pages.
4. Reversible: `quantivis_core` remains pure TypeScript with no DOM dependencies, so it can later run in Node/API workers if a backend is ever needed.
