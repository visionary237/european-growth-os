/* Test helpers: tiny hand-built datasets with known answers. */
'use strict';

const MONTHS = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];

function base() {
  return {
    meta: { asOf: '2026-07-01', simulated: true, handover: { paid_support_until: '2026-07-11' } },
    countries: [
      { id: 'AA', name: 'Alpha', currency: 'EUR', languages: ['fr'], active: true, entry_status: 'mature', sales_reps: 10, sql_capacity_per_rep_month: 100, demand_index: 80, competition_index: 50, cpc_index: 100, digital_maturity_index: 70, regulatory_complexity_index: 50 },
      { id: 'BB', name: 'Beta', currency: 'EUR', languages: ['fr'], active: true, entry_status: 'mature', sales_reps: 0.01, sql_capacity_per_rep_month: 100, demand_index: 78, competition_index: 52, cpc_index: 95, digital_maturity_index: 72, regulatory_complexity_index: 52 },
      { id: 'CC', name: 'Gamma', currency: 'PLN', languages: ['pl'], active: false, entry_status: 'candidate', sales_reps: 0, sql_capacity_per_rep_month: 14, demand_index: 70, competition_index: 40, cpc_index: 50, digital_maturity_index: 60, regulatory_complexity_index: 60 },
    ],
    businessUnits: [{ id: 'bu', name: 'Unit', gross_margin_rate: 0.2, target_cac_eur: 1000, target_payback_months: 6, target_cost_per_placement_eur: 100, monthly_churn_assumption: null, funnels: ['client', 'candidate'] }],
    channels: [
      { id: 'search', name: 'Search', type: 'paid', funnels: ['client', 'candidate'], min_test_budget_eur: 500, has_impressions: true },
      { id: 'seo', name: 'SEO', type: 'owned', funnels: ['client'], min_test_budget_eur: 500, has_impressions: false },
    ],
    audiences: [], campaigns: [], performance: [], leads: [], opportunities: [], customers: [], revenue: [], marketingCosts: [], budgets: [], experiments: [], growthDecisions: [], marketingAssets: [], events: [],
  };
}

/** Add a campaign whose monthly leads follow leads = a·spend^b exactly; customers = round(leads·l2c). */
function addCampaign(D, { id, country = 'AA', channel = 'search', funnel = 'client', spends, a, b, l2c = 0.1, sqlRate = 0.4, months = MONTHS, impressions = true }) {
  D.campaigns.push({ id, name: id, country, business_unit: 'bu', channel, funnel, audience_id: null, start_month: months[0], status: 'active', objective: 'x', managed_by: 'company' });
  spends.forEach((s, i) => {
    const leads = Math.round(a * Math.pow(s, b));
    const customers = Math.round(leads * l2c);
    D.performance.push({ campaign_id: id, month: months[i], country, business_unit: 'bu', channel, funnel, spend_eur: s, impressions: impressions ? s * 100 : null, clicks: impressions ? s : null, leads, mqls: Math.round(leads * 0.5), sqls: Math.round(leads * sqlRate), opportunities: funnel === 'client' ? Math.round(leads * sqlRate) : null, pipeline_eur: funnel === 'client' ? 1000 : null, customers });
  });
  return D;
}

module.exports = { base, addCampaign, MONTHS };
