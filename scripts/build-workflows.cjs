#!/usr/bin/env node
/*
 * Generates the n8n workflows (10 modules + orchestrator) from the engine bundle.
 * Same pattern as RUBICON: the engine is embedded in Code nodes, JSON is never
 * edited by hand, no credential, no HTTP node, workflows inactive on import.
 *   node scripts/build-workflows.cjs   (requires dist/growth-os.bundle.js → npm run bundle)
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { MODULES, executionPlan } = require('../engine/modules.cjs');
const { AGENTS } = require('../engine/agents.cjs');
const ROOT = path.join(__dirname, '..');

const BUNDLE = fs.readFileSync(path.join(ROOT, 'dist', 'growth-os.bundle.js'), 'utf8').replace(/\nif \(typeof module !== 'undefined'[^\n]*\n?$/, '\n');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'fixture.json'), 'utf8'));
// Workflows run the 10 V1 modules: row-level leads and V2-only entities are omitted to keep files light (see docs/N8N.md).
const V2_ONLY = ['costLedger', 'costBudgets', 'outboundFunnel', 'outboundDims', 'sequences', 'sequenceStats', 'agentRuns', 'playbooks', 'stackTools', 'contentAssets', 'contentPerformance', 'keywordOpportunities', 'channelAssumptions', 'objectives'];
const CORE = Object.fromEntries(Object.entries(FIX).filter(([k]) => k !== 'leads' && !V2_ONLY.includes(k)));

const CODE = 'n8n-nodes-base.code', TRIGGER = 'n8n-nodes-base.manualTrigger', NOOP = 'n8n-nodes-base.noOp', STICKY = 'n8n-nodes-base.stickyNote';
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const agentFor = (moduleId) => Object.keys(AGENTS).find((a) => AGENTS[a].module === moduleId);

const dataNode = (label) => [label, CODE, { jsCode: `// Execution mode: 'fixture' (synthetic, offline, no credentials) | 'replay' | 'live'.
// fixture: embedded synthetic dataset — FICTIONAL company, SIMULATED figures.
// replay : connect upstream nodes that output { D } built from authorised CSV exports (schemas/ + docs/INTEGRATION_PLAN.md).
// live   : no live connector is implemented or tested in V1 — this node refuses to run.
const MODE = 'fixture';
if (MODE === 'fixture') return [{ json: { mode: MODE, runId: 'n8n-' + Date.now(), D: ${JSON.stringify(CORE)} } }];
if (MODE === 'replay') {
  const D = $input.first().json.D;
  if (!D) throw new Error('REPLAY_REQUIRES_DATA: connect a node that outputs { D } (one array per entity).');
  return [{ json: { mode: MODE, runId: 'n8n-' + Date.now(), D } }];
}
throw new Error('LIVE_MODE_NOT_AVAILABLE: no live connector is implemented or tested in V1. See docs/INTEGRATION_PLAN.md.');`, }, { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 }];

const checkpointJs = (stage) => `const sd = typeof $getWorkflowStaticData === 'function' ? $getWorkflowStaticData('global') : {};
sd.checkpoints = sd.checkpoints || {};
sd.checkpoints[${JSON.stringify(stage)}] = { at: new Date().toISOString() };`;

function workflow(name, defs, extra = {}) {
  const nodes = defs.map(([label, type, params, opts = {}], i) => ({ parameters: params, id: `gos-${slug(name)}-${i + 1}`, name: label, type, typeVersion: type === CODE ? 2 : 1, position: [280 * i, 0], ...opts }));
  const connections = {};
  const flow = nodes.filter((n) => n.type !== STICKY);
  for (let i = 0; i < flow.length - 1; i++) connections[flow[i].name] = { main: [[{ node: flow[i + 1].name, type: 'main', index: 0 }]] };
  return { name, nodes, connections, active: false, settings: { executionOrder: 'v1' }, meta: { generatedBy: 'scripts/build-workflows.cjs', engine: 'European Growth OS', defaultMode: 'fixture', simulatedData: true, ...extra } };
}

const sticky = (text) => ['Read me', STICKY, { content: text, height: 260, width: 420 }];

function moduleWorkflow(id) {
  const m = MODULES[id], agent = agentFor(id);
  return workflow(`Growth OS · ${String(m.n).padStart(2, '0')} · ${m.name}`, [
    ['Manual Trigger', TRIGGER, {}],
    dataNode('01 · Mode & data'),
    [`02 · Engine · validate → ${m.name} → ${agent}`, CODE, { jsCode: `${BUNDLE}
// ── node logic ──
const { mode, runId, D } = $input.first().json;
const validation = GOS.schema.validateDataset(D);
if (!validation.valid) throw new Error('DATA_MODEL_INVALID: ' + JSON.stringify(validation.errors.slice(0, 5)));
const output = GOS.modules.runModule(${JSON.stringify(id)}, D, {});
const agent = GOS.agents.runAgent(${JSON.stringify(agent)}, output);
if (!agent.validation.valid) throw new Error('AGENT_OUTPUT_INVALID: ' + JSON.stringify(agent.validation.errors.slice(0, 5)));
${checkpointJs(id)}
return [{ json: { mode, runId, module: ${JSON.stringify(id)}, moduleName: ${JSON.stringify(m.name)}, simulated: !!(D.meta && D.meta.simulated), output, agent } }];` }],
    ['03 · Agent findings & recommendations (one item each)', CODE, { jsCode: `const r = $input.first().json;
return [
  ...r.agent.findings.map((f) => ({ json: { lane: 'finding', module: r.module, ...f } })),
  ...r.agent.recommendations.map((x) => ({ json: { lane: 'recommendation_requires_approval', module: r.module, ...x } })),
  ...r.agent.hypotheses.map((h) => ({ json: { lane: 'hypothesis', module: r.module, ...h } })),
  ...r.agent.dataGaps.map((g) => ({ json: { lane: 'data_gap', module: r.module, gap: g } })),
];` }],
    ['04 · STOP — human approval required before any action', NOOP, {}],
    sticky(`## ${m.name}\nModule ${m.n} of European Growth OS. Default mode: **fixture** (synthetic data, fictional company, offline).\n\nDependencies computed inside the engine node: ${m.deps.join(', ') || 'none'}.\nAgent: \`${agent}\` (deterministic, validated).\n\nNo credential, no HTTP call, no write. Recommendations always require approval.`),
  ], { module: id });
}

function orchestrator() {
  const plan = executionPlan();
  const defs = [['Manual Trigger', TRIGGER, {}], dataNode('01 · Mode & data'), ['02 · Validate data model', CODE, { jsCode: `${BUNDLE}
// ── node logic ──
const { mode, runId, D } = $input.first().json;
const validation = GOS.schema.validateDataset(D);
if (!validation.valid) throw new Error('DATA_MODEL_INVALID: ' + JSON.stringify(validation.errors.slice(0, 5)));
${checkpointJs('validate')}
return [{ json: { mode, runId, D, results: {}, checkpoints: [{ stage: 'validate', at: new Date().toISOString() }] } }];` }]];
  plan.forEach((id, i) => {
    const m = MODULES[id];
    defs.push([`${String(i + 3).padStart(2, '0')} · M${m.n} ${m.name}`, CODE, { jsCode: `${BUNDLE}
// ── node logic ──
const s = $input.first().json;
const cache = s.results;
GOS.modules.runModule(${JSON.stringify(id)}, s.D, cache, {});
${checkpointJs(id)}
return [{ json: { ...s, results: cache, checkpoints: [...s.checkpoints, { stage: ${JSON.stringify(id)}, at: new Date().toISOString() }] } }];` }]);
  });
  defs.push([`${String(plan.length + 3).padStart(2, '0')} · Agents (10, validated)`, CODE, { jsCode: `${BUNDLE}
// ── node logic ──
const s = $input.first().json;
const agents = {};
for (const [id, a] of Object.entries(GOS.agents.AGENTS)) agents[id] = GOS.agents.runAgent(id, s.results[a.module]);
const invalid = Object.values(agents).filter((a) => !a.validation.valid).map((a) => a.agent);
if (invalid.length) throw new Error('AGENT_OUTPUT_INVALID: ' + invalid.join(', '));
${checkpointJs('agents')}
return [{ json: { mode: s.mode, runId: s.runId, simulated: !!(s.D.meta && s.D.meta.simulated), engineVersion: GOS.modules.ENGINE_VERSION, plan: ${JSON.stringify(plan)}, checkpoints: s.checkpoints, results: s.results, agents } }];` }]);
  defs.push([`${String(plan.length + 4).padStart(2, '0')} · Executive report`, CODE, { jsCode: `const r = $input.first().json;
const R = r.results.reporting;
return [{ json: { mode: r.mode, runId: r.runId, simulated: r.simulated, disclaimer: R.disclaimer, headlines: R.headlines.map((h) => h.text), decisionCounts: R.decisionCounts, roadmap: R.roadmap, handover: R.handover, agentsValid: Object.values(r.agents).every((a) => a.validation.valid), checkpoints: r.checkpoints } }];` }]);
  defs.push(['STOP — approval required (no budget change, no send, no write)', NOOP, {}]);
  defs.push(sticky('## European Growth OS · Orchestrator\nRuns the 10 modules in dependency order with a checkpoint after each stage, then the 10 validated agents and the executive report.\n\nModes: fixture (default, offline) · replay (connect a { D } source) · live (refuses: no tested connector).\n\nEvery node is inspectable. Nothing is applied automatically.'));
  return workflow('Growth OS · 00 · Orchestrator', defs, { plan });
}

const outDir = path.join(ROOT, 'workflows');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (f.endsWith('.n8n.json')) fs.unlinkSync(path.join(outDir, f));
const files = [];
const o = orchestrator();
files.push(['00-orchestrator.n8n.json', o]);
for (const id of Object.keys(MODULES).sort((a, b) => MODULES[a].n - MODULES[b].n)) files.push([`${String(MODULES[id].n).padStart(2, '0')}-${slug(MODULES[id].name)}.n8n.json`, moduleWorkflow(id)]);
for (const [f, w] of files) { fs.writeFileSync(path.join(outDir, f), JSON.stringify(w, null, 1)); console.log(`workflows/${f} · ${w.nodes.length} nodes · ${(fs.statSync(path.join(outDir, f)).size / 1024).toFixed(0)} KB`); }
