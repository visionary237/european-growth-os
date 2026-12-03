# KPI definitions

Every KPI is returned as an envelope:

```json
{ "id": "cac", "label": "CAC (media)", "unit": "EUR", "formula": "spend / customers",
  "value": 2621.61, "status": "ok|partial|null", "inputs": { "numerator": 587240, "denominator": 224 },
  "reason": { "code": "division_by_zero", "explanation": "…" }, "warning": "…", "coverage": 0.97 }
```

`value` is a finite number or `null`. When it is `null`, `reason` says why. Tests cover every formula below, with hand-computed answers (`tests/kpi.test.cjs`).

| KPI | Formula | Null when | Notes |
|---|---|---|---|
| CPM | spend / impressions × 1000 | no impressions; owned/earned channel (`not_applicable`) | rows without impressions are excluded → `partial` + coverage |
| CTR | clicks / impressions | idem | |
| CPC | spend / clicks | idem | |
| CPL | spend / leads | 0 leads | self-serve funnel: cost per trial sign-up |
| CPQL | spend / MQLs | 0 MQL | self-serve: cost per activated trial |
| Lead→MQL, MQL→SQL, SQL→customer | stage ratios | denominator 0 | lead-month cohorts; recent cohorts flagged as maturing |
| CAC (media) | campaign spend / new customers | 0 customers | used for campaign decisions (variable cost) |
| CAC (fully loaded) | (spend + overhead allocated by monthly spend share) / new customers | 0 customers | overhead = freelance fees + martech |
| Self-serve CAC (`cost_per_placement`) | spend / paid subscriptions | 0 paid subscriptions | self-serve funnel |
| ROAS (observed) | attributed revenue (last touch) / spend | no revenue rows for existing customers | revenue observed inside the data window |
| Marketing ROI | (attributed GM − loaded cost) / loaded cost | loaded cost 0 | observed |
| Contribution margin | attributed GM − loaded cost | — | observed |
| Avg monthly GM | Σ GM / customer-months | no revenue history | |
| LTV (GM) | avg monthly GM / monthly churn | < 5 churn events (`insufficient_churn_observations`) | undiscounted, constant churn; no churn rate is ever assumed |
| LTV/CAC | LTV / fully loaded CAC | LTV or CAC null | |
| Payback | fully loaded CAC / avg monthly GM | either input null | months |
| Pipeline generated | Σ opportunity amounts | no amounts | amount = expected 12-month GM |
| Revenue attribution | last-touch, first-touch, linear over recorded touches | — | totals conserved across models (tested) |
| Budget consumption | actual spend / planned budget | no plan | |
| Forecast vs actual | actual / forecast (leads, customers) | no forecast | |
| Marginal CAC | (1 / (a·b·x^(b−1))) / lead→customer rate | < 4 points, no spend variation, elasticity ≤ 0, no customer | power-law fit on monthly spend vs leads; x = average spend over the last 3 months |

Not computed for self-serve campaigns in this release (null with `not_applicable_candidate_funnel`): CAC, ROAS, ROI, contribution margin, LTV, LTV/CAC, payback, pipeline. Subscription revenue is not attributed per self-serve account yet; the funnel is judged on self-serve CAC.
