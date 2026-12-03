# Marketing FinOps model (`engine/finops.cjs`)

## One ledger

`cost_ledger` is the single source of costs. Each row stores: id, date, vendor, category, quantity, unit, unit cost, currency, total, country, campaign, channel, agent, workflow, tool, cost center, nature (fixed / variable / step), status (actual / estimated / simulated), allocation split and allocation method. Tiered and step-priced rows also carry their `pricing`.

**Categories (21):** paid media, data sourcing, contact enrichment, email verification, email sending, domains & mailboxes, CRM subscriptions, SaaS licenses, AI tokens, AI agent executions, API consumption, compute, n8n orchestration, data storage, backups, human resources, freelancers, content production, translation, events, partnerships.

## Allocation without double counting

- A shared cost (the CRM suite, the n8n server) appears **once**, with `allocation = { marketing: 0.4, sales: 0.6 }` and its method stated.
- `allocate()` splits each row. The shares must sum to 100%, and the check fails otherwise.
- The KPI engine's `marketingCosts` are **derived** from the ledger (marketing share only). The V1 fully loaded CAC and the FinOps marketing CAC are therefore the same calculation (tested).

Six checks run on every build and are shown in the UI:

1. Allocation splits sum to 100%.
2. Ledger total = marketing share + sales share.
3. KPI-engine costs = marketing share.
4. Campaign spend = campaign-linked ledger rows.
5. Agent execution costs = the sum of agent runs.
6. Ledger ids are unique.

## Metrics

| Metric | Formula | Scope |
|---|---|---|
| Cost per sourced account / qualified account / verified contact / positive reply / meeting / opportunity | outbound marketing cost ÷ stage volume | outbound, fully loaded (sourcing, enrichment, verification, AI drafting, sending, mailboxes) |
| Media CAC | campaign cost ÷ new clients | client funnel |
| Marketing CAC (fully loaded) | marketing-allocated cost for the client funnel ÷ new clients | same function as the V1 KPI engine |
| Full CAC incl. sales | (fully loaded marketing cost + sales-allocated cost) ÷ new clients | marketing vs complete CAC kept distinct |
| Marginal CAC | response curve (see KPI definitions) | client funnel |
| Cost per agent mission / per validated output | agent execution cost ÷ billed missions / validated outputs | AI workforce |
| Marketing contribution, ROI | observed client gross margin − all marketing-allocated costs | company |
| Budget variance | actual − planned per category | categories without a plan are listed, not invented |
| Cost of scaling | Δ allocated spend ÷ Δ projected clients from base to +25% budget | multichannel engine |

Pricing helpers: `tieredCost(qty, tiers)` for volume tiers (e.g. sending) and `stepCost(volume, unitCapacity, unitPrice)` for capacity steps (e.g. mailboxes).

Missing inputs return `null` with an explanation. For example, the cost per meeting of a pilot that has not been sent: *"Pilot prepared but not sent (awaiting approval)"*.
