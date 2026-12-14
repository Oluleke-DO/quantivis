# Engineering Decisions

- **2026-07-28:** Initialized Quantivis principles, modular monolith direction, and separation of knowledge from code (`ADR-001`–`ADR-003`).
- **2026-12-14:** Adopted a 100% client-side TypeScript + Web Worker architecture (`ADR-004`) to eliminate server/database overhead, enable $0 static hosting, and ensure sensitive CISO financial data never leaves the browser. Elevated TCO (CapEx/OpEx), ROSI, and budget-constrained portfolio optimization to first-class citizens in `quantivis_core`.
