# Data model

The single source is `engine/schema.cjs`. Generated artefacts: `schemas/*.schema.json` (JSON Schema 2020-12) and `sql/schema.sql` (SQLite, PostgreSQL-portable). Every view, workflow and simulation reads this model.

| Group | Entities |
|---|---|
| Reference | countries, business_units, marketing_channels, audiences, marketing_objectives |
| Acquisition | campaigns, campaign_performance_monthly, leads, opportunities, customers, revenue |
| Outbound (V2) | outbound_funnel_monthly (14 stage counts per country × ICP × persona × offer × provider × sequence × month), sequences, sequence_step_stats |
| Costs | cost_ledger (V2, source of truth), cost_budgets (V2), marketing_costs (derived from the ledger), budget_allocations |
| Content (V2) | content_assets, content_performance_monthly, keyword_opportunities |
| Growth system | experiments, growth_decisions, playbooks (V2), growth_stack (V2), channel_assumptions (V2) |
| Operating model | marketing_assets (handover inventory), events, agent_runs (V2, synthetic) |

## Double funnel

`funnel ∈ {client, candidate}` runs through campaigns, performance, leads, budgets, content and events. In the SaaS case `client` is the **sales-led** motion (lead → MQL → SQL → customer) and `candidate` is the **self-serve** motion (trial sign-up → activated → PQL → paid subscription). The internal ids are kept for backward compatibility. Self-serve campaigns are judged on self-serve CAC (`cost_per_placement` internally: cost per paid subscription) and never mixed into sales-led CAC or revenue.

## Consistency rules (tested)

- FR outbound funnel rows end exactly on the V1 campaign `FR-OUT-MULTI-SL`: positive replies = leads, meetings = MQLs, opportunities = SQLs, customers = customers.
- Sequence statistics sum to the funnel's replies, and reply classes sum to replies.
- Content leads sum to the V1 SEO campaign's leads.
- Agent-run costs sum to the ledger's agent execution rows.
- Playbook results are not stored. They are recomputed from linked campaigns and programmes.

All rows are synthetic in fixture mode. Synthetic indices, assumed channel economics and synthetic agent runs are flagged in the data itself.
