'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../engine/scale.cjs');
const { base, addCampaign } = require('./helpers.cjs');

const VARIED = [10000, 14000, 18000, 22000, 26000, 30000];
// a such that average CAC ≈ cac at the reference spend (20 000 €/month): leads = a·s^b, customers = leads·l2c
const aFor = (cac, b, l2c = 0.1, ref = 20000) => (ref / (cac * l2c)) / Math.pow(ref, b);
const decide = (D, id) => S.decisions(D).decisions.find((d) => d.campaign_id === id);

test('SCALE: average and marginal CAC within target, capacity available', () => {
  // CAC ≈ 500 (target 1000), marginal = avg/0.8 ≈ 625
  const D = addCampaign(base(), { id: 'GOOD', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  const d = decide(D, 'GOOD');
  assert.equal(d.decision, 'SCALE', JSON.stringify(d.reasons));
  assert.equal(d.autoApply, false);
  assert.equal(d.status, 'proposal_requires_approval');
});

test('OPTIMIZE: good average but saturated margin (low elasticity)', () => {
  const D = addCampaign(base(), { id: 'SAT', spends: VARIED, a: aFor(500, 0.3), b: 0.3, l2c: 0.1 });
  const d = decide(D, 'SAT');
  assert.equal(d.decision, 'OPTIMIZE');
  assert.ok(d.reasons.some((r) => r.code === 'marginal_above_target'));
  assert.ok(d.evidence.marginalCost > d.evidence.avgCost);
});

test('OPTIMIZE: average above target within the 1.5× band', () => {
  // CAC ≈ 1250 (1.25× target)
  const D = addCampaign(base(), { id: 'MID', spends: VARIED, a: aFor(1250, 0.9), b: 0.9, l2c: 0.1 });
  assert.equal(decide(D, 'MID').decision, 'OPTIMIZE');
});

test('STOP: far above target with marginal also above target', () => {
  const D = addCampaign(base(), { id: 'BAD', spends: VARIED, a: aFor(3000, 0.9), b: 0.9, l2c: 0.1 });
  const d = decide(D, 'BAD');
  assert.equal(d.decision, 'STOP', JSON.stringify(d.evidence));
});

test('launch-phase protection: a launch market is optimised, not stopped, on CAC alone', () => {
  const D = addCampaign(base(), { id: 'BAD', spends: VARIED, a: aFor(3000, 0.9), b: 0.9, l2c: 0.1 });
  D.countries[0].entry_status = 'launch';
  const d = decide(D, 'BAD');
  assert.equal(d.decision, 'OPTIMIZE');
  assert.ok(d.reasons.some((r) => r.code === 'launch_phase_protection'));
});

test('TEST: insufficient sample; STOP: expensive without evidence', () => {
  const D = addCampaign(base(), { id: 'YOUNG', spends: [10000, 10000, 12000], a: aFor(500, 0.8), b: 0.8, l2c: 0.1, months: ['2026-04', '2026-05', '2026-06'] });
  assert.equal(decide(D, 'YOUNG').decision, 'TEST');
  const E = addCampaign(base(), { id: 'BURN', spends: VARIED, a: 40 / Math.pow(20000, 0.8), b: 0.8, l2c: 0.01 });
  const e = decide(E, 'BURN');
  assert.equal(e.decision, 'STOP');
  assert.equal(e.reasons[0].code, 'expensive_without_evidence');
});

test('TEST: good average but flat budget → step-test required (no marginal estimate)', () => {
  const D = addCampaign(base(), { id: 'FLAT', spends: [20000, 20000, 20000, 20000, 20000, 20000], a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  const d = decide(D, 'FLAT');
  assert.equal(d.decision, 'TEST');
  assert.ok(d.reasons.some((r) => r.code === 'no_spend_variation'));
});

test('HOLD: sales capacity constrained blocks scaling', () => {
  const D = addCampaign(base(), { id: 'GOOD', country: 'BB', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  const d = decide(D, 'GOOD');
  assert.equal(d.decision, 'HOLD');
  assert.ok(d.reasons.some((r) => r.code === 'sales_capacity_constrained'));
});

test('HOLD: no target defined', () => {
  const D = addCampaign(base(), { id: 'GOOD', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  D.businessUnits[0].target_cac_eur = null;
  assert.equal(decide(D, 'GOOD').decision, 'HOLD');
});

test('optimizer: respects bounds, budget, STOP=0, never auto-applies', () => {
  let D = addCampaign(base(), { id: 'GOOD', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  D = addCampaign(D, { id: 'BAD', spends: VARIED, a: aFor(3000, 0.9), b: 0.9, l2c: 0.1 });
  D = addCampaign(D, { id: 'SAT', spends: VARIED, a: aFor(500, 0.3), b: 0.3, l2c: 0.1 });
  const { decisions } = S.decisions(D);
  const o = S.optimize(D, decisions, 'client', 100000);
  assert.equal(o.autoApply, false);
  assert.ok(o.totals.proposedSpend <= 100000);
  for (const r of o.rows) { assert.ok(r.proposedMonthly >= r.bounds[0] - 1 && r.proposedMonthly <= r.bounds[1] + 1, r.campaign_id); }
  assert.equal(o.rows.find((r) => r.campaign_id === 'BAD').proposedMonthly, 0);
  assert.ok(o.rows.find((r) => r.campaign_id === 'GOOD').proposedMonthly > o.rows.find((r) => r.campaign_id === 'GOOD').currentMonthly);
  assert.ok(o.rows.find((r) => r.campaign_id === 'SAT').proposedMonthly <= o.rows.find((r) => r.campaign_id === 'SAT').currentMonthly);
  assert.equal(o.explorationReserve, 10000);
});

test('optimizer: sales capacity caps the increment', () => {
  const D = addCampaign(base(), { id: 'GOOD', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  D.countries[0].sales_reps = 1.6; // 160 SQL/month vs current load ≈ 0.4 × 520 leads
  const { decisions } = S.decisions(D);
  const o = S.optimize(D, decisions, 'client', 1000000);
  const cap = o.capacityAfter.find((c) => c.country === 'AA');
  assert.ok(cap.projectedSqlPerMonth <= cap.capacity + 1e-9 || o.rows[0].delta === 0);
});

test('scenarios: budget levels are ordered and labelled with assumptions', () => {
  const D = addCampaign(base(), { id: 'GOOD', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  const sc = S.scenarios(D, S.decisions(D).decisions, 'client');
  assert.deepEqual(sc.map((s) => s.scenario), ['conservative', 'base', 'growth', 'growth_plus_capacity']);
  assert.ok(sc[0].monthlyBudget < sc[1].monthlyBudget && sc[1].monthlyBudget < sc[2].monthlyBudget);
  assert.ok(sc[3].projectedResults >= sc[2].projectedResults);
});

test('transferability: blocked without sales capacity, adaptations listed, existing markets skipped', () => {
  let D = addCampaign(base(), { id: 'GOOD', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  D = addCampaign(D, { id: 'BB-RUN', country: 'BB', spends: VARIED, a: aFor(500, 0.8), b: 0.8, l2c: 0.1 });
  const t = S.transferability(D, S.decisions(D).decisions);
  const cc = t.find((x) => x.targetCountry === 'CC');
  assert.equal(cc.level, 'blocked');
  assert.ok(cc.adaptations.some((a) => /PLN/.test(a)));
  assert.ok(cc.adaptations.some((a) => /Native PL/.test(a)));
  assert.ok(!t.some((x) => x.targetCountry === 'BB'), 'channel already running in BB: judged on its own data');
  const sum = cc.parts.reduce((s, p) => s + p.weight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('capacity: utilisation = SQL load / (reps × capacity per rep)', () => {
  const D = addCampaign(base(), { id: 'GOOD', spends: [1000, 1000, 1000, 1000, 1000, 1000], a: 1, b: 1, l2c: 0.1, sqlRate: 0.5 });
  const c = S.capacity(D).find((x) => x.country === 'AA');
  assert.equal(c.sqlLoadPerMonth, 500);
  assert.equal(c.sqlCapacityPerMonth, 1000);
  assert.equal(c.utilization, 0.5);
  assert.equal(S.capacity(D).find((x) => x.country === 'CC').status, 'no_sales_capacity');
});
