'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runAll, runModule, executionPlan, MODULES } = require('../engine/modules.cjs');
const handover = require('../engine/handover.cjs');
const experiments = require('../engine/experiments.cjs');
const { build } = require('../scripts/generate-fixtures.cjs');
const { validateDataset } = require('../engine/schema.cjs');
const { parseCsv, typedRows } = require('../runtime/loaders.cjs');
const { toCsv } = require('../scripts/generate-fixtures.cjs');

const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'fixture.json'), 'utf8'));
const ALL = runAll(D);

test('fixtures: deterministic for a seed, valid against the data model, labelled simulated', () => {
  assert.equal(JSON.stringify(build()), JSON.stringify(build()));
  assert.notEqual(JSON.stringify(build(1)), JSON.stringify(build()));
  assert.equal(JSON.stringify(build()), JSON.stringify(D), 'committed fixture.json equals generator output');
  assert.equal(validateDataset(D).valid, true);
  assert.equal(D.meta.simulated, true);
  assert.match(D.meta.disclaimer, /SIMULATED/);
  assert.match(D.meta.company.name, /fictional/);
});

test('fixtures: double funnel (client + candidate) present in every active market', () => {
  for (const c of D.countries.filter((x) => x.active)) {
    assert.ok(D.performance.some((r) => r.country === c.id && r.funnel === 'client'), c.id);
    assert.ok(D.performance.some((r) => r.country === c.id && r.funnel === 'candidate'), c.id);
  }
});

test('fixtures: CSV round-trip (export → parse → type) is lossless for every entity', () => {
  const { ENTITIES } = require('../engine/schema.cjs');
  for (const entity of Object.keys(ENTITIES)) {
    const back = typedRows(entity, parseCsv(toCsv(D[entity])));
    const norm = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === undefined ? null : v])));
    assert.deepEqual(norm(back), norm(D[entity]).map((r) => { const o = {}; Object.keys(back[0] || {}).forEach((k) => { o[k] = r[k] === undefined ? null : r[k]; }); return o; }), entity);
  }
});

test('engine: execution plan respects dependencies and covers the 10 modules', () => {
  const plan = executionPlan();
  assert.equal(plan.length, 10);
  for (const id of plan) for (const dep of MODULES[id].deps) assert.ok(plan.indexOf(dep) < plan.indexOf(id), `${dep} before ${id}`);
});

test('engine: deterministic end-to-end (same input → same output)', () => {
  assert.equal(JSON.stringify(runAll(D).modules), JSON.stringify(ALL.modules));
});

test('engine: resume from checkpoints gives the same result', () => {
  const partial = {};
  runModule('budget', D, partial);
  const resumed = runAll(D, { resumeFrom: partial });
  assert.equal(JSON.stringify(resumed.modules.reporting), JSON.stringify(ALL.modules.reporting));
});

test('audit: data quality detects missing impressions and reconciles leads', () => {
  const checks = Object.fromEntries(ALL.modules.audit.dataQuality.checks.map((c) => [c.id, c]));
  assert.equal(checks.schema.ok, true);
  assert.equal(checks.lead_reconciliation.ok, true);
  assert.equal(checks.media_completeness.ok, false);
  const { leads, ...noLeads } = D; void leads;
  assert.equal(runModule('audit', noLeads, {}).dataQuality.checks.find((c) => c.id === 'lead_reconciliation').ok, null);
});

test('handover: freelancer-owned asset without company admin is critical; missing categories reported', () => {
  const a = handover.assessAsset({ id: 'X', category: 'ad_accounts', name: 'x', platform: 'p', owner_type: 'freelancer', admin_access_company: false, documented: false, last_verified: null, status: 'partial', contains_personal_data: false });
  assert.equal(a.risk, 'critical');
  assert.ok(a.issues.some((i) => i.code === 'no_company_admin'));
  const ok = handover.assessAsset({ id: 'Y', category: 'crm', name: 'y', platform: 'p', owner_type: 'company', admin_access_company: true, documented: true, last_verified: '2026-01-01', status: 'available', contains_personal_data: true });
  assert.equal(ok.risk, 'low');
  const H = handover.run({ ...D, marketingAssets: D.marketingAssets.filter((x) => x.category !== 'budgets') });
  assert.ok(H.missingCategories.some((m) => m.category === 'budgets'));
  assert.equal(ALL.modules.handover.supportDaysLeft, 12);
  assert.ok(ALL.modules.handover.checklist.every((c, i, arr) => i === 0 || ['critical', 'high'].indexOf(arr[i - 1].risk) <= ['critical', 'high'].indexOf(c.risk)));
});

test('experiments: winner, underpowered, running and missing data are distinguished', () => {
  const v = Object.fromEntries(ALL.modules.experimentation.readouts.map((r) => [r.id, r.verdict]));
  assert.equal(v['EXP-01'], 'winner');
  assert.equal(v['EXP-04'], 'running');
  assert.equal(v['EXP-06'], 'data_missing');
  assert.equal(v['EXP-07'], 'not_started');
  assert.equal(v['EXP-05'], 'inconclusive_underpowered', 'small non-significant test is NOT reported as "no effect"');
  const r = experiments.readout({ id: 'E', status: 'completed', control_n: 20000, control_conversions: 2000, variant_n: 20000, variant_conversions: 2010, mde_relative: 0.1 });
  assert.equal(r.verdict, 'no_effect_detected');
  assert.ok(ALL.modules.experimentation.backlog.every((h) => h.status === 'proposal_requires_approval'));
});

test('budget module: every decision is a proposal; allocation never exceeds the budget', () => {
  const B = ALL.modules.budget;
  assert.ok(B.decisions.every((d) => d.autoApply === false && ['SCALE', 'OPTIMIZE', 'TEST', 'HOLD', 'STOP'].includes(d.decision)));
  for (const f of ['client', 'candidate']) assert.ok(B.allocation[f].totals.proposedSpend <= B.allocation[f].budget);
  assert.match(B.guarantee, /No real budget/);
  assert.equal(Object.values(B.decisionCounts).reduce((a, b) => a + b, 0), D.campaigns.length);
});

test('reporting: headlines cite evidence, roadmap has 30/60/90 items, simulated flag set', () => {
  const R = ALL.modules.reporting;
  assert.equal(R.simulated, true);
  assert.ok(R.headlines.every((h) => h.evidence.length > 0));
  for (const h of ['D30', 'D60', 'D90']) assert.ok(R.roadmap.some((r) => r.horizon === h), h);
});

test('RUBICON is reused, not rebuilt: outbound lane runs the vendored engine', () => {
  const lane = ALL.modules.acquisition.outboundLane;
  assert.equal(lane.source.repo, 'visionary237/rubicon-gtm-engine');
  assert.equal(lane.enrichment.actualSpendCents, 0);
  assert.equal(ALL.modules.conversion.crmHygiene.writesPerformed, 0);
});
