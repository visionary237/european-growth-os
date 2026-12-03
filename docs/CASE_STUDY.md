# Case study: European Growth OS

*Portfolio project by **Resnick Njeke** — a vision of the Head of Marketing Europe role, turned into software. All figures come from a **simulated** run on an **entirely fictional** company (QUORVELL People Cloud). It is not the hiring company and not any real company. The figures show what the system computes, not results it achieved.*

## Context

QUORVELL is a European B2B SaaS company selling HR and payroll software to SMEs (50–500 employees), active in FR, BE, NL, DE and ES, with IT and PL as candidate markets. Its marketing was run by a freelancer until 30 November, with two weeks of paid support. The company wants to:

- internalise the function and recover every asset;
- harmonise fragmented data;
- grow two motions that must never be mixed: sales-led (demo → opportunity → annual contract) and self-serve (free trial → activation → PQL → paid subscription);
- decide where the next euro goes, country by country.

## Problem

1. **Ownership risk.** 8 critical assets (ad accounts, tag container, landing pages, automations) sit in the freelancer's accounts.
2. **Average metrics hide saturation.** Media CAC is €2,770, but the **marginal** CAC is €6,961. Adding budget to the current mix buys expensive customers.
3. **The real ceiling is sales capacity.** France runs at 96% of its SQL capacity, so more French leads would not be worked.
4. **Hidden costs.** Media is only part of the cost. The fully loaded marketing CAC is €3,253, and including sales it is €5,066.
5. **AI without control is a liability.** Agents must never invent a number or act without approval.

## What the system does

**RUN**
- Handover center: risks, rupture scenarios and a securing plan.
- Outbound operations: 14 stages, with costs, capacity and blockers at each stage.
- Email sequences: simulation and drafts only.
- Paid, inbound and CRM views, with the sales-led and self-serve funnels kept apart.
- Brand and events.
- FinOps: one ledger, 21 categories, shared costs counted once, 6 reconciliation checks.

**BUILD**
- Market intelligence, ICP & personas, experimentation lab.
- Playbook factory: lifecycle from idea to retire; results recomputed from data; duplication to a new market with the required adaptations.
- AI workforce: 10 roles mapped to existing agents and RUBICON skills, with mission control and an approval center.
- Growth stack registry: redundancies, critical dependencies, tools with unproven value.

**SCALE**
- Country performance.
- Multichannel engine: 8 channel families, marginal return vs a hurdle, unallocated reserve.
- Outbound scale simulator, campaign-level budget allocation, marginal economics and capacity, transferability and localization, expansion roadmap.

**GOVERN**
- Executive command center: objectives vs results, full costs, contribution, risks, opportunities, decisions; every tile drills down.
- Executive report generated from the engine, 30/60/90-day roadmap, role coverage matrix.

## Key findings of the simulated run

- **Reallocate before adding.** Campaign decisions: 3 SCALE, 12 OPTIMIZE, 3 TEST, 0 HOLD, 4 STOP. About €14.6k of the €58.6k monthly sales-led budget cannot be placed efficiently under current constraints.
- **Outbound is cheap but bounded by sales.** In FR it costs €336 per opportunity and €166 per qualified meeting. The binding constraint is French sales capacity, not mailboxes or data.
- **More budget is not the answer yet.** At +25% budget the multichannel engine keeps €13.6k unallocated: no channel clears the €1.5 GM-per-€ hurdle within its constraints.
- **Playbooks travel with conditions.** The multi-site outbound playbook scores 88 for Germany, but its draft lists the adaptations first: native copy, a works-council and data-protection (DSGVO) pack, bid recalibration, data coverage.

## Engineering choices

- One pure engine (no dependency), run identically by the CLI, the tests, 11 n8n workflows and the browser.
- V2 extends V1 without modifying its 10 modules. All 74 V1 tests pass unchanged, plus 26 V2 tests on costs, the outbound funnel, scaling decisions, playbooks and the workforce.
- Honest labels: synthetic data, assumed economics and synthetic agent history are flagged where they appear. Nothing is sent, written or spent.
- RUBICON is reused, not rebuilt.

## First 90 days in the role

| Days | Focus |
|---|---|
| 1–30 | Secure the critical assets; freeze the tracking plan; write lifecycle definitions with sales; run in replay mode on real exports; propose the STOP list |
| 31–60 | Reallocate within constraints; run the three highest-ICE tests; build the business case for sales capacity where it binds; approve or reject the outbound pilots |
| 61–90 | Pilot the best transferable playbook with its local adaptations; quarterly review of decisions against outcomes |

## Limits (stated, not hidden)

- The data, market indices and targets are synthetic or illustrative.
- Response curves are fitted on 12 monthly points. They are useful for ranking, not for precise forecasts.
- No live connector or LLM is connected. The n8n workflows were verified in a harness, not yet on a live instance.
