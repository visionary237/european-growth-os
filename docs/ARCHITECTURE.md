# Architecture

## One engine, four surfaces

```mermaid
flowchart LR
  subgraph Engine["engine/ (pure JS, no I/O)"]
    S[schema.cjs<br/>data model + validator] --> K[kpi.cjs<br/>KPI envelopes]
    C[curves.cjs + stats.cjs<br/>response curves, tests] --> K
    K --> SC[scale.cjs<br/>decisions · allocation · scenarios · transfer]
    H[handover.cjs] --> MOD
    X[experiments.cjs] --> MOD
    SC --> MOD[modules.cjs<br/>10 modules + DAG]
    RB[rubicon-bridge.cjs] --> MOD
    MOD --> AG[agents.cjs<br/>contracts · deterministic agents · validator]
  end
  V[(vendor/rubicon<br/>pinned, unmodified)] --> RB
  Engine --> CLI[runtime/cli.cjs<br/>fixture · replay · live]
  Engine --> B[scripts/bundle.cjs → dist/growth-os.bundle.js]
  B --> N8N[workflows/*.n8n.json<br/>Code nodes]
  B --> UI[app/ demo<br/>simulator re-runs the engine]
  Engine --> T[tests/]
```

The engine is the single source of truth. `scripts/bundle.cjs` packs it, with the vendored RUBICON engine, into one script. That script is embedded in every n8n Code node and loaded by the browser. A test checks that the embedded copy equals the current bundle and that the workflow outputs equal the CLI outputs.

## Module dependency graph

```mermaid
flowchart TD
  M1[1 Handover] --> M10
  M2[2 Audit] --> M3[3 Market] --> M8[8 International]
  M2 --> M4[4 Acquisition]
  M5[5 Conversion] --> M10
  M6[6 Budget & Economics] --> M8
  M6 --> M7[7 Experimentation]
  M8 --> M7
  M2 --> M10[10 Executive Reporting]
  M6 --> M10
  M7 --> M10
  M8 --> M10
  M9[9 Comms & Events]
```

`modules.executionPlan()` produces a topological order, and the order is tested. `runModule(id)` computes missing dependencies on demand, memoised in a cache. That cache is also the **checkpoint** store: the CLI saves every stage to `outputs/<mode>/checkpoints/<runId>/<stage>.json`, and `--resume` skips completed stages. In n8n, the orchestrator records a checkpoint per node in the workflow's static data.

## Runtime (Node only)

| Concern | Implementation |
|---|---|
| Modes | `runtime/providers.cjs → loadData(mode)`. fixture = seeded JSON; replay = CSV per entity, typed by the schema and validated (rejected on any error); live = refuses with `LIVE_MODE_NOT_AVAILABLE`. |
| AI providers | `fixture` (deterministic, operational), `anthropic` and `openai_compatible` (adapters written to the documented APIs, **untested**). Fixture mode forbids external providers. |
| Data providers | Live connectors declared with entities, required env vars and the n8n node to use: `connectorStatus()` reports `implemented:false, tested:false` for all. |
| Cache | SHA-256-keyed memory + disk cache with TTL. |
| Retries | Exponential backoff with jitter; 429/5xx retryable, 4xx not. |
| Rate limiting | Token bucket (`GOS_AI_RATE_PER_SEC`). |
| Checkpoints | One JSON per stage; resumable. |
| Agent safety | `runtime/agent-runner.cjs`: LLM draft → same validator as fixture → rejected drafts replaced by the deterministic output, with the rejection logged. |

## Data model

The source is `engine/schema.cjs`. `scripts/build-schemas.cjs` generates `schemas/*.schema.json` (JSON Schema 2020-12) and `sql/schema.sql` (SQLite, PostgreSQL-portable) from it.

Entities: countries, business units, marketing channels, audiences, campaigns, campaign performance (monthly fact), leads, opportunities, customers, revenue, marketing costs, budget allocations, experiments, growth decisions, marketing assets, events. `funnel ∈ {client, candidate}` runs through campaigns, performance, leads, budgets and events, which gives the double funnel for staffing.

## Guardrails (adopted from RUBICON's rules)

1. No spend, no send, no write, no budget change: every output is a proposal (`autoApply:false`), and every workflow ends on an approval stop.
2. No invented data. A null KPI carries its reason. Agent numbers must be backed by evidence.
3. Simulated data is labelled in the data (`meta.simulated`), the UI banner, the reports and the workflows.
4. Rules are versioned in code (`scale.DEFAULTS`, exposed in `budget.rules`). Changing a threshold is a code change with tests, never a silent runtime edit.
5. A connector is never presented as operational unless tested.

## V2 layer

```mermaid
flowchart LR
  V1[10 V1 modules<br/>engine/modules.cjs] --> V2[engine/v2.cjs]
  L[(cost_ledger)] --> F[finops.cjs]
  O[(outbound_funnel · sequences)] --> OB[outbound.cjs]
  F --> CH[channels.cjs<br/>8 families]
  OB --> CH
  PB[(playbooks)] --> P[playbooks.cjs]
  W[workforce.cjs<br/>10 roles → V1 agents + RUBICON] --> V2
  F --> V2
  OB --> V2
  CH --> V2
  P --> V2
  V2 --> EX[executive.cjs<br/>command center · risks · approvals · report · coverage]
  V2 --> UI[app/shell.js<br/>RUN · BUILD · SCALE · GOVERN]
```

V2 never changes the 10 modules. It reads the same dataset and the V1 outputs. Filters and simulators in the UI call the same functions (`GOS.outbound.funnel`, `GOS.channels.allocateBudget`, `GOS.outbound.simulate`, `GOS.playbooks.duplicate`, `GOS.workforce.runLocalMission`) through the browser bundle.
