# Scale engine rules (`engine/scale.cjs`, `DEFAULTS`)

## Decision per active campaign

Inputs: media cost per result (CAC or self-serve CAC), marginal cost at current spend, the business-unit target, sample (results, months), response-curve elasticity, and country sales capacity (client funnel).

| Order | Condition | Decision |
|---|---|---|
| 1 | no target for the business unit / funnel | HOLD |
| 2 | < 4 months or < min sample (5 customers / 20 paid subscriptions) | TEST, or **STOP** if ≥ 4 months, spend ≥ 3× target and cost > 2× target (or no result) |
| 3 | cost > 1.5× target | STOP, unless marginal ≤ target (OPTIMIZE) or the market is in launch/test phase for < 9 months (OPTIMIZE, *launch-phase protection*) |
| 4 | target < cost ≤ 1.5× target | OPTIMIZE |
| 5 | cost ≤ target, elasticity ≤ 0 | OPTIMIZE (saturated, no response to spend) |
| 6 | cost ≤ target, no curve (flat budget, few points) | TEST (controlled +20% spend step-test) |
| 7 | cost ≤ target, saturated (elasticity < 0.45 or marginal > 2× average) or marginal > 1.25× target | OPTIMIZE |
| 8 | cost ≤ target, client funnel, country capacity > 90% used or zero | HOLD |
| 9 | otherwise | SCALE |

Confidence is high if results ≥ 2× the minimum, ≥ 6 months and curve R² ≥ 0.5; medium if the minimums are met; low otherwise.

## Allocation (per funnel pool)

- Bounds: STOP → 0; TEST → max(current, channel minimum test budget), taken from the **exploration reserve** (10% by default); HOLD → current (up to +30% when the only blocker is capacity, so freed capacity can be reused); OPTIMIZE → −30% to current; SCALE → current to +30%.
- Greedy €250 steps to the line with the highest marginal value: Δleads × lead→customer rate × value per result. Value = 12-month GM per new client, or 1 per paid self-serve subscription.
- A client step is refused if it would push the country's projected SQLs above sales capacity.
- Budget that cannot be placed is reported as `unallocated`, with the binding constraint.
- Every output has `autoApply:false`. The engine never changes a real budget.

## Scenarios

Conservative (−15%), base, growth (+25%), and growth + capacity (+25%, +1 rep FR, +0.5 BE, +50% increments). The simulator in the demo exposes the same parameters.

## Transferability

Score = 100 × (0.30 market similarity + 0.20 channel evidence + 0.20 source confidence + 0.15 language proximity + 0.15 regulatory proximity). The levels are pilot (≥ 70), prepare (≥ 55) and not_now. A target is **blocked** if it has no sales capacity. Targets where the same channel × business unit already runs are skipped: they are judged on their own data. Each transfer lists its local adaptations (language, currency, bid recalibration, regulatory review, audience rebuild). Country notes are written as items to verify with counsel, not as legal advice.

## V2 · Multichannel scale engine (`engine/channels.cjs`)

Eight families are compared: paid acquisition, outbound emailing, outbound calling, organic search, content, CRM reactivation, partnerships and events. Each profile records, with provenance (`observed` or `assumed`):

- fixed and variable cost, and current results per month;
- average and **marginal** cost per client (response curve for paid; elasticity otherwise, flagged as assumed);
- addressable market and saturation, conversion lag and data quality;
- constraints with utilisation: sales capacity, mailbox sending capacity and step cost, provider quota, deliverability, human capacity;
- uncertainty (low / medium / high).

**Decision:** compute the marginal 12-month gross margin per marginal euro, apply an uncertainty haircut (0 / 20 / 40%), then compare it with a €1.5 hurdle. A family is put in TEST if its economics are assumed, HOLD if a constraint is above 90%, STOP if below break-even, SCALE if above the hurdle and not saturated, and OPTIMIZE otherwise. Paid acquisition follows the campaign engine: if less than half of paid spend sits in SCALE lines, the family is OPTIMIZE.

**Allocation:** greedy €250 increments go to the family with the highest marginal return within its bounds. **Money that clears no hurdle stays unallocated**, and the reason is stated. *Cost of scaling* = Δ spend ÷ Δ projected clients from the current budget to +25%.

**Outbound scale simulator** (`outbound.simulate`): FR conversion rates and unit costs are observed; quotas, mailboxes, drafting capacity and extra sales reps are parameters. It reports the binding constraint (marketing-side and sales-side).

**Playbook transferability (V2):** market similarity 0.20, language 0.10, regulation 0.10, commercial maturity 0.15, data availability 0.15, operational capacity 0.15, playbook evidence 0.15. A target is blocked without sales capacity or when the playbook is not yet proven.
