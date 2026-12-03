#!/usr/bin/env node
/*
 * Deterministic fixture generator — European Growth OS.
 *
 * Produces SYNTHETIC data for a FICTIONAL company (QUORVELL People Cloud, B2B HR & payroll SaaS for SMEs).
 * Every number below is invented for demonstration and must never be presented
 * as a commercial result.
 *
 *   node scripts/generate-fixtures.cjs        → fixtures/fixture.json + fixtures/csv/*.csv
 *
 * Same seed → byte-identical output (tested).
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const { buildV2 } = require('./generate-v2.cjs');
const SEED = 20261202;

// ── deterministic PRNG (mulberry32) ──
function prng(seed) {
  let a = seed >>> 0;
  const next = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = next(); while (v === 0) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const binom = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (next() < p) k++; return k; };
  const pick = (arr) => arr[Math.floor(next() * arr.length)];
  return { next, gauss, binom, pick };
}

const MONTHS = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const SEASON = [0.85, 0.95, 1.0, 1.05, 1.05, 1.1, 1.05, 0.8, 0.85, 1.1, 1.1, 1.0]; // demand seasonality (synthetic)

function build(seed = SEED) {
  const R = prng(seed);
  const r2 = (x) => Math.round(x * 100) / 100;

  const company = {
    id: 'quorvell', name: 'QUORVELL People Cloud (fictional)', hq: 'FR', sector: 'B2B SaaS · HR & payroll software for SMEs (50–500 employees)',
    description: 'Entirely fictional European B2B SaaS company (HR core, payroll and multi-entity plans for SMEs) used for demonstration only. Two acquisition motions: sales-led (demo request → opportunity → annual contract) and self-serve (free trial → activation → paid subscription). It is not the hiring company and not any real company. Working name, checked for obvious conflicts on 2026-12-03 (no software company of that name found; trademark search still recommended before publication).',
    simulated: true,
  };

  const countries = [
    { id: 'FR', name: 'France', currency: 'EUR', languages: ['fr'], active: true, entry_status: 'mature', sales_reps: 4, sql_capacity_per_rep_month: 14, demand_index: 82, competition_index: 78, cpc_index: 100, digital_maturity_index: 74, regulatory_complexity_index: 70, timezone: 'Europe/Paris' },
    { id: 'BE', name: 'Belgium', currency: 'EUR', languages: ['fr', 'nl'], active: true, entry_status: 'established', sales_reps: 1, sql_capacity_per_rep_month: 14, demand_index: 68, competition_index: 62, cpc_index: 92, digital_maturity_index: 76, regulatory_complexity_index: 66, timezone: 'Europe/Brussels' },
    { id: 'NL', name: 'Netherlands', currency: 'EUR', languages: ['nl', 'en'], active: true, entry_status: 'established', sales_reps: 1, sql_capacity_per_rep_month: 14, demand_index: 74, competition_index: 70, cpc_index: 104, digital_maturity_index: 88, regulatory_complexity_index: 58, timezone: 'Europe/Amsterdam' },
    { id: 'DE', name: 'Germany', currency: 'EUR', languages: ['de'], active: true, entry_status: 'launch', sales_reps: 1, sql_capacity_per_rep_month: 14, demand_index: 86, competition_index: 84, cpc_index: 118, digital_maturity_index: 72, regulatory_complexity_index: 80, timezone: 'Europe/Berlin' },
    { id: 'ES', name: 'Spain', currency: 'EUR', languages: ['es'], active: true, entry_status: 'test', sales_reps: 0.5, sql_capacity_per_rep_month: 14, demand_index: 64, competition_index: 60, cpc_index: 71, digital_maturity_index: 68, regulatory_complexity_index: 64, timezone: 'Europe/Madrid' },
    { id: 'IT', name: 'Italy', currency: 'EUR', languages: ['it'], active: false, entry_status: 'candidate', sales_reps: 0, sql_capacity_per_rep_month: 14, demand_index: 66, competition_index: 58, cpc_index: 76, digital_maturity_index: 62, regulatory_complexity_index: 72, timezone: 'Europe/Rome' },
    { id: 'PL', name: 'Poland', currency: 'PLN', languages: ['pl'], active: false, entry_status: 'candidate', sales_reps: 0, sql_capacity_per_rep_month: 14, demand_index: 70, competition_index: 52, cpc_index: 48, digital_maturity_index: 66, regulatory_complexity_index: 62, timezone: 'Europe/Warsaw' },
  ];
  for (const c of countries) c.indices_note = 'Synthetic indices (0–100) for demonstration. Replace with sourced market data in replay/live mode.';

  const businessUnits = [
    { id: 'core', name: 'HR Core suite', primary: true, gross_margin_rate: 0.80, target_cac_eur: 3000, target_payback_months: 6, target_cost_per_placement_eur: 150, monthly_churn_assumption: null, funnels: ['client', 'candidate'] },
    { id: 'pay', name: 'Payroll module', gross_margin_rate: 0.72, target_cac_eur: 2500, target_payback_months: 6, target_cost_per_placement_eur: 400, monthly_churn_assumption: null, funnels: ['client', 'candidate'] },
    { id: 'multi', name: 'Multi-entity plan (mid-market)', gross_margin_rate: 0.78, target_cac_eur: 3500, target_payback_months: 9, target_cost_per_placement_eur: null, monthly_churn_assumption: null, funnels: ['client'] },
  ];

  const channels = [
    { id: 'google_search', name: 'Google Search', type: 'paid', funnels: ['client', 'candidate'], min_test_budget_eur: 1500, has_impressions: true },
    { id: 'linkedin_ads', name: 'LinkedIn Ads', type: 'paid', funnels: ['client', 'candidate'], min_test_budget_eur: 2000, has_impressions: true },
    { id: 'meta_ads', name: 'Meta Ads', type: 'paid', funnels: ['client', 'candidate'], min_test_budget_eur: 1000, has_impressions: true },
    { id: 'review_sites', name: 'Software review sites & marketplaces', type: 'paid', funnels: ['candidate'], min_test_budget_eur: 1000, has_impressions: true },
    { id: 'seo', name: 'SEO & content', type: 'owned', funnels: ['client', 'candidate'], min_test_budget_eur: 1500, has_impressions: false },
    { id: 'outbound', name: 'Outbound (RUBICON lane)', type: 'owned', funnels: ['client'], min_test_budget_eur: 800, has_impressions: false },
    { id: 'events', name: 'Events & webinars', type: 'earned', funnels: ['client', 'candidate'], min_test_budget_eur: 2000, has_impressions: false },
    { id: 'referral', name: 'Referral', type: 'earned', funnels: ['client', 'candidate'], min_test_budget_eur: 0, has_impressions: false },
  ];

  // Campaign generator parameters (synthetic response curves: leads = leadsRef × (spend/spendRef)^b)
  // ramp: optional [from, to] spend multipliers across the active months.
  const C = (id, name, country, bu, channel, funnel, audience, start, spendRef, leadsRef, b, conv, gm, opts = {}) =>
    ({ id, name, country, bu, channel, funnel, audience_id: audience, start, spendRef, leadsRef, b, conv, gm, ...opts });
  const P = [
    C('FR-GS-CORE-SL', 'Google Search · HR software · FR demo requests', 'FR', 'core', 'google_search', 'client', 'AUD-FR-HRSW', 0, 9000, 70, 0.72, [0.55, 0.45, 0.30], 1100, { ctr: 0.052, lpcvr: 0.062 }),
    C('FR-LI-CORE-SL', 'LinkedIn Ads · HR directors · FR', 'FR', 'core', 'linkedin_ads', 'client', 'AUD-FR-HRD', 0, 7000, 30, 0.34, [0.65, 0.50, 0.32], 1250, { ctr: 0.0065, lpcvr: 0.11, ramp: [0.55, 1.65] }),
    C('FR-LI-PAY-SL', 'LinkedIn Ads · Finance & payroll managers · FR', 'FR', 'pay', 'linkedin_ads', 'client', 'AUD-FR-FIN', 0, 4000, 18, 0.6, [0.60, 0.50, 0.35], 1500, { ctr: 0.0058, lpcvr: 0.10 }),
    C('FR-META-CORE-SL', 'Meta Ads · SME owners · FR demo requests', 'FR', 'core', 'meta_ads', 'client', 'AUD-FR-SME', 0, 3000, 22, 0.55, [0.35, 0.28, 0.16], 650, { ctr: 0.011, lpcvr: 0.045 }),
    C('FR-GS-MULTI-SL', 'Google Search · Multi-entity HR · FR', 'FR', 'multi', 'google_search', 'client', 'AUD-FR-MULTI', 0, 4000, 30, 0.7, [0.50, 0.45, 0.30], 1150, { ctr: 0.048, lpcvr: 0.058 }),
    C('FR-SEO-ALL-SL', 'SEO content hub · FR sales-led', 'FR', 'core', 'seo', 'client', null, 0, 2500, 35, 0.6, [0.45, 0.40, 0.28], 1000, { fixedSpend: true }),
    C('FR-OUT-MULTI-SL', 'Outbound · Multi-site SMEs · FR (RUBICON lane)', 'FR', 'multi', 'outbound', 'client', 'AUD-FR-MULTI', 3, 1200, 12, 0.5, [0.70, 0.55, 0.30], 1200, {}),
    C('FR-RV-CORE-SS', 'Review sites · HR software category · FR trials', 'FR', 'core', 'review_sites', 'candidate', 'AUD-FR-REV', 0, 6000, 900, 0.8, [0.35, 0.40, 0.45], 0, { ctr: 0.021, lpcvr: 0.16 }),
    C('FR-META-CORE-SS', 'Meta Ads · Small-business founders · FR trials', 'FR', 'core', 'meta_ads', 'candidate', 'AUD-FR-SMB', 0, 3500, 700, 0.6, [0.25, 0.35, 0.40], 0, { ctr: 0.014, lpcvr: 0.12 }),
    C('FR-GS-PAY-SS', 'Google Search · Payroll software · FR trials', 'FR', 'pay', 'google_search', 'candidate', 'AUD-FR-PAY', 0, 2000, 120, 0.7, [0.40, 0.45, 0.30], 0, { ctr: 0.041, lpcvr: 0.09 }),
    C('BE-GS-CORE-SL', 'Google Search · HR software · BE demo requests', 'BE', 'core', 'google_search', 'client', 'AUD-BE-HRSW', 0, 3500, 26, 0.80, [0.55, 0.45, 0.30], 1050, { ctr: 0.055, lpcvr: 0.065 }),
    C('BE-LI-CORE-SL', 'LinkedIn Ads · HR directors · BE', 'BE', 'core', 'linkedin_ads', 'client', 'AUD-BE-HRD', 0, 2500, 10, 0.55, [0.60, 0.45, 0.28], 1150, { ctr: 0.006, lpcvr: 0.10 }),
    C('BE-META-CORE-SS', 'Meta Ads · Small-business founders · BE trials', 'BE', 'core', 'meta_ads', 'candidate', 'AUD-BE-SMB', 0, 2000, 380, 0.7, [0.27, 0.35, 0.40], 0, { ctr: 0.013, lpcvr: 0.12, missingImpressions: ['2026-02', '2026-03', '2026-04'] }),
    C('BE-RV-CORE-SS', 'Review sites · HR software category · BE trials', 'BE', 'core', 'review_sites', 'candidate', 'AUD-BE-REV', 0, 2500, 420, 0.75, [0.33, 0.40, 0.45], 0, { ctr: 0.02, lpcvr: 0.15 }),
    C('NL-GS-CORE-SL', 'Google Search · HR software · NL demo requests', 'NL', 'core', 'google_search', 'client', 'AUD-NL-HRSW', 0, 4000, 28, 0.82, [0.55, 0.45, 0.32], 1200, { ctr: 0.05, lpcvr: 0.06 }),
    C('NL-LI-PAY-SL', 'LinkedIn Ads · Finance & payroll managers · NL', 'NL', 'pay', 'linkedin_ads', 'client', 'AUD-NL-FIN', 0, 3000, 12, 0.6, [0.60, 0.48, 0.30], 1450, { ctr: 0.0062, lpcvr: 0.10 }),
    C('NL-RV-CORE-SS', 'Review sites · HR software category · NL trials', 'NL', 'core', 'review_sites', 'candidate', 'AUD-NL-REV', 0, 3000, 450, 0.75, [0.33, 0.40, 0.45], 0, { ctr: 0.02, lpcvr: 0.15 }),
    C('DE-GS-CORE-SL', 'Google Search · HR software · DE demo requests', 'DE', 'core', 'google_search', 'client', 'AUD-DE-HRSW', 6, 5000, 22, 0.7, [0.50, 0.40, 0.25], 1300, { ctr: 0.046, lpcvr: 0.05 }),
    C('DE-LI-CORE-SL', 'LinkedIn Ads · HR directors · DE', 'DE', 'core', 'linkedin_ads', 'client', 'AUD-DE-HRD', 6, 4000, 9, 0.5, [0.55, 0.40, 0.20], 1300, { ctr: 0.0055, lpcvr: 0.09 }),
    C('DE-RV-CORE-SS', 'Review sites · HR software category · DE trials', 'DE', 'core', 'review_sites', 'candidate', 'AUD-DE-REV', 6, 3500, 380, 0.7, [0.30, 0.38, 0.42], 0, { ctr: 0.019, lpcvr: 0.14 }),
    C('ES-GS-CORE-SL', 'Google Search · HR software · ES demo requests (test)', 'ES', 'core', 'google_search', 'client', 'AUD-ES-HRSW', 9, 2000, 14, 0.75, [0.55, 0.45, 0.30], 900, { ctr: 0.058, lpcvr: 0.07 }),
    C('ES-META-CORE-SS', 'Meta Ads · Small-business founders · ES trials (test)', 'ES', 'core', 'meta_ads', 'candidate', 'AUD-ES-SMB', 9, 1500, 420, 0.7, [0.28, 0.35, 0.40], 0, { ctr: 0.016, lpcvr: 0.14 }),
  ];

  // SaaS self-serve motion: trial sign-ups cost more than job applicants did, but convert better to paid.
  for (const p of P) if (p.funnel === 'candidate') { p.leadsRef = Math.round(p.leadsRef / 3); p.conv = p.conv.map((c, i) => Math.min(0.9, r2(c * [1.6, 1.4, 1.3][i]))); }

  const audiences = [
    ['AUD-FR-HRSW', 'HR & office managers searching for HR software · FR', 'FR', 'client', 'google_search', 'keyword', 'company'],
    ['AUD-FR-HRD', 'HR directors, SMEs 50–500 employees · FR', 'FR', 'client', 'linkedin_ads', 'matched_attributes', 'freelancer'],
    ['AUD-FR-FIN', 'Finance & payroll managers, SMEs · FR', 'FR', 'client', 'linkedin_ads', 'matched_attributes', 'freelancer'],
    ['AUD-FR-SME', 'SME owners, interest-based · FR', 'FR', 'client', 'meta_ads', 'interest', 'freelancer'],
    ['AUD-FR-MULTI', 'Multi-site & multi-entity SMEs (ops and HR leads) · FR', 'FR', 'client', 'google_search', 'keyword', 'company'],
    ['AUD-FR-REV', 'Review-site visitors, HR software category · FR', 'FR', 'candidate', 'review_sites', 'category_listing', 'company'],
    ['AUD-FR-SMB', 'Small-business founders (10–50 staff), interest-based · FR', 'FR', 'candidate', 'meta_ads', 'interest', 'freelancer'],
    ['AUD-FR-PAY', 'Payroll software searches (self-serve intent) · FR', 'FR', 'candidate', 'google_search', 'keyword', 'company'],
    ['AUD-BE-HRSW', 'HR software searches · BE', 'BE', 'client', 'google_search', 'keyword', 'company'],
    ['AUD-BE-HRD', 'HR directors · BE', 'BE', 'client', 'linkedin_ads', 'matched_attributes', 'freelancer'],
    ['AUD-BE-SMB', 'Small-business founders · BE', 'BE', 'candidate', 'meta_ads', 'interest', 'freelancer'],
    ['AUD-BE-REV', 'Review-site visitors, HR software category · BE', 'BE', 'candidate', 'review_sites', 'category_listing', 'company'],
    ['AUD-NL-HRSW', 'HR software searches · NL', 'NL', 'client', 'google_search', 'keyword', 'company'],
    ['AUD-NL-FIN', 'Finance & payroll managers · NL', 'NL', 'client', 'linkedin_ads', 'matched_attributes', 'freelancer'],
    ['AUD-NL-REV', 'Review-site visitors, HR software category · NL', 'NL', 'candidate', 'review_sites', 'category_listing', 'company'],
    ['AUD-DE-HRSW', 'HR software searches · DE', 'DE', 'client', 'google_search', 'keyword', 'company'],
    ['AUD-DE-HRD', 'HR directors · DE', 'DE', 'client', 'linkedin_ads', 'matched_attributes', 'company'],
    ['AUD-DE-REV', 'Review-site visitors, HR software category · DE', 'DE', 'candidate', 'review_sites', 'category_listing', 'company'],
    ['AUD-ES-HRSW', 'HR software searches · ES', 'ES', 'client', 'google_search', 'keyword', 'company'],
    ['AUD-ES-SMB', 'Small-business founders · ES', 'ES', 'candidate', 'meta_ads', 'interest', 'company'],
  ].map(([id, name, country, funnel, channel, targeting_type, owner_type]) => ({ id, name, country, funnel, channel, targeting_type, owner_type, documented: owner_type === 'company' }));

  const campaigns = P.map((p) => ({ id: p.id, name: p.name, country: p.country, business_unit: p.bu, channel: p.channel, funnel: p.funnel, audience_id: p.audience_id, start_month: MONTHS[p.start], status: 'active', objective: p.funnel === 'client' ? 'client_acquisition' : 'candidate_acquisition', managed_by: p.channel === 'outbound' ? 'company' : 'freelancer' }));

  const performance = [], leads = [], opportunities = [], customers = [], revenue = [], budgets = [];
  let leadN = 0, oppN = 0, custN = 0;
  const churnP = { core: 0.018, pay: 0.012, multi: 0.01 }; // monthly logo churn (synthetic SaaS SMB range)

  for (const p of P) {
    const active = MONTHS.length - p.start;
    for (let mi = p.start; mi < MONTHS.length; mi++) {
      const month = MONTHS[mi], k = mi - p.start;
      let mult;
      if (p.fixedSpend) mult = 1;
      else if (p.ramp) mult = p.ramp[0] + (p.ramp[1] - p.ramp[0]) * (active > 1 ? k / (active - 1) : 0) + 0.06 * R.gauss();
      else mult = 0.65 + 0.7 * R.next();
      const spend = Math.round(p.spendRef * Math.max(0.3, mult) / 10) * 10;
      const expected = p.leadsRef * Math.pow(spend / p.spendRef, p.b) * SEASON[mi];
      const nLeads = Math.max(0, Math.round(expected * (1 + 0.12 * R.gauss())));
      const hasImpr = !['seo', 'outbound'].includes(p.channel);
      const clicks = hasImpr ? Math.round(nLeads / (p.lpcvr * (1 + 0.08 * R.gauss()))) : null;
      let impressions = hasImpr ? Math.round(clicks / (p.ctr * (1 + 0.08 * R.gauss()))) : null;
      if (p.missingImpressions && p.missingImpressions.includes(month)) impressions = null;

      const row = { campaign_id: p.id, month, country: p.country, business_unit: p.bu, channel: p.channel, funnel: p.funnel, spend_eur: spend, impressions, clicks, leads: nLeads, mqls: 0, sqls: 0, opportunities: 0, pipeline_eur: 0, customers: 0 };

      if (p.funnel === 'candidate') {
        row.mqls = R.binom(nLeads, p.conv[0]); row.sqls = R.binom(row.mqls, p.conv[1]); row.customers = R.binom(row.sqls, p.conv[2]);
        row.opportunities = null; row.pipeline_eur = null;
      } else {
        for (let i = 0; i < nLeads; i++) {
          leadN++;
          const id = `L-${String(leadN).padStart(5, '0')}`;
          const sameCountry = P.filter((q) => q.country === p.country && q.funnel === 'client' && q.start <= mi && q.id !== p.id);
          const touches = [];
          if (sameCountry.length && R.next() < 0.45) touches.push(R.pick(sameCountry).id);
          if (sameCountry.length && R.next() < 0.15) touches.push(R.pick(sameCountry).id);
          touches.push(p.id); // last touch = source campaign
          const isMql = R.next() < p.conv[0], isSql = isMql && R.next() < p.conv[1];
          const lead = { id, created_month: month, campaign_id: p.id, country: p.country, business_unit: p.bu, funnel: 'client', touches, is_mql: isMql, is_sql: isSql, opportunity_id: null };
          if (isMql) row.mqls++;
          if (isSql) {
            row.sqls++; row.opportunities++; oppN++;
            const oid = `O-${String(oppN).padStart(5, '0')}`;
            const gm = Math.round(p.gm * (0.6 + 0.8 * R.next()));
            const amount = gm * 12;
            const lag = R.next() < 0.5 ? 1 : (R.next() < 0.6 ? 2 : 0);
            const closeIdx = mi + lag;
            let stage;
            if (closeIdx >= MONTHS.length) stage = 'open';
            else stage = R.next() < p.conv[2] ? 'won' : 'lost';
            const opp = { id: oid, lead_id: id, campaign_id: p.id, country: p.country, business_unit: p.bu, created_month: month, amount_eur: amount, stage, close_month: stage === 'open' ? null : MONTHS[closeIdx] };
            opportunities.push(opp); lead.opportunity_id = oid; row.pipeline_eur += amount;
            if (stage === 'won') {
              row.customers++; custN++;
              const cid = `CU-${String(custN).padStart(4, '0')}`;
              let churned = null;
              for (let m = closeIdx; m < MONTHS.length; m++) {
                if (m > closeIdx && R.next() < churnP[p.bu]) { churned = MONTHS[m]; break; }
                const gmM = Math.round(gm * (0.85 + 0.3 * R.next()));
                const rate = businessUnits.find((b) => b.id === p.bu).gross_margin_rate;
                revenue.push({ customer_id: cid, month: MONTHS[m], country: p.country, business_unit: p.bu, revenue_eur: Math.round(gmM / rate), gross_margin_eur: gmM });
              }
              customers.push({ id: cid, label: `Account ${p.country}-${String(custN).padStart(4, '0')} (fictional)`, opportunity_id: oid, lead_id: id, country: p.country, business_unit: p.bu, acquired_month: MONTHS[closeIdx], source_campaign_id: p.id, first_touch_campaign_id: touches[0], touches, expected_monthly_gross_margin_eur: gm, churned_month: churned });
            }
          }
          leads.push(lead);
        }
      }
      performance.push(row);
      const planSpend = Math.round(spend * (0.9 + 0.2 * R.next()) / 100) * 100;
      const fcLeads = Math.round(p.leadsRef * Math.pow(planSpend / p.spendRef, p.b));
      budgets.push({ id: `B-${p.id}-${month}`, month, campaign_id: p.id, country: p.country, business_unit: p.bu, channel: p.channel, funnel: p.funnel, planned_budget_eur: planSpend, forecast_leads: fcLeads, forecast_customers: p.funnel === 'client' ? r2(fcLeads * p.conv[0] * p.conv[1] * p.conv[2]) : r2(fcLeads * p.conv[0] * p.conv[1] * p.conv[2]), status: 'executed' });
    }
  }

  // Non-media marketing costs (agency retainer, tools, content production is the SEO campaign spend)
  const marketingCosts = [];
  for (const p of performance) marketingCosts.push({ id: `MC-${p.campaign_id}-${p.month}`, month: p.month, category: p.channel === 'seo' ? 'content' : p.channel === 'outbound' ? 'tools_and_enrichment' : 'media', campaign_id: p.campaign_id, country: p.country, business_unit: p.business_unit, funnel: p.funnel, amount_eur: p.spend_eur, vendor_type: p.channel === 'outbound' ? 'software' : 'ad_platform' });
  MONTHS.forEach((m, i) => {
    if (i <= 10) marketingCosts.push({ id: `MC-AGENCY-${m}`, month: m, category: 'freelance_fees', campaign_id: null, country: null, business_unit: null, funnel: null, amount_eur: 6500, vendor_type: 'freelancer' });
    marketingCosts.push({ id: `MC-TOOLS-${m}`, month: m, category: 'martech', campaign_id: null, country: null, business_unit: null, funnel: null, amount_eur: 1150, vendor_type: 'software' });
  });

  const events = [
    { id: 'EV-01', name: 'HR Tech Expo (fictional) · Paris', type: 'trade_fair', country: 'FR', business_unit: 'core', funnel: 'client', date: '2026-03-18', status: 'completed', cost_eur: 18500, registrants: null, attendees: null, leads: 64, opportunities: 14, pipeline_eur: 196000, won_gross_margin_eur: 38400 },
    { id: 'EV-02', name: 'HR Leaders Breakfast · Brussels', type: 'roundtable', country: 'BE', business_unit: 'core', funnel: 'client', date: '2026-04-23', status: 'completed', cost_eur: 3200, registrants: 34, attendees: 22, leads: 15, opportunities: 5, pipeline_eur: 69000, won_gross_margin_eur: 14100 },
    { id: 'EV-03', name: 'Webinar · Payroll compliance 2026 for SMEs', type: 'webinar', country: 'FR', business_unit: 'pay', funnel: 'client', date: '2026-05-12', status: 'completed', cost_eur: 1400, registrants: 212, attendees: 96, leads: 41, opportunities: 6, pipeline_eur: 72000, won_gross_margin_eur: 0 },
    { id: 'EV-04', name: 'Product webinar · Quick-start onboarding (NL)', type: 'webinar', country: 'NL', business_unit: 'core', funnel: 'candidate', date: '2026-06-06', status: 'completed', cost_eur: 4800, registrants: null, attendees: 610, leads: 188, opportunities: null, pipeline_eur: null, won_gross_margin_eur: null, placements: 21 },
    { id: 'EV-05', name: 'Multi-site Operations Forum (fictional) · Lyon', type: 'trade_fair', country: 'FR', business_unit: 'multi', funnel: 'client', date: '2026-09-29', status: 'completed', cost_eur: 9800, registrants: null, attendees: null, leads: 27, opportunities: 4, pipeline_eur: 61000, won_gross_margin_eur: null },
    { id: 'EV-06', name: 'Webinar · Market entry Germany (DE)', type: 'webinar', country: 'DE', business_unit: 'core', funnel: 'client', date: '2026-10-14', status: 'completed', cost_eur: 1900, registrants: 88, attendees: 0, leads: 0, opportunities: 0, pipeline_eur: 0, won_gross_margin_eur: 0, note: 'Attendance export missing in fixture: attendees recorded as 0 pending check.' },
    { id: 'EV-07', name: 'Customer breakfast · Amsterdam', type: 'roundtable', country: 'NL', business_unit: 'pay', funnel: 'client', date: '2027-01-21', status: 'planned', cost_eur: 3500, registrants: null, attendees: null, leads: null, opportunities: null, pipeline_eur: null, won_gross_margin_eur: null },
    { id: 'EV-08', name: 'Product webinar · Quick-start onboarding (ES)', type: 'webinar', country: 'ES', business_unit: 'core', funnel: 'candidate', date: '2027-02-11', status: 'planned', cost_eur: 4200, registrants: null, attendees: null, leads: null, opportunities: null, pipeline_eur: null, won_gross_margin_eur: null },
  ];

  const experiments = [
    { id: 'EXP-01', name: 'Demo request page: short form vs long form', hypothesis: 'A 4-field demo form increases conversion rate without lowering MQL rate.', campaign_id: 'FR-GS-CORE-SL', country: 'FR', funnel: 'client', metric: 'landing_conversion_rate', start: '2026-05-04', end: '2026-06-15', status: 'completed', control_n: 4200, control_conversions: 252, variant_n: 4150, variant_conversions: 319, mde_relative: 0.15, owner: 'freelancer' },
    { id: 'EXP-02', name: 'LinkedIn: lead gen form vs landing page', hypothesis: 'Native lead forms lower CPL but may reduce lead quality.', campaign_id: 'FR-LI-CORE-SL', country: 'FR', funnel: 'client', metric: 'mql_rate', start: '2026-06-01', end: '2026-07-31', status: 'completed', control_n: 180, control_conversions: 117, variant_n: 210, variant_conversions: 118, mde_relative: 0.15, owner: 'freelancer' },
    { id: 'EXP-03', name: 'Trial sign-up: pricing shown vs hidden', hypothesis: 'Showing per-employee pricing on the sign-up page increases the activated-trial rate.', campaign_id: 'FR-RV-CORE-SS', country: 'FR', funnel: 'candidate', metric: 'trial_activation_rate', start: '2026-09-01', end: '2026-10-15', status: 'completed', control_n: 1100, control_conversions: 374, variant_n: 1080, variant_conversions: 430, mde_relative: 0.10, owner: 'company' },
    { id: 'EXP-04', name: 'BE: bilingual FR/NL ad copy', hypothesis: 'Bilingual ads raise CTR in Flanders-targeted placements.', campaign_id: 'BE-GS-CORE-SL', country: 'BE', funnel: 'client', metric: 'ctr', start: '2026-10-01', end: null, status: 'running', control_n: 5200, control_conversions: 281, variant_n: 5050, variant_conversions: 297, mde_relative: 0.10, owner: 'company' },
    { id: 'EXP-05', name: 'Meta SME: video vs static creative', hypothesis: 'Video creative improves lead-to-MQL rate for SME owners.', campaign_id: 'FR-META-CORE-SL', country: 'FR', funnel: 'client', metric: 'mql_rate', start: '2026-04-01', end: '2026-05-15', status: 'completed', control_n: 95, control_conversions: 31, variant_n: 88, variant_conversions: 33, mde_relative: 0.20, owner: 'freelancer' },
    { id: 'EXP-06', name: 'NL: customer case-study landing page', hypothesis: 'A customer case-study page increases demo-request rate.', campaign_id: 'NL-GS-CORE-SL', country: 'NL', funnel: 'client', metric: 'landing_conversion_rate', start: '2026-07-01', end: '2026-08-31', status: 'completed', control_n: 2100, control_conversions: 126, variant_n: null, variant_conversions: null, mde_relative: 0.15, owner: 'freelancer', note: 'Variant results not exported by the previous provider.' },
    { id: 'EXP-07', name: 'DE: German-native vs translated copy', hypothesis: 'Native copywriting lowers CPC-to-lead cost in DE.', campaign_id: 'DE-GS-CORE-SL', country: 'DE', funnel: 'client', metric: 'landing_conversion_rate', start: null, end: null, status: 'proposed', control_n: null, control_conversions: null, variant_n: null, variant_conversions: null, mde_relative: 0.15, owner: 'company' },
    { id: 'EXP-08', name: 'Onboarding: guided setup checklist', hypothesis: 'A guided setup checklist raises trial-to-PQL conversion.', campaign_id: 'NL-RV-CORE-SS', country: 'NL', funnel: 'candidate', metric: 'trial_to_pql_rate', start: '2026-08-01', end: '2026-09-15', status: 'completed', control_n: 410, control_conversions: 164, variant_n: 395, variant_conversions: 150, mde_relative: 0.15, owner: 'company' },
  ];

  const growthDecisions = [
    { id: 'GD-H01', date: '2026-02-03', decided_by: 'freelancer', scope: 'FR-LI-CORE-SL', decision: 'SCALE', change: 'Monthly budget ramp started', rationale: null, evidence: null, outcome_reviewed: false },
    { id: 'GD-H02', date: '2026-03-30', decided_by: 'freelancer', scope: 'FR-META-CORE-SL', decision: 'HOLD', change: 'Budget kept flat', rationale: 'CPL acceptable', evidence: 'CPL only, no downstream conversion check', outcome_reviewed: false },
    { id: 'GD-H03', date: '2026-05-20', decided_by: 'management', scope: 'DE', decision: 'TEST', change: 'Germany launch approved from June', rationale: 'Large SME market, one account executive hired', evidence: 'Board memo (not in handover pack)', outcome_reviewed: false },
    { id: 'GD-H04', date: '2026-08-25', decided_by: 'management', scope: 'ES', decision: 'TEST', change: 'Spain test approved from September, half an AE shared', rationale: 'Low CPC market', evidence: null, outcome_reviewed: false },
    { id: 'GD-H05', date: '2026-10-28', decided_by: 'management', scope: 'marketing_function', decision: 'OPTIMIZE', change: 'Freelance contract ends 2026-11-30; marketing internalised', rationale: 'Ownership and control of data and spend', evidence: 'Contract notice', outcome_reviewed: false },
  ];

  const A = (id, category, name, platform, owner_type, admin_access_company, documented, last_verified, status, risk_hint, notes) => ({ id, category, name, platform, owner_type, admin_access_company, documented, last_verified, status, contains_personal_data: ['crm', 'audiences', 'analytics'].includes(category), risk_hint, notes });
  const marketingAssets = [
    A('AS-01', 'campaign_history', 'Google Ads account (search, all countries)', 'Google Ads', 'company', true, true, '2026-11-20', 'available', null, 'Company MCC owns the account; freelancer has standard access.'),
    A('AS-02', 'ad_accounts', 'Meta Business portfolio & ad account', 'Meta', 'freelancer', false, false, null, 'partial', 'ownership', 'Ad account sits in the freelancer’s business portfolio. Company is only an advertiser partner.'),
    A('AS-03', 'ad_accounts', 'LinkedIn Campaign Manager account', 'LinkedIn', 'company', true, false, '2026-11-18', 'available', null, 'Company page admin confirmed; billing on company card.'),
    A('AS-04', 'ad_accounts', 'Review-site vendor profiles & PPC (FR, BE, NL, DE)', 'Review sites', 'company', true, true, '2026-11-15', 'available', null, null),
    A('AS-05', 'asset_ownership', 'Domain names & DNS', 'Registrar', 'company', true, true, '2026-11-10', 'available', null, null),
    A('AS-06', 'analytics', 'GA4 property (main site)', 'Google Analytics 4', 'company', true, false, '2026-11-12', 'partial', 'tracking', 'Key events exist but their definitions are not documented; two duplicate lead events suspected.'),
    A('AS-07', 'analytics', 'Google Tag Manager container', 'GTM', 'freelancer', false, false, null, 'partial', 'ownership', 'Container created under the freelancer’s account; company has read access only.'),
    A('AS-08', 'search_console', 'Search Console · .fr / .be / .nl', 'Search Console', 'company', true, true, '2026-11-10', 'available', null, null),
    A('AS-09', 'search_console', 'Search Console · .de domain', 'Search Console', 'freelancer', false, false, null, 'missing', 'ownership', 'Verified via the freelancer’s DNS TXT record only.'),
    A('AS-10', 'crm', 'CRM (company instance)', 'CRM', 'company', true, true, '2026-11-25', 'available', null, 'Lifecycle stages exist; MQL definition not written down.'),
    A('AS-11', 'crm', 'Lead source & UTM conventions', 'CRM', 'freelancer', true, false, null, 'partial', 'documentation', 'UTM naming changed in May 2026; mapping table not provided.'),
    A('AS-12', 'audiences', 'LinkedIn matched audiences (HR directors, finance managers)', 'LinkedIn', 'freelancer', true, false, null, 'partial', 'documentation', 'Source lists and consent basis not documented.'),
    A('AS-13', 'audiences', 'Meta custom & lookalike audiences', 'Meta', 'freelancer', false, false, null, 'missing', 'ownership', 'Lives in the freelancer’s portfolio (see AS-02).'),
    A('AS-14', 'ad_creatives', 'Creative library (source files)', 'Shared drive', 'freelancer', false, false, null, 'missing', 'ownership', 'Only exported PNG/MP4 received; layered source files not handed over.'),
    A('AS-15', 'ad_creatives', 'Brand guidelines', 'Shared drive', 'company', true, true, '2026-09-01', 'available', null, null),
    A('AS-16', 'landing_pages', 'Campaign landing pages (8 pages)', 'No-code site builder', 'freelancer', false, false, null, 'partial', 'ownership', 'Hosted on the freelancer’s builder workspace; forms post to the company CRM.'),
    A('AS-17', 'budgets', 'Budget plan & pacing sheet 2026', 'Spreadsheet', 'freelancer', true, false, '2026-11-28', 'available', 'documentation', 'Monthly plan received; assumptions behind forecasts not documented.'),
    A('AS-18', 'automations', 'Lead routing & nurture automations', 'n8n (freelancer instance)', 'freelancer', false, false, null, 'missing', 'ownership', 'Running on the freelancer’s own n8n; workflows not exported.'),
    A('AS-19', 'automations', 'Outbound lane (RUBICON workflows)', 'n8n (company self-hosted)', 'company', true, true, '2026-11-22', 'available', null, 'See vendor/rubicon.'),
    A('AS-20', 'documentation', 'Campaign naming convention & reporting guide', 'Doc', 'freelancer', true, false, null, 'missing', 'documentation', 'Not provided.'),
    A('AS-21', 'documentation', 'Monthly performance reports (Jan–Oct 2026)', 'PDF', 'freelancer', true, true, '2026-11-05', 'available', null, 'Report figures not reconcilable with ad platforms for Feb–Apr (Meta BE impressions missing).'),
    A('AS-22', 'freelancer_dependency', 'Freelance contract & notice period', 'Contract', 'company', true, true, '2026-10-28', 'available', 'dependency', 'Ends 2026-11-30. Two weeks of paid handover support included.'),
    A('AS-23', 'freelancer_dependency', 'Personal logins used for platform 2FA', 'Various', 'freelancer', false, false, null, 'missing', 'dependency', 'Several platforms use the freelancer’s phone for 2FA.'),
  ];

  const meta = {
    generator: 'scripts/generate-fixtures.cjs', seed, months: MONTHS, currency: 'EUR', company,
    simulated: true,
    asOf: '2026-12-02',
    handover: { freelance_contract_end: '2026-11-30', paid_support_until: '2026-12-14', target_sales_cac_note: 'Targets are management assumptions set for the demo.' },
    disclaimer: 'SIMULATED DATA — fictional company, synthetic figures generated for demonstration. Not commercial results.',
  };
  const v1 = { meta, countries, businessUnits, channels, audiences, campaigns, performance, leads, opportunities, customers, revenue, marketingCosts, budgets, experiments, growthDecisions, marketingAssets, events };
  // V2 layer: own PRNG stream (V1 figures unchanged); marketingCosts is re-derived from the cost ledger.
  void marketingCosts;
  return { ...v1, ...buildV2(v1, seed) };
}

function toCsv(rows) {
  if (!rows.length) return '';
  const cols = [...rows.reduce((s, r) => { Object.keys(r).forEach((k) => s.add(k)); return s; }, new Set())];
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    const s = Array.isArray(v) && v.length && v.every((x) => typeof x !== 'object') ? v.join('|') : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
}

const CSV_FILES = { countries: 'countries', businessUnits: 'business_units', channels: 'marketing_channels', audiences: 'audiences', campaigns: 'campaigns', performance: 'campaign_performance_monthly', leads: 'leads', opportunities: 'opportunities', customers: 'customers', revenue: 'revenue', marketingCosts: 'marketing_costs', budgets: 'budget_allocations', experiments: 'experiments', growthDecisions: 'growth_decisions', marketingAssets: 'marketing_assets', events: 'events', costLedger: 'cost_ledger', costBudgets: 'cost_budgets', outboundFunnel: 'outbound_funnel_monthly', sequences: 'sequences', sequenceStats: 'sequence_step_stats', agentRuns: 'agent_runs', playbooks: 'playbooks', stackTools: 'growth_stack', contentAssets: 'content_assets', contentPerformance: 'content_performance_monthly', keywordOpportunities: 'keyword_opportunities', channelAssumptions: 'channel_assumptions', objectives: 'marketing_objectives' };

function write(outDir = path.join(ROOT, 'fixtures'), seed = SEED) {
  const f = build(seed);
  fs.mkdirSync(path.join(outDir, 'csv'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'fixture.json'), JSON.stringify(f));
  for (const [k, name] of Object.entries(CSV_FILES)) fs.writeFileSync(path.join(outDir, 'csv', `${name}.csv`), toCsv(f[k]));
  return f;
}

module.exports = { build, toCsv, write, CSV_FILES, MONTHS, SEED };
if (require.main === module) {
  const f = write();
  console.log(Object.entries(CSV_FILES).map(([k, n]) => `${n}.csv ${f[k].length}`).join('\n'));
}
