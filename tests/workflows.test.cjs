/*
 * Executes every generated n8n workflow in a harness that emulates the n8n Code
 * node contract ($input, $getWorkflowStaticData, `return [{ json }]`).
 * This proves the embedded code runs and matches the CLI; it is NOT a run on a
 * real n8n instance (see docs/N8N.md for the manual import procedure).
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { runAll } = require('../engine/modules.cjs');
const { bundle } = require('../scripts/bundle.cjs');

const ROOT = path.join(__dirname, '..');
const WF = path.join(ROOT, 'workflows');
const files = fs.readdirSync(WF).filter((f) => f.endsWith('.n8n.json')).sort();

function execute(wf) {
  const byName = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));
  const staticData = { global: {} };
  let current = wf.nodes.find((n) => n.type === 'n8n-nodes-base.manualTrigger');
  let items = [{ json: {} }];
  const trace = [];
  while (current) {
    if (current.type === 'n8n-nodes-base.code') {
      const ctx = vm.createContext({ $input: { first: () => items[0], all: () => items }, $getWorkflowStaticData: (k) => staticData[k], console, URL, Date, JSON, Math, Intl });
      items = vm.runInContext(`(function(){\n${current.parameters.jsCode}\n})()`, ctx, { timeout: 60000 });
      assert.ok(Array.isArray(items) && items.every((i) => i && typeof i.json === 'object'), `${current.name} returns n8n items`);
    }
    trace.push(current.name);
    const next = wf.connections[current.name];
    current = next ? byName[next.main[0][0].node] : null;
  }
  return { items, trace, staticData };
}

const V2_ONLY = ['costLedger', 'costBudgets', 'outboundFunnel', 'outboundDims', 'sequences', 'sequenceStats', 'agentRuns', 'playbooks', 'stackTools', 'contentAssets', 'contentPerformance', 'keywordOpportunities', 'channelAssumptions', 'objectives'];
const CORE = (() => { const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/fixture.json'), 'utf8')); return Object.fromEntries(Object.entries(all).filter(([k]) => k !== 'leads' && !V2_ONLY.includes(k))); })();
const REF = runAll(CORE).modules;

test('11 workflows generated: orchestrator + 10 modules, inactive, no credentials, no HTTP node', () => {
  assert.equal(files.length, 11);
  for (const f of files) {
    const wf = JSON.parse(fs.readFileSync(path.join(WF, f), 'utf8'));
    assert.equal(wf.active, false, f);
    assert.ok(wf.nodes.every((n) => !n.credentials), f);
    assert.ok(wf.nodes.every((n) => !/httpRequest/i.test(n.type)), f);
    assert.ok(wf.nodes.some((n) => n.type === 'n8n-nodes-base.noOp' && /STOP/.test(n.name)), `${f} ends with an approval stop`);
  }
});

test('embedded engine is the current bundle (no drift)', () => {
  const wf = JSON.parse(fs.readFileSync(path.join(WF, '00-orchestrator.n8n.json'), 'utf8'));
  const code = wf.nodes.find((n) => /Validate data model/.test(n.name)).parameters.jsCode;
  const b = bundle().replace(/\nif \(typeof module !== 'undefined'[^\n]*\n?$/, '\n');
  assert.ok(code.startsWith(b), 'rebuild with npm run build');
});

test('orchestrator runs end-to-end in fixture mode and matches the CLI engine output', () => {
  const wf = JSON.parse(fs.readFileSync(path.join(WF, '00-orchestrator.n8n.json'), 'utf8'));
  const { items, trace, staticData } = execute(wf);
  const out = items[0].json;
  assert.equal(out.mode, 'fixture');
  assert.equal(out.simulated, true);
  assert.equal(out.agentsValid, true);
  assert.equal(out.checkpoints.length, 11);
  assert.equal(Object.keys(staticData.global.checkpoints).length, 12);
  assert.equal(JSON.stringify(out.headlines), JSON.stringify(REF.reporting.headlines.map((h) => h.text)));
  assert.ok(trace.at(-1).startsWith('STOP'));
});

for (const f of files.filter((x) => !x.startsWith('00-'))) {
  test(`module workflow ${f} runs and its agent output is valid`, () => {
    const wf = JSON.parse(fs.readFileSync(path.join(WF, f), 'utf8'));
    const engineNode = wf.nodes.find((n) => n.name.startsWith('02 · Engine'));
    const ctx = vm.createContext({ $input: null, $getWorkflowStaticData: () => ({}), console, URL });
    const dataItems = vm.runInContext(`(function(){\n${wf.nodes.find((n) => n.name === '01 · Mode & data').parameters.jsCode}\n})()`, ctx);
    ctx.$input = { first: () => dataItems[0], all: () => dataItems };
    const [r] = vm.runInContext(`(function(){\n${engineNode.parameters.jsCode}\n})()`, ctx);
    assert.equal(r.json.agent.validation.valid, true);
    assert.equal(JSON.stringify(r.json.output), JSON.stringify(REF[wf.meta.module]));
  });
}

test('workflow data node refuses live mode', () => {
  const wf = JSON.parse(fs.readFileSync(path.join(WF, '01-marketing-handover-asset-inventory.n8n.json'), 'utf8'));
  const js = wf.nodes.find((n) => n.name === '01 · Mode & data').parameters.jsCode.replace("const MODE = 'fixture';", "const MODE = 'live';");
  assert.throws(() => vm.runInContext(`(function(){\n${js}\n})()`, vm.createContext({ $input: { first: () => ({ json: {} }) } })), /LIVE_MODE_NOT_AVAILABLE/);
});
