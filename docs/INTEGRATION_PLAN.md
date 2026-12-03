# Real integration plan

Nothing below is implemented or tested. This is the ordered plan for moving from fixture to replay to live with a real company. Each step has an exit criterion.

## Phase 0: identify the company (prerequisite)

- Replace *VELTRION Workforce Europe (fictional)* with the real entity. Confirm the business units, the targets (CAC, payback, cost per placement) and the sales capacity per country. **These targets are management decisions, not data.**
- Exit: `businessUnits` and `countries` filled in and validated, with the targets signed off.

## Phase 1: handover (weeks 1–2, before the freelance support ends)

| Asset | Action | Owner |
|---|---|---|
| Ad accounts (Google, Meta, LinkedIn, job boards) | Company-owned business manager / MCC, admin rights, remove personal access | Growth Manager |
| GA4, GTM, Search Console | Company admin on every property, written tracking plan, deduplicated key events | Growth Manager |
| Landing pages, automations | Export or rebuild on company infrastructure (self-hosted n8n) | Growth Manager |
| Audiences, creatives | Export source files; document the legal basis of uploaded lists with the DPO | Growth Manager + DPO |
| Historical data | Monthly exports, 12–24 months, mapped to `schemas/` | Growth Manager |

Exit: zero critical risks in Module 1 on the real inventory (`marketing_assets.csv`).

## Phase 2: replay (weeks 2–4)

1. Export each platform to the CSV layout in `fixtures/csv/` (same columns, one file per entity). Map campaign naming through a documented table, never by guesswork.
2. `node runtime/cli.cjs run --mode replay --data exports/` until validation passes.
3. Reconcile: platform spend vs finance (`marketing_costs.csv`), CRM leads vs platform leads (Module 2 checks).
4. Replace the synthetic market indices with sourced series (labour-market and demand statistics per country), each with its source in `indices_note`.

Exit: lead reconciliation passes and spend matches finance within ±2% per month.

## Phase 3: live connectors (one at a time, each behind tests)

Order by value: CRM → Google Ads → GA4 → LinkedIn Ads → Meta → job boards → Search Console → finance.

For each connector:

1. Implement it in n8n with the official node or an HTTP Request node, with credentials in the n8n credential store (never in workflow JSON).
2. Map it to the entity schema with a Code node, then validate with `GOS.schema.validateDataset`.
3. Add a recorded-response test (replay of a real, anonymised API response).
4. Run it in parallel with replay for 2 cycles and diff the KPIs.
5. Only then flip `implemented/tested` in `runtime/providers.cjs → LIVE_CONNECTORS`.

## Phase 4: AI agents in live mode (optional)

- Enable `anthropic` or `openai_compatible` with an API key. Outputs stay gated by `validateAgentOutput`, and rejected drafts fall back to the deterministic agents.
- Track the rejection rate and keep the deterministic agents as the contract of record.

## Phase 5: decision loop

- Monthly: run, review the decisions, approve or reject each one, and log it in `growth_decisions` with rationale and evidence.
- Quarterly: compare decisions with outcomes and propose threshold changes as code changes with tests (never edited at runtime).

## Non-goals of V1

SaaS authentication, billing, multi-tenancy, automatic budget changes, automatic sending or posting.
