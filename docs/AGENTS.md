# Agents & AI Workforce

## Two layers, no duplicated engine

- **Capabilities (V1):** 10 agents in `agents/<id>/` (SKILL.md + contract.json), implemented deterministically in `engine/agents.cjs` and gated by `validateAgentOutput`, plus RUBICON's documented skills and functions.
- **Workforce roles (V2, `engine/workforce.cjs`):** 10 interface identities, each **mapped** to existing capabilities. No identity has an engine of its own.

| Role | Department | Mapped V1 agents | RUBICON | Engine functions |
|---|---|---|---|---|
| Atlas · Market Intelligence | BUILD | market-agent | — | modules.market, outbound stage 1 |
| Scout · Market Sourcing | RUN | — | market-sourcing skill, source-registry, prepare() | outbound stages 2–3 |
| Hunter · Account & Contact Qualification | RUN | acquisition-agent | icp-builder, qualifyAccount, qualifyContact, enrichment gate | outbound stages 4–7 |
| Echo · Outbound & Emailing | RUN | — | outbound-batch, nextBestAction, daily roadmap | outbound.sequences, templates |
| Pulse · CRM & Lifecycle | RUN | conversion-agent | post-call-sync | modules.conversion, reply classes |
| Pixel · Content & SEO | RUN | comms-events-agent | — | v2.content, modules.commsEvents |
| Nova · Growth Experimentation | BUILD | experimentation-agent | — | modules.experimentation |
| Orbit · European Expansion | SCALE | international-agent | — | international, playbooks.transferScore / duplicate |
| Ledger · Marketing FinOps | SCALE | budget-agent | enrichment gate | finops.run, modules.budget, channels.run |
| Vision · Executive Intelligence | GOVERN | executive-reporting-agent, audit-agent, handover-agent | — | reporting, audit, handover, executive |

A test checks that every V1 agent is mapped and that every referenced skill file and workflow exists.

Each role lists:

- mission, skills, data sources, allowed tools, workflows;
- what it may do alone, and what needs human approval;
- execution history, quality indicators and the costs it triggers (from the ledger).

## Honesty rules

- `connected: false` and `provider: fixture-deterministic` for every role. No role is presented as connected to an LLM.
- Mission Control history = **synthetic** execution events (`agent_runs.synthetic = true`), labelled in the UI.
- **Run a mission locally** executes the real engine in the browser: modules, agents and validator, plus RUBICON where mapped. It reports `externalCalls: 0`, with measured durations. No external call is simulated.
- Approvals are recorded in the viewer's browser only. Nothing is executed.
