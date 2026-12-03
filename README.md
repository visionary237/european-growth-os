# European Growth OS

**by Resnick Njeke** · A vision of the *Head of Marketing Europe* (Responsable Marketing Europe) role, turned into working software.

> European Growth OS shows how I would take back an outsourced marketing function, run brand and growth across five European markets, coordinate local teams, vendors and AI agents, and report the full cost of every decision to general management.

**[▶ Live demo (GitHub Pages)](https://visionary237.github.io/european-growth-os/)** · [Case study](docs/CASE_STUDY.md) · [Architecture](docs/ARCHITECTURE.md)

> **Every figure is SIMULATED.** *QUORVELL People Cloud* is an entirely fictional B2B SaaS company (HR & payroll software for SMEs), with a sales-led motion (demo → opportunity → annual contract) and a self-serve motion (free trial → activation → PQL → paid subscription). It is not the hiring company and not any real company. No live connector, external AI model or real prospecting is used.

![Executive summary](docs/screenshots/v2-strategy.png)

> **Interface language: French.** The demo UI is fully translated to French through a runtime dictionary (`app/i18n-fr.js`); the engine, tests and documentation remain in English, so every figure is identical in both.

## Three entry paths

The demo opens on three paths, with the technical navigation hidden until you choose the third one:

1. **Découvrir ma vision — 90 s.** Nine short chapters: the role as I see it, taking back the function, brand strategy, awareness and European communication, events, local-team coordination and harmonised practices, where the next euro goes (marginal CAC, sales saturation, budget trade-offs), the full cost of growth, supervising vendors and AI agents, and the 30/60/90-day plan with the value for the organisation. Each chapter states whether the capability is operational in the demo, partial, or not modelled yet.
2. **Explorer la stratégie — Direction générale.** An executive summary: five strategic indicators, three major decisions, the next actions, model projections clearly labelled as projections, and one-minute explanations of the key concepts. Every tile opens its detailed screen.
3. **Manipuler le logiciel — Démonstration complète.** The full software (32 screens, RUN / BUILD / SCALE / GOVERN) with the original 90-second tour.

Campaign codes are shown as business labels in the interface (e.g. `FR-GS-CORE-SL` → *Search · RH Core · FR*); the codes remain in the data, exports and evidence paths.

## The software tour (path 3)

Open the demo and press **▶ 90-second tour**. It walks through:

1. **Executive Command Center:** objectives vs results by country, the fully loaded cost of marketing, contribution, risks and the decisions to approve. Every tile drills down to its operational data.
2. **Handover Center:** 8 critical assets still owned by the freelancer, what breaks when the contract ends, and the plan to secure them.
3. **Outbound Operations:** a 14-stage revenue funnel built on RUBICON. Filters re-run the engine live in the browser. Nothing is ever sent.
4. **AI Workforce:** ten agent roles with original avatars, mapped to existing capabilities. You can run a mission, and the real engine executes in your browser with zero external calls.
5. **Multichannel Scale:** eight channel families compared on marginal return, saturation and capacity. Budget that clears no profitability hurdle stays unallocated.
6. **Marketing FinOps:** one cost ledger with shared costs counted once. CAC runs from media cost to fully loaded including sales, and every reconciliation check passes.

The **Role coverage matrix** then maps each responsibility of the role to the screens and engine functions that support it.

## Four workspaces

| Space | Purpose | Main screens |
|---|---|---|
| **RUN** · Marketing operations | Run what exists | Overview · Handover center · Outbound operations · Email sequences · Paid acquisition · Inbound, content & SEO · CRM & lifecycle · Brand, comms & events · Marketing FinOps · Tasks, calendar & infra |
| **BUILD** · Growth engineering | Build the next engines | Growth backlog · Market intelligence · ICP & personas · Experimentation lab · Playbook factory · AI workforce · Mission control · Approval center · Growth stack registry |
| **SCALE** · European expansion | Industrialise & replicate | Country performance · Multichannel scale · Outbound scale simulator · Budget allocation · Marginal economics & capacity · Transferability & localization · Expansion roadmap |
| **GOVERN** · Executive command | Decide | Executive command center · Executive report · Risks & dependencies · 30/60/90-day roadmap · Role coverage matrix |

## Simulated headline results

These come from one engine run on synthetic data (`npm run demo`):

- Sales-led: 214 new B2B customers over 12 months, €3.67M ARR run-rate, 1.2% monthly logo churn.
  - Media CAC €2,770, fully loaded marketing CAC €3,253, full CAC including sales €5,066.
  - **Marginal CAC €6,961:** the next euro costs 2.5× the average one, so the plan reallocates before it adds budget.
- Self-serve: 1,953 paid subscriptions at a self-serve CAC of €128 (target €150).
- €991k fully loaded marketing investment, €347k marketing contribution (35% observed ROI, conservative: self-serve subscription revenue is not attributed in this release).
- Outbound (FR): €166 per qualified meeting, €336 per opportunity. The BE/NL/DE pilots are prepared and waiting for approval, and nothing has been sent.
- Decisions: 3 SCALE, 12 OPTIMIZE, 3 TEST, 0 HOLD, 4 STOP. Every one is a proposal that requires approval.

## What makes it credible

- **One data model, one engine.** Every view, workflow and simulation reads the same dataset and calls the same tested functions. KPIs are never re-coded inside UI components.
- **Null, never invented.** An undefined KPI returns `null` with a reason code and an explanation.
- **No double counting.** Each cost sits once in the ledger. Shared costs carry an explicit allocation split, and the KPI-engine costs are derived from the ledger. Six reconciliation checks run on every build.
- **Agents cannot invent numbers.** Each claim cites evidence paths, and any number missing from that evidence invalidates the output. This is tested with a lying mock LLM.
- **Nothing is applied automatically.** No budget change, no send, no CRM write. There is an Approval Center, and every n8n workflow ends on an approval stop.
- **Honest labels.** Synthetic execution history, assumed channel economics and market indices are flagged where they appear.

## Run it

```bash
node --version        # ≥ 20 — zero dependencies, no npm install
npm test              # 100 tests (74 V1 + 26 V2)
npm run demo          # engine run → outputs/fixture/{report.json, executive-summary.md, executive-report.md}
npm run serve         # http://localhost:8080  (or open dist/demo.html: one self-contained file)
npm run build         # regenerate fixtures, schemas, agents, bundle, workflows, demo, site/
```

## Repository map

```
engine/        pure engine (no I/O). V1: schema, kpi, curves, stats, scale, handover, experiments, modules (10), agents, rubicon-bridge
               V2: finops, outbound, channels, playbooks, workforce, executive, v2
runtime/       fixture · replay · live modes, cache, retries, rate limiting, checkpoints, CLI
agents/        10 × { SKILL.md, contract.json }        docs/AGENTS.md maps them to the 10 workforce roles
schemas/       29 JSON Schemas (generated) · sql/schema.sql
fixtures/      seeded synthetic dataset (JSON + 29 CSV)
workflows/     n8n: orchestrator + 10 module workflows (generated)
app/           demo UI (vanilla JS) · dist/demo.html (standalone) · site/ (GitHub Pages)
vendor/rubicon RUBICON engine, pinned & unmodified (MIT)
tests/         node:test suites
```

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md) · [KPI definitions](docs/KPI_DEFINITIONS.md) · [FinOps model](docs/FINOPS.md) · [Scaling methodology](docs/SCALE_ENGINE.md) · [Agents & workforce](docs/AGENTS.md) · [n8n workflows](docs/N8N.md) · [Local setup](docs/LOCAL_SETUP.md) · [Publishing](docs/PUBLISHING.md) · [Integration plan](docs/INTEGRATION_PLAN.md) · [Case study](docs/CASE_STUDY.md) · [V1 → V2 audit](docs/V2_AUDIT.md)

## Status

| Area | Status |
|---|---|
| Fixture mode (offline, deterministic) | operational, tested |
| Replay mode (CSV exports validated against the schemas) | operational on fixture CSVs; never run on real exports |
| Live connectors (Ads, CRM, emailing, analytics) | **not implemented**: live mode refuses to run |
| AI providers (Anthropic, OpenAI-compatible) | adapters written and tested against a mock only (**untested**) |
| n8n workflows | executed in a Code-node harness; not yet imported on a live n8n instance |

## Relationship with RUBICON

[RUBICON](https://github.com/visionary237/rubicon-gtm-engine) (MIT) is the outbound GTM engine. It is vendored unmodified at commit `fb96b0d` and called for qualification, daily planning and post-call sync. Its run uses RUBICON's own reference demo workspace, which is kept separate from the VELTRION case-study data.

## License

MIT (see LICENSE). `vendor/rubicon/` is MIT with its own LICENSE file. There are no other third-party components.
