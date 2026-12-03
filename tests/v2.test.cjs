'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runAll } = require('../engine/modules.cjs');
const { AGENTS, runAgent } = require('../engine/agents.cjs');
const finops = require('../engine/finops.cjs');
const outbound = require('../engine/outbound.cjs');
const channels = require('../engine/channels.cjs');
const playbooks = require('../engine/playbooks.cjs');
const workforce = require('../engine/workforce.cjs');
const executive = require('../engine/executive.cjs');
const { runV2 } = require('../engine/v2.cjs');
const { computeKpis } = require('../engine/kpi.cjs');
const { distribute } = require('../scripts/generate-v2.cjs');

const ROOT = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/fixture.json'), 'utf8'));
const V1 = runAll(D).modules;
const AG = Object.fromEntries(Object.entries(AGENTS).map(([id, a]) => [id, runAgent(id, V1[a.module])]));
const V2 = runV2(D, V1, AG);
const clone = (x) => JSON.parse(JSON.stringify(x));

// ── FinOps ──
test('finops: every reconciliation check passes on the fixture', () => {
  for (const c of V2.finops.reconciliation) assert.equal(c.ok, true, `${c.label} ${JSON.stringify(c.values)}`);
});

test('finops: shared cost counted once — allocation splits sum to the row total', () => {
  const row = { id: 'X', total_eur: 1000, cost_center: 'shared', allocation: { marketing: 0.4, sales: 0.6 } };
  const [a] = finops.allocate([row]);
  assert.equal(a.marketing_eur + a.sales_eur, 1000);
  assert.equal(a.allocationValid, true);
  const [bad] = finops.allocate([{ ...row, allocation: { marketing: 0.4, sales: 0.4 } }]);
  assert.equal(bad.allocationValid, false);
  const D2 = clone(D); D2.costLedger.push({ ...D2.costLedger.find((l) => l.cost_center === 'shared'), id: 'DUP', allocation: { marketing: 0.7, sales: 0.7 } });
  assert.equal(finops.reconcile(D2).find((c) => c.id === 'allocation_shares').ok, false);
});

test('finops: duplicating a cost into the derived KPI costs breaks reconciliation (double count detected)', () => {
  const D2 = clone(D); D2.marketingCosts.push({ ...D2.marketingCosts[0], id: 'MC-DUP' });
  assert.equal(finops.reconcile(D2).find((c) => c.id === 'v1_costs_derived').ok, false);
});

test('finops: V1 fully-loaded CAC and FinOps marketing CAC are the same number (one calculation)', () => {
  assert.equal(V2.finops.unitEconomics.marketing_cac_fully_loaded.value, computeKpis(D, { funnel: 'client' }).kpis.cac_fully_loaded.value);
  assert.ok(V2.finops.unitEconomics.full_cac_incl_sales.value > V2.finops.unitEconomics.marketing_cac_fully_loaded.value, 'sales costs only in the full CAC');
});

test('finops: tiered and step pricing', () => {
  const tiers = [{ upTo: 5000, unit: 0.004 }, { upTo: 20000, unit: 0.003 }, { upTo: null, unit: 0.002 }];
  assert.equal(finops.tieredCost(4000, tiers), 16);
  assert.equal(finops.tieredCost(10000, tiers), 35);      // 5000·0.004 + 5000·0.003
  assert.equal(finops.tieredCost(30000, tiers), 85);      // 20 + 45 + 20
  assert.deepEqual(finops.stepCost(1700, 840, 12), { units: 3, cost: 36, headroom: 820 });
  assert.equal(finops.tieredCost(null, tiers), null);
});

test('finops: outbound unit costs; pilot-only scope returns null + reason for post-send metrics', () => {
  const ue = finops.unitEconomics(D, { country: 'FR' });
  assert.ok(ue.cost_per_sourced_account.value > 0 && ue.cost_per_opportunity.value > ue.cost_per_meeting.value);
  const be = finops.unitEconomics(D, { country: 'BE' });
  assert.ok(be.cost_per_sourced_account.value > 0);
  for (const id of ['cost_per_positive_reply', 'cost_per_meeting', 'cost_per_opportunity']) { assert.equal(be[id].value, null); assert.match(be[id].reason.explanation, /not sent/); }
});

test('finops: budget variance totals = Σ rows with a plan; unbudgeted categories listed, not invented', () => {
  const bv = V2.finops.budgetVariance;
  const withPlan = bv.rows.filter((r) => r.planned !== null);
  assert.ok(Math.abs(bv.total.variance - withPlan.reduce((a, r) => a + r.variance, 0)) < 0.05);
  for (const r of bv.rows.filter((x) => x.planned === null)) assert.ok(r.reason);
});

// ── Outbound ──
test('outbound: FR live funnel ends exactly on the V1 FR-OUT campaign', () => {
  const f = outbound.funnel(D, { country: 'FR' });
  const v1 = D.performance.filter((p) => p.campaign_id === 'FR-OUT-MULTI-SL');
  const s = (k) => v1.reduce((a, r) => a + r[k], 0);
  const st = Object.fromEntries(f.stages.map((x) => [x.key, x.volume]));
  assert.equal(st.positive_replies, s('leads'));
  assert.equal(st.meetings, s('mqls'));
  assert.equal(st.opportunities, s('sqls'));
  assert.equal(st.customers, s('customers'));
  assert.equal(f.stages.length, 14);
});

test('outbound: stage volumes are monotonic within units, costs add up to the ledger', () => {
  const f = outbound.funnel(D, {});
  const v = Object.fromEntries(f.stages.map((x) => [x.key, x.volume]));
  for (const [a, b] of [['sourced', 'deduplicated'], ['deduplicated', 'qualified'], ['contacts_identified', 'contacts_verified'], ['contacts_verified', 'offer_matched'], ['offer_matched', 'outreach_prepared'], ['outreach_prepared', 'sequenced'], ['sequenced', 'replies'], ['replies', 'positive_replies'], ['positive_replies', 'meetings'], ['meetings', 'opportunities'], ['opportunities', 'customers']]) assert.ok(v[a] >= v[b], `${a} ≥ ${b}`);
  const ledger = finops.allocate(D.costLedger.filter((l) => l.channel === 'outbound')).reduce((a, l) => a + l.marketing_eur, 0);
  assert.ok(Math.abs(f.totalCost - ledger) < 0.5, `${f.totalCost} vs ${ledger}`);
});

test('outbound: filters recompute results (persona, provider, country) and flag pro-rata cost allocation', () => {
  const all = outbound.funnel(D, {}), fm = outbound.funnel(D, { persona: 'hr_director' }), b = outbound.funnel(D, { provider: 'PROV-B' });
  const pr = (f) => f.stages.find((s) => s.key === 'positive_replies').volume;
  assert.ok(pr(fm) < pr(all) && pr(b) < pr(all));
  assert.ok(fm.totalCost < all.totalCost);
  assert.match(fm.costNote, /pro rata/);
  const be = outbound.funnel(D, { country: 'BE' });
  assert.equal(be.stages.find((s) => s.key === 'sequenced').volume, 0, 'pilot: nothing sent');
  assert.ok(be.stages.find((s) => s.key === 'sequenced').blockers.some((x) => /awaiting approval/.test(x)));
});

test('outbound: sequence stats reconcile with the funnel; reply classes sum to replies; sending disabled', () => {
  const seqs = outbound.sequences(D);
  const live = seqs.filter((s) => s.status === 'live');
  const f = outbound.funnel(D, { country: 'FR' });
  assert.equal(live.reduce((a, s) => a + s.metrics.replies, 0), f.stages.find((s) => s.key === 'replies').volume);
  const cls = outbound.replyClasses(D);
  assert.equal(cls.reduce((a, c) => a + c.count, 0), f.stages.find((s) => s.key === 'replies').volume);
  assert.ok(seqs.every((s) => s.draft.sendEnabled === false));
  assert.ok(seqs.filter((s) => s.status !== 'live').every((s) => s.metrics.sent === 0));
});

test('distribute: exact totals, respects caps', () => {
  assert.deepEqual(distribute(10, [1, 1, 1]), [4, 3, 3]);
  const v = distribute(7, [5, 1], [3, 10]);
  assert.equal(v[0] + v[1], 7);
  assert.ok(v[0] <= 3);
});

// ── Multichannel scale ──
test('channels: 8 families, every profile states provenance, every decision is a proposal', () => {
  assert.equal(V2.channels.profiles.length, 8);
  for (const p of V2.channels.profiles) { assert.ok(p.source); assert.ok(['low', 'medium', 'high'].includes(p.uncertainty)); }
  for (const d of V2.channels.decisions) { assert.equal(d.autoApply, false); assert.ok(['SCALE', 'OPTIMIZE', 'TEST', 'HOLD', 'STOP'].includes(d.decision)); }
});

test('channels: decision rules — below break-even STOP, binding constraint HOLD, assumed economics TEST, paid follows the campaign engine', () => {
  const base = { family: 'x', label: 'X', value: 10000, customersPerMonth: 1, months: 12, source: 'observed', uncertainty: 'low', constraints: [], unitCost: 5 };
  assert.equal(channels.decide({ ...base, marginalCostPerCustomer: 20000 }).decision, 'STOP');
  assert.equal(channels.decide({ ...base, marginalCostPerCustomer: 2000, constraints: [{ name: 'Sales', utilization: 0.95 }] }).decision, 'HOLD');
  assert.equal(channels.decide({ ...base, marginalCostPerCustomer: 2000, uncertainty: 'high', source: 'assumed' }).decision, 'TEST');
  assert.equal(channels.decide({ ...base, marginalCostPerCustomer: 2000 }).decision, 'SCALE');
  assert.equal(channels.decide({ ...base, marginalCostPerCustomer: 2000, saturation: 0.8 }).decision, 'OPTIMIZE');
  assert.equal(V2.channels.decisions.find((d) => d.family === 'paid_acquisition').decision, 'OPTIMIZE');
});

test('channels: budget that clears no hurdle stays unallocated; allocation ≤ budget', () => {
  const P = V2.channels.profiles;
  const big = channels.allocateBudget(P, 500000);
  assert.ok(big.allocated <= 500000);
  assert.ok(big.unallocated > 0);
  assert.match(big.note, /unallocated/);
  const strict = channels.allocateBudget(P, 80000, { ...channels.DEFAULTS, hurdle: 1000 });
  assert.ok(strict.unallocated >= 80000 - strict.rows.reduce((a, r) => a + r.bounds[0], 0) - 1);
  assert.ok(V2.channels.costOfScaling.incrementalSpend >= 0);
});

// ── Playbooks ──
test('playbooks: lifecycle transitions', () => {
  assert.equal(playbooks.canTransition('test', 'measure').ok, true);
  assert.equal(playbooks.canTransition('idea', 'scale').ok, false);
  assert.equal(playbooks.canTransition('monitor', 'test').ok, true);
  assert.equal(playbooks.canTransition('build', 'retire').ok, true);
  assert.equal(playbooks.canTransition('retire', 'test').ok, false);
});

test('playbooks: results recomputed from linked data (not stored) and criteria evaluated', () => {
  const pb = V2.playbooks.playbooks.find((p) => p.id === 'PB-01');
  assert.equal(pb.results.metrics.cac.value, computeKpis(D, { campaign_id: pb.linked_campaigns, funnel: 'client' }).kpis.cac.value);
  assert.ok(D.playbooks.every((p) => !('results' in p)));
  assert.ok(pb.criteria.every((c) => ['met', 'not_met', 'not_measurable'].includes(c.status)));
  assert.equal(V2.playbooks.playbooks.find((p) => p.id === 'PB-07').results.reason.length > 10, true);
});

test('playbooks: duplicate to a new market creates a draft with adaptations; blocked without sales capacity', () => {
  const pb = D.playbooks.find((p) => p.id === 'PB-02');
  const d = playbooks.duplicate(D, pb, 'DE');
  assert.equal(d.ok, true);
  assert.equal(d.draft.lifecycle_stage, 'hypothesis');
  assert.equal(d.draft.parent_id, 'PB-02');
  assert.equal(d.autoApply, false);
  assert.ok(d.adaptations.some((a) => /Betriebsrat/.test(a)));
  assert.equal(playbooks.duplicate(D, pb, 'FR').ok, false);
  assert.equal(playbooks.transferScore(D, pb, 'PL').level, 'blocked');
  const parts = playbooks.transferScore(D, pb, 'BE').parts;
  assert.ok(['commercial_maturity', 'data_availability', 'operational_capacity'].every((f) => parts.some((p) => p.factor === f)));
  assert.ok(Math.abs(parts.reduce((a, p) => a + p.weight, 0) - 1) < 1e-9);
});

// ── Workforce ──
test('workforce: 10 identities, every V1 agent mapped, every referenced skill/workflow exists, none claims a connection', () => {
  assert.equal(workforce.IDENTITIES.length, 10);
  assert.deepEqual(workforce.coverage().unmapped, []);
  for (const i of workforce.IDENTITIES) {
    assert.equal(i.connected, false);
    for (const a of i.v1Agents) assert.ok(fs.existsSync(path.join(ROOT, 'agents', a, 'SKILL.md')), a);
    for (const w of i.workflows.filter((x) => x.endsWith('.json'))) assert.ok(fs.existsSync(path.join(ROOT, 'workflows', w)), w);
  }
});

test('workforce: a local mission really runs the engine and makes zero external calls', () => {
  let t = 0;
  const r = workforce.runLocalMission(D, 'hunter', () => (t += 5));
  assert.equal(r.ok, true);
  assert.equal(r.externalCalls, 0);
  assert.ok(r.steps.some((s) => /RUBICON/.test(s.label)));
  assert.ok(r.steps.every((s) => s.ms > 0));
  assert.equal(workforce.runLocalMission(D, 'nobody').ok, false);
});

test('workforce: mission control history is flagged synthetic and costs match the ledger', () => {
  const mc = V2.workforce.missionControl;
  assert.equal(mc.synthetic, true);
  assert.ok(D.agentRuns.every((r) => r.synthetic === true));
  const agentLedger = D.costLedger.filter((l) => l.category === 'ai_agent_executions').reduce((a, l) => a + l.total_eur, 0);
  assert.ok(Math.abs(agentLedger - D.agentRuns.reduce((a, r) => a + r.cost_eur, 0)) < 0.05);
});

// ── Executive / content / stack ──
test('executive: KPIs reuse engine values and every KPI has a drill-down target', () => {
  const k = Object.fromEntries(V2.executive.kpis.map((x) => [x.id, x]));
  assert.equal(k.media_cac.value, V1.audit.company.client.cac.value);
  assert.equal(k.new_clients.value, V1.audit.company.client.customers.value);
  assert.ok(V2.executive.kpis.every((x) => x.drill && x.drill.view));
  assert.ok(V2.executive.risks.length > 0 && V2.executive.risks[0].severity === 'critical');
  assert.match(V2.executiveReport, /SIMULATED DATA/);
});

test('approvals and coverage matrix', () => {
  assert.ok(V2.approvals.length > 5 && V2.approvals.every((a) => a.status === 'pending'));
  assert.ok(V2.approvals.some((a) => a.type === 'outbound_pilot'));
  assert.ok(V2.coverage.rows.length >= 8 && V2.coverage.rows.every((r) => r.views.length && r.evidence));
});

test('content reconciles with the V1 SEO campaign; stack flags redundancy and external ownership', () => {
  assert.equal(V2.content.reconciliation.contentLeads, V2.content.reconciliation.seoCampaignLeads);
  assert.ok(V2.stack.redundancies.some((r) => r.function === 'data_sourcing'));
  assert.ok(V2.stack.tools.some((t) => t.unproven));
  assert.ok(V2.executive.risks.some((r) => /owned by freelancer/.test(r.title)));
});

test('company name is fictional and flagged everywhere it is defined', () => {
  assert.match(D.meta.company.name, /QUORVELL.*fictional/);
  assert.match(D.meta.company.description, /not the hiring company/);
});

test('outbound simulator: binding constraint moves as capacity is added; sales capacity caps opportunities', () => {
  const a = outbound.simulate(D, { mailboxes: 2 });
  assert.equal(a.marketingBinding, 'Mailbox sending capacity');
  const b = outbound.simulate(D, { mailboxes: 40, providerQuota: 1000 });
  assert.equal(b.marketingBinding, 'Data provider quota');
  assert.ok(b.contacts > a.contacts);
  const c = outbound.simulate(D, { mailboxes: 60, providerQuota: 20000, agentDraftsPerMonth: 20000, extraSalesReps: 0 });
  assert.equal(c.binding, 'Sales capacity (FR)');
  assert.ok(c.opportunities <= c.salesHeadroom + 1e-9);
  assert.ok(outbound.simulate(D, { mailboxes: 60, providerQuota: 20000, agentDraftsPerMonth: 20000, extraSalesReps: 2 }).opportunities > c.opportunities);
  assert.ok(a.costPerOpportunity > 0);
});
