'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeKpis, attribution } = require('../engine/kpi.cjs');
const { ratio } = require('../engine/util.cjs');
const { base } = require('./helpers.cjs');

// One campaign, two months, every number chosen so each KPI has an exact known value.
function tiny() {
  const D = base();
  D.campaigns.push({ id: 'C1', name: 'C1', country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', audience_id: null, start_month: '2026-01', status: 'active', objective: 'x', managed_by: 'company' });
  D.performance.push(
    { campaign_id: 'C1', month: '2026-01', country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', spend_eur: 1000, impressions: 100000, clicks: 2000, leads: 50, mqls: 25, sqls: 10, opportunities: 10, pipeline_eur: 50000, customers: 2 },
    { campaign_id: 'C1', month: '2026-02', country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', spend_eur: 3000, impressions: 300000, clicks: 3000, leads: 150, mqls: 75, sqls: 30, opportunities: 30, pipeline_eur: 150000, customers: 6 });
  for (let i = 1; i <= 8; i++) D.customers.push({ id: `K${i}`, label: `K${i}`, opportunity_id: `O${i}`, lead_id: `L${i}`, country: 'AA', business_unit: 'bu', acquired_month: '2026-02', source_campaign_id: 'C1', first_touch_campaign_id: 'C1', touches: ['C1'], expected_monthly_gross_margin_eur: 500, churned_month: null });
  // 8 customers × 2 months of revenue 2500 / GM 500 → revenue 40000, GM 8000, 16 customer-months
  for (const c of D.customers) for (const m of ['2026-02', '2026-03']) D.revenue.push({ customer_id: c.id, month: m, country: 'AA', business_unit: 'bu', revenue_eur: 2500, gross_margin_eur: 500 });
  D.marketingCosts.push({ id: 'OH1', month: '2026-01', category: 'martech', campaign_id: null, country: null, business_unit: null, funnel: null, amount_eur: 400, vendor_type: 'software' });
  D.budgets.push({ id: 'B1', month: '2026-01', campaign_id: 'C1', country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', planned_budget_eur: 1000, forecast_leads: 40, forecast_customers: 2, status: 'executed' },
    { id: 'B2', month: '2026-02', campaign_id: 'C1', country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', planned_budget_eur: 4000, forecast_leads: 160, forecast_customers: 8, status: 'executed' });
  D.opportunities.push({ id: 'O99', lead_id: 'L99', campaign_id: 'C1', country: 'AA', business_unit: 'bu', created_month: '2026-02', amount_eur: 7000, stage: 'open', close_month: null });
  return D;
}

test('media KPIs: CPM, CPC, CTR', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.cpm.value, 10);          // 4000 / 400000 × 1000
  assert.equal(K.cpc.value, 0.8);         // 4000 / 5000
  assert.equal(K.ctr.value, 0.0125);      // 5000 / 400000
});

test('funnel KPIs: CPL, CPQL, Lead→MQL, MQL→SQL, SQL→customer, CAC', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.cpl.value, 20);           // 4000 / 200
  assert.equal(K.cpql.value, 40);          // 4000 / 100
  assert.equal(K.lead_to_mql.value, 0.5);
  assert.equal(K.mql_to_sql.value, 0.4);
  assert.equal(K.sql_to_customer.value, 0.2);
  assert.equal(K.cac.value, 500);          // 4000 / 8
});

test('fully loaded CAC allocates overhead by spend share (single campaign = 100%)', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.fully_loaded_cost.value, 4400);
  assert.equal(K.cac_fully_loaded.value, 550);
});

test('ROAS, marketing ROI, contribution margin (observed)', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.roas.value, 10);                     // 40000 / 4000
  assert.equal(K.contribution_margin.value, 3600);    // 8000 − 4400
  assert.equal(K.marketing_roi.value, 0.8182);        // 3600 / 4400
});

test('payback = fully loaded CAC / avg monthly GM per customer', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.avg_monthly_gm.value, 500);
  assert.equal(K.payback_months.value, 1.1);          // 550 / 500
});

test('LTV is null with an explanation when churn observations are insufficient', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.ltv.value, null);
  assert.equal(K.ltv.reason.code, 'insufficient_churn_observations');
  assert.match(K.ltv.reason.explanation, /0 churn event/);
  assert.equal(K.ltv_cac.value, null);
  assert.equal(K.ltv_cac.reason.code, 'ltv_unavailable');
});

test('LTV and LTV/CAC with enough churn: avg GM / monthly churn', () => {
  const D = tiny();
  D.customers.slice(0, 5).forEach((c) => { c.churned_month = '2026-04'; });
  const K = computeKpis(D, { campaign_id: 'C1' }).kpis;
  // churn = 5 / 16 customer-months = 0.3125 → LTV = 500 / 0.3125 = 1600
  assert.equal(K.ltv.value, 1600);
  assert.equal(K.ltv_cac.value, 2.91);                // 1600 / 550
});

test('pipeline, open pipeline, budget consumption, forecast vs actual', () => {
  const K = computeKpis(tiny(), { campaign_id: 'C1' }).kpis;
  assert.equal(K.pipeline_generated.value, 200000);
  assert.equal(K.open_pipeline.value, 7000);
  assert.equal(K.budget_consumption.value, 0.8);      // 4000 / 5000
  assert.equal(K.forecast_vs_actual_leads.value, 1);  // 200 / 200
  assert.equal(K.forecast_vs_actual_customers.value, 0.8);
});

test('impossible divisions return null + reason, never 0 or Infinity', () => {
  const D = tiny();
  D.performance.forEach((r) => { r.customers = 0; r.leads = 0; r.mqls = 0; r.sqls = 0; });
  const K = computeKpis(D, { campaign_id: 'C1' }).kpis;
  for (const id of ['cpl', 'cpql', 'lead_to_mql', 'cac', 'cac_fully_loaded']) {
    assert.equal(K[id].value, null, id);
    assert.equal(K[id].status, 'null');
    assert.equal(K[id].reason.code, 'division_by_zero', id);
    assert.ok(K[id].reason.explanation.length > 10);
  }
  assert.equal(ratio('x', 'x', 'u', 'f', null, 3).reason.code, 'missing_numerator');
  assert.equal(ratio('x', 'x', 'u', 'f', 3, undefined).reason.code, 'missing_denominator');
});

test('missing impressions: ratio on complete rows only, flagged partial with coverage', () => {
  const D = tiny();
  D.performance[0].impressions = null;
  const K = computeKpis(D, { campaign_id: 'C1' }).kpis;
  assert.equal(K.cpm.value, 10);   // 3000 / 300000 × 1000
  assert.equal(K.cpm.status, 'partial');
  assert.equal(K.cpm.coverage, 0.5);
  assert.match(K.cpm.warning, /missing for 1 of 2/);
});

test('owned channel without impressions: CPM/CPC/CTR not applicable', () => {
  const D = tiny();
  D.performance.forEach((r) => { r.channel = 'seo'; r.impressions = null; r.clicks = null; });
  const K = computeKpis(D, { campaign_id: 'C1' }).kpis;
  assert.equal(K.cpm.reason.code, 'not_applicable');
  assert.equal(K.cpc.value, null);
});

test('candidate funnel: cost per placement, revenue KPIs not applicable', () => {
  const D = tiny();
  D.campaigns[0].funnel = 'candidate';
  D.performance.forEach((r) => { r.funnel = 'candidate'; });
  const K = computeKpis(D, { campaign_id: 'C1', funnel: 'candidate' }).kpis;
  assert.equal(K.cost_per_placement.value, 500);
  assert.equal(K.roas.reason.code, 'not_applicable_candidate_funnel');
  assert.equal(K.cac.reason.code, 'not_applicable_candidate_funnel');
});

test('marginal CAC from response curve; null when spend never varied', () => {
  const D = base();
  // leads = 2·spend^0.5 → marginal CPL at x = 1/(2·0.5·x^-0.5) = √x
  [1000, 2000, 4000, 8000].forEach((s, i) => {
    D.performance.push({ campaign_id: 'M', month: `2026-0${i + 1}`, country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', spend_eur: s, impressions: 1, clicks: 1, leads: 2 * Math.sqrt(s), mqls: 1, sqls: 1, opportunities: 1, pipeline_eur: 1, customers: 2 * Math.sqrt(s) * 0.1 });
  });
  D.campaigns.push({ id: 'M', name: 'M', country: 'AA', business_unit: 'bu', channel: 'search', funnel: 'client', audience_id: null, start_month: '2026-01', status: 'active', objective: 'x', managed_by: 'company' });
  const r = computeKpis(D, { campaign_id: 'M' });
  assert.equal(r.curve.elasticity, 0.5);
  const x = (2000 + 4000 + 8000) / 3;
  assert.ok(Math.abs(r.kpis.marginal_cac.value - Math.sqrt(x) / 0.1) < 0.5);
  D.performance.forEach((p) => { p.spend_eur = 1000; });
  assert.equal(computeKpis(D, { campaign_id: 'M' }).kpis.marginal_cac.reason.code, 'no_spend_variation');
});

test('attribution: last, first and linear touch conserve total revenue', () => {
  const D = tiny();
  D.campaigns.push({ ...D.campaigns[0], id: 'C2' });
  D.customers[0].touches = ['C2', 'C1'];
  const A = attribution(D);
  const tot = (m) => A.byCampaign.reduce((s, r) => s + r[m], 0);
  assert.equal(tot('last_touch'), 40000);
  assert.equal(tot('first_touch'), 40000);
  assert.equal(Math.round(tot('linear')), 40000);
  assert.equal(A.byCampaign.find((r) => r.campaign_id === 'C2').first_touch, 5000);
  assert.equal(A.byCampaign.find((r) => r.campaign_id === 'C2').linear, 2500);
});
