# European Growth OS

> **Internalise marketing without losing a single asset, then spend the next euro where it earns the most.**

European Growth OS is a marketing and acquisition operating system for a European company that takes back a marketing function previously run by a freelancer. It covers ten modules, from the handover inventory to the executive report. Its KPI engine and decision engine are deterministic and tested. Ten AI agents have validated contracts, and the engine also ships as n8n workflows and as a management demo app.

**Status: V1 portfolio prototype.** Every figure in this repository is **SIMULATED**: the company (*Northbay Group*) is fictional and the data is synthetic. No result in this repository is a commercial performance. No live connector is implemented or tested.

![Demo: Executive Overview](docs/screenshots/overview.png)

## 60-second tour

1. **Run it:** `npm test && npm run demo && npm run serve`, then open http://localhost:8080. (Opening `app/index.html` directly also works.)
2. **The decision:** open *Scale Recommendations*. Every campaign gets SCALE, OPTIMIZE, TEST, HOLD or STOP with its reasons. The verdict compares average cost with **marginal** cost, so a campaign with a good average can still be told not to scale.
3. **The simulator:** open *Budget Simulator* and move the sliders. The real engine runs again in your browser. Budget that cannot be placed efficiently shows up as **unallocated**, because adding spend past saturation is a signal, not a goal.
4. **The handover:** open *Marketing Handover* to see the assets the company cannot administer and what breaks when the freelancer's access ends.
5. **The brain:** [`engine/`](engine/) is pure JavaScript with no dependencies. The CLI, the tests, the 11 n8n workflows and the browser all run this same code.

## The ten modules

| # | Module | What it produces | Code |
|---|---|---|---|
| 1 | Marketing Handover & Asset Inventory | Risk per asset across 13 categories, rupture risks, a securing checklist and data gaps | `engine/handover.cjs` |
| 2 | Historical Growth Audit | Company, country and channel KPIs, monthly trends, data-quality checks, 3 attribution models | `engine/modules.cjs → audit` |
| 3 | European Market Intelligence | Transparent attractiveness score per market, with performance and capacity overlaid | `→ market` |
| 4 | Multichannel Acquisition | KPIs and response-curve status per campaign, channel mix, and the **outbound lane powered by RUBICON** | `→ acquisition` |
| 5 | Conversion & CRM Lifecycle | Client and candidate funnels, leak detection, pipeline and retention, and RUBICON post-call hygiene | `→ conversion` |
| 6 | Budget Allocation & Marketing Economics | Decisions, a greedy marginal allocation, 4 scenarios, pacing and overhead | `engine/scale.cjs` |
| 7 | Experimentation Engine | z-test read-outs with power checks and an ICE-ranked hypothesis backlog | `engine/experiments.cjs` |
| 8 | International Scale Engine | Transfer scores between countries, blockers and local adaptations | `engine/scale.cjs → transferability` |
| 9 | Communication & Event Management | Event return (with null reasons) and a calendar with preparation checklists | `→ commsEvents` |
| 10 | Executive Reporting | Headlines that each cite their evidence, and a 30/60/90-day roadmap | `→ reporting` |

**Double funnel (staffing):** every KPI exists for **client acquisition** (companies) and **candidate acquisition** (applicants → placements). The engine never computes a ROAS for candidate campaigns. They are judged on cost per placement.

## What makes it trustworthy

- **Null, never invented.** Every KPI is either a number with its formula and inputs, or `null` with a reason code and an explanation. Examples: `division_by_zero`, `insufficient_churn_observations`, `no_spend_variation`, `not_applicable_candidate_funnel`. Partial data is marked `partial`, with its coverage.
- **Average vs marginal.** A response curve fitted on each campaign's own history gives the marginal CAC. The engine separates saturation (OPTIMIZE) from scalable cells (SCALE), and sales capacity can block scaling (HOLD).
- **Never touches a real budget.** Every decision and allocation carries `autoApply: false` and `status: proposal_requires_approval`. Every workflow ends on a *STOP: approval required* node.
- **Agents cannot hallucinate numbers.** Every agent claim cites evidence paths that must resolve in the module output. Any number in the text must appear in that evidence, otherwise the output is rejected (tested with a lying mock LLM).
- **Fixture mode is truly offline.** A test runs the whole pipeline with `fetch` and sockets disabled and no credentials.

## Quick start

```bash
node --version        # ≥ 20, no npm install needed (zero dependencies)
npm test              # 74 tests: KPIs, stats, scale rules, modules, agents, runtime, n8n workflows
npm run demo          # fixture run → outputs/fixture/report.json + executive-summary.md + app data
npm run serve         # http://localhost:8080 (or open app/index.html directly)
npm run replay        # replay mode on CSV exports (here: the fixture CSVs)
npm run status        # modes, AI providers and live connectors with their honest status
npm run build         # regenerate fixtures, schemas, agents, bundle, workflows and demo data
```

## Execution modes

| Mode | Data | AI agents | Network | Status |
|---|---|---|---|---|
| `fixture` | `fixtures/fixture.json` (seeded, reproducible) | deterministic | none | **operational, tested** |
| `replay` | one CSV per entity (`schemas/`), validated before use | deterministic | none | **operational, tested** on fixture CSVs; never run on real exports |
| `live` | Google Ads, Meta, LinkedIn, GA4, Search Console, CRM, job boards, finance | LLM drafts, validated | yes | **not implemented**: refuses to run (`LIVE_MODE_NOT_AVAILABLE`) |

The AI provider adapters (Anthropic Messages API, any OpenAI-compatible endpoint) are written and unit-tested against a mock `fetch` only. They are marked **untested**.

## Repository map

```
engine/        pure decision engine (no I/O): schema, kpi, curves, stats, scale, handover, experiments, modules, agents, rubicon-bridge
runtime/       Node runtime: modes, providers, cache, retry, rate limiter, checkpoints, CSV loaders, agent runner, CLI
agents/        10 × { SKILL.md, contract.json }
schemas/       16 JSON Schemas (generated)          sql/schema.sql (generated)
fixtures/      fixture.json + csv/ (generated, seeded)
workflows/     00-orchestrator + 10 module workflows (generated, importable in n8n)
app/           demo UI (vanilla HTML/CSS/JS, runs the engine bundle in the browser)
vendor/rubicon RUBICON engine, pinned and unmodified (MIT)
docs/          architecture, KPI definitions, n8n, launch guide, integration plan, case study, audit
tests/         node:test suites
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md) · [KPI definitions](docs/KPI_DEFINITIONS.md) · [Scale engine rules](docs/SCALE_ENGINE.md)
- [n8n workflows](docs/N8N.md) · [Local launch guide](docs/LOCAL_SETUP.md) · [Real integration plan](docs/INTEGRATION_PLAN.md)
- [Portfolio case study](docs/CASE_STUDY.md) · [Repository audit (day 0)](docs/AUDIT.md)

## Relationship with RUBICON

[RUBICON](https://github.com/visionary237/rubicon-gtm-engine) is the GTM engineering engine for outbound: ICP qualification, rep allocation, the 8 a.m. roadmap and post-call sync. Growth OS **does not rebuild it**. It vendors the engine at commit `fb96b0d`, unmodified, calls `RUBICON.runDaily` and `RUBICON.postCallSync`, and maps the results into its acquisition and lifecycle modules.

## License

MIT. `vendor/rubicon/` is MIT (see its LICENSE).
