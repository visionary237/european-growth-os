# Repository audit (sprint day 0)

Audit performed on 2026-12-02 before any code was written.

## visionary237/european-growth-os

| Item | Finding |
|---|---|
| State | Empty repository (no commit, no branch content). |
| Consequence | Nothing to migrate. The V1 is built from scratch, following RUBICON's conventions so both projects read as one engineering practice. |

## visionary237/rubicon-gtm-engine (commit `fb96b0d`, MIT)

| Component | What it does | Reuse decision |
|---|---|---|
| `engine/rubicon.cjs` | Pure-JS decision engine for outbound: account/contact qualification (ICP gate), enrichment cost gate, offer matching, Next Best Action, rep allocation, 8 a.m. roadmap, post-call sync | **Reused as-is** (vendored, pinned, unmodified) in `vendor/rubicon/`. Growth OS calls `RUBICON.runDaily` for the *outbound* lane of Module 4 (Multichannel Acquisition) and Module 5 (Conversion & CRM Lifecycle). Growth OS does **not** reimplement account scoring, contact qualification, rep allocation or post-call sync. |
| `engine/build-workflows.cjs` pattern | Generates n8n workflows by embedding the engine in Code nodes; JSON is never edited by hand | **Pattern reused**: `scripts/build-workflows.cjs` does the same for the 10 Growth OS modules and the orchestrator. |
| `engine/adapters.cjs` (mock / dry-run / live) | Connector contract with no live adapter in the public edition | **Pattern extended** to the three modes requested here: fixture / replay / live (`runtime/providers.cjs`). |
| `sql/schema.sql`, `analytics/` | Outbound CRM model (accounts, contacts, offers, reps, activities) + funnel KPIs | Not duplicated. Growth OS models the *marketing* layer (channels, campaigns, spend, budgets, experiments) and references RUBICON entities by ID when outbound is involved. |
| `.claude/skills/*` (11 skills) | Outbound skills (market-sourcing, icp-builder, outbound-batch, post-call-sync…) | Not duplicated. Growth OS agents reference them where relevant (e.g. the Acquisition agent delegates outbound questions to RUBICON's `outbound-batch` / `daily-roadmap`). |
| `scripts/source-registry.cjs` + NAF sectors | French company sourcing by sector × zone | Out of scope for this sprint (France-only, live registry). Listed in the integration plan for Module 3. |
| Non-negotiable rules (CLAUDE.md) | No spend, no send, no write without explicit approval; no invented data; proposals versioned, never auto-applied | **Adopted** as Growth OS rules (see `docs/ARCHITECTURE.md` § Guardrails). |

## Shared fictional company

V1 reused RUBICON's fictional *Northbay* name. V2 used a fictional staffing group (*VELTRION Workforce Europe*). Since V2.1, the case-study company is the fictional B2B SaaS *QUORVELL People Cloud* (HR & payroll software for SMEs), with three business units: HR Core suite, Payroll module and Multi-entity plan, and two motions: sales-led and self-serve. RUBICON still runs on its own reference demo workspace (Northbay), which is labelled as such in the UI.

## Constraints carried into the sprint

- No paid service added. No npm/pip dependency (Node ≥ 20 stdlib only, like RUBICON).
- Fixture mode must run offline, without credentials and without external AI calls.
- Live connectors are declared, typed and **marked untested**; none is presented as operational.
