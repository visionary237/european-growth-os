# Case study: European Growth OS

*Portfolio project for a Growth & Acquisition Manager role. All figures below come from a **simulated** run on a **fictional** company. They show what the system computes, not results it achieved.*

## Context

A European staffing and B2B services group (fictional *Northbay Group*: FR, BE, NL, DE, ES active; IT and PL as candidates) ran its marketing through a freelancer. The contract ends on 30 November, with two weeks of paid support. The company wants to internalise the function: recover every asset, understand what the last 12 months really produced, and decide where the next euro goes, across two funnels (client companies and candidates).

## Problem

1. **Ownership risk.** Ad accounts, tag containers, landing pages and automations sat in the freelancer's accounts. If access is lost, campaigns and tracking stop silently.
2. **Average metrics hide saturation.** A channel with a good average CAC can have a terrible *marginal* CAC. Scaling it burns money.
3. **Sales capacity is the real ceiling.** In a staffing business, leads that no sales rep can work are pure cost.
4. **AI summaries invent numbers.** A management report built by an LLM must not contain a single figure that the data does not support.

## Approach

- **Handover first** (Module 1): 23 assets across 13 categories, scored by rule. The run found **8 critical risks**, 8 rupture scenarios ("landing pages go offline: paid clicks land on dead pages") and a securing checklist ordered to finish before support ends (12 days left).
- **Audit with explicit nulls** (Module 2): 30+ KPIs, each a number with its formula or a `null` with its reason. LTV, for example, stays `null` per campaign until at least 5 churn events exist, instead of assuming a churn rate.
- **Average vs marginal** (Module 6): a power-law response curve per campaign. On the simulated portfolio, the average client CAC is about €2.6k while the marginal CAC is about €7.1k (2.7×). The LinkedIn FR campaign, ramped up during the year, shows a marginal cost about 2.1× its average.
- **Rule-based decisions**: 22 campaigns → 2 SCALE, 11 OPTIMIZE, 3 TEST, 3 HOLD (France is at 97% of sales capacity), 3 STOP. Each decision lists its reasons and evidence, with `autoApply:false`.
- **Allocation under constraints**: greedy marginal allocation with an exploration reserve, ±30% bounds and country SQL capacity. Result: about €6k of the €57.6k monthly client budget **cannot be placed efficiently**. The system reports this as unallocated budget instead of pushing it into saturated lines.
- **International transfer** (Module 8): scored transfers with blockers (no sales capacity in IT and PL) and the adaptations each pilot needs (native copy, currency, bid recalibration, a regulatory review to confirm with counsel).
- **Validated AI agents**: 10 agents, each with a skill file, a JSON contract and a validator. A test feeds a "lying" LLM draft ("CAC fell to €950 thanks to our 4 new enterprise clients"). The validator rejects it and the deterministic output is used instead.

## Engineering choices

- One pure engine (no dependency, no I/O), bundled once and run identically by the CLI, the tests, 11 n8n workflows and the browser demo (parity is tested).
- Three execution modes: fixture (offline, deterministic), replay (CSV exports validated against 16 schemas) and live (refuses to run until a connector is implemented *and* tested).
- Reuse over rebuild: outbound qualification, rep allocation and CRM post-call hygiene come from [RUBICON](https://github.com/visionary237/rubicon-gtm-engine), vendored unmodified.
- 74 automated tests, including hand-computed KPI cases, statistical references (z-test, sample size), every decision rule, network-disabled fixture runs and n8n workflow execution in a Code-node harness.

## What I would do in the first 90 days on the real data

| Days | Focus |
|---|---|
| 1–30 | Secure every critical asset; freeze the tracking plan; write the lifecycle definitions with sales; run in replay mode on real exports; propose the STOP list |
| 31–60 | Reallocate within constraints; run the three highest-ICE tests; build the business case for sales capacity where it binds |
| 61–90 | Pilot the best transferable campaign in a new market with its local adaptations; hold a quarterly decision review (decision vs outcome) |

## Limits (stated, not hidden)

- Simulated data and synthetic market indices; targets are demo assumptions.
- Response curves are fitted on 12 monthly points per campaign: useful for ranking, not for precise forecasts.
- No live connector, and the n8n workflows were verified in a harness, not yet on a live instance.
