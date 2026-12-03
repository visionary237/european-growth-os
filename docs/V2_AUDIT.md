# V1 → V2 gap audit (2026-12-03)

Audit performed before any V2 change. V1 baseline: 10 business modules, 74 tests passing, 10 validated agents, 11 n8n workflows, a 9-screen demo.

## Reused without change

| V1 component | Reused in V2 as |
|---|---|
| `engine/kpi.cjs` (KPI envelopes, null + reason) | Every V2 KPI. FinOps reads the V1 fully loaded CAC instead of recomputing it |
| `engine/scale.cjs` (decisions, allocation, capacity, transfer) | Campaign-level decisions; the paid family's verdict follows them; capacity feeds outbound and channels |
| `engine/modules.cjs` (10 modules, DAG, checkpoints) | Untouched. V2 runs on top, from `engine/v2.cjs` |
| `engine/agents.cjs` (10 agents, validator) | Mapped onto the 10 workforce roles; local missions run them |
| `vendor/rubicon` | Outbound qualification, daily plan and post-call sync |
| V1 screens (9) | Kept and placed in the RUN / BUILD / SCALE / GOVERN navigation |
| n8n workflows (11) | Unchanged in number; they keep running the 10 V1 modules |

## Small, behaviour-preserving refactors

- `scale.marketSimilarity` and `scale.localAdaptations` were extracted from `transferability` and are reused by the playbook transfer. V1 outputs are identical (V1 tests unchanged).
- Euro amounts in decision reasons now use thousands separators (text only).
- V1 `marketingCosts` is now **derived from the cost ledger**. Fully loaded KPIs therefore include every marketing cost (events, tooling, HR share). The numbers changed, the formulas did not.

## Added for P0

| Gap in V1 | V2 addition |
|---|---|
| Single-company name shared with RUBICON | Fictional *QUORVELL People Cloud* (B2B SaaS, replaces the earlier staffing case *VELTRION*). Name checked on 2026-12-03: no software company of that name found in a web search. A trademark search is still recommended before publication. |
| Costs limited to media + fees | Cost ledger: 21 categories, shared/step/tiered costs, allocation, 6 reconciliation checks (`engine/finops.cjs`) |
| Outbound only as one campaign line | 14-stage funnel with filters, sequences, reply classes, simulator (`engine/outbound.cjs`) |
| Scale engine limited to ad campaigns | 8 channel families with provenance, hurdle and unallocated reserve (`engine/channels.cjs`) |
| No reusable process library | Playbook factory: lifecycle, recomputed results, duplication with adaptations (`engine/playbooks.cjs`) |
| Agents invisible in the UI | AI workforce, org chart, mission control, local mission runner (`engine/workforce.cjs`) |
| No management view | Executive command center, report, risks, approvals, coverage matrix (`engine/executive.cjs`) |
| Flat 9-screen navigation | RUN / BUILD / SCALE / GOVERN, recruiter home, 90-second tour, mobile drawer |

## Not in P0 (left out on purpose)

Workflow builder, knowledge base, lead scoring, cross-sell/upsell, social media and thought-leadership planning. These screens are absent rather than filled with placeholders. Live connectors remain P2.
