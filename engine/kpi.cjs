/*
 * KPI Engine — deterministic. Any impossible division or absent input returns
 * value:null with { reason: { code, explanation } }. Nothing is estimated silently.
 *
 * Conventions (documented in docs/KPI_DEFINITIONS.md):
 *  - Funnel ratios use the lead-month cohort (a customer is counted in the month its lead was created).
 *  - Revenue attribution default: last touch = source campaign. First-touch and linear are reported separately.
 *  - Revenue/margin are OBSERVED TO DATE inside the data window (recent cohorts are under-represented).
 *  - Fully loaded cost = media/campaign cost + overhead (fees, martech) allocated pro rata to spend share.
 */
'use strict';
const { isNum, round, sum, groupBy, uniq, kpi, nullKpi, ratio } = require('./util.cjs');
const { responseCurve } = require('./curves.cjs');

const MIN_CHURN_EVENTS = 5;

const LABELS = {
  client: { leads: 'Leads', mqls: 'MQLs', sqls: 'SQLs', customers: 'New customers', cpl: 'CPL', cpql: 'CPQL', l2m: 'Lead-to-MQL', m2s: 'MQL-to-SQL', s2c: 'SQL-to-customer', cac: 'CAC (media)' },
  candidate: { leads: 'Trial sign-ups', mqls: 'Activated trials', sqls: 'PQLs', customers: 'Paid subscriptions', cpl: 'Cost per trial sign-up', cpql: 'Cost per activated trial', l2m: 'Sign-up-to-activation', m2s: 'Activation-to-PQL', s2c: 'PQL-to-paid', cac: 'Self-serve CAC (cost per paid subscription)' },
};

function matches(row, filter) {
  for (const [k, v] of Object.entries(filter || {})) {
    if (v === undefined || v === null || k === 'funnel') continue;
    const field = k === 'bu' ? 'business_unit' : k;
    if (Array.isArray(v) ? !v.includes(row[field]) : row[field] !== v) return false;
  }
  return true;
}

/** Slice the dataset. filter keys: country, business_unit, channel, campaign_id, funnel, months[] */
function slice(D, filter = {}) {
  const funnel = filter.funnel || 'client';
  const inMonths = (m) => !filter.months || filter.months.includes(m);
  const perf = D.performance.filter((r) => r.funnel === funnel && matches(r, { ...filter, months: undefined }) && inMonths(r.month));
  const campaignIds = new Set(perf.map((r) => r.campaign_id));
  const customers = funnel === 'client' ? (D.customers || []).filter((c) => campaignIds.has(c.source_campaign_id) && perf.some((r) => r.campaign_id === c.source_campaign_id)) : [];
  const custIds = new Set(customers.map((c) => c.id));
  const revenue = (D.revenue || []).filter((r) => custIds.has(r.customer_id));
  const budgets = (D.budgets || []).filter((b) => campaignIds.has(b.campaign_id) && inMonths(b.month));
  const opps = (D.opportunities || []).filter((o) => campaignIds.has(o.campaign_id) && inMonths(o.created_month));
  return { funnel, perf, customers, revenue, budgets, opps, campaignIds: [...campaignIds] };
}

/** Overhead (costs not tied to a campaign) allocated pro rata to the slice's share of campaign spend, month by month. */
function allocatedOverhead(D, perf) {
  const costs = D.marketingCosts || [];
  const overheadByMonth = groupBy(costs.filter((c) => !c.campaign_id), 'month');
  const spendByMonthAll = groupBy(D.performance, 'month');
  const sliceByMonth = groupBy(perf, 'month');
  let total = 0;
  for (const [m, rows] of Object.entries(sliceByMonth)) {
    const all = sum(spendByMonthAll[m] || [], (r) => r.spend_eur);
    const share = all > 0 ? sum(rows, (r) => r.spend_eur) / all : 0;
    total += share * sum(overheadByMonth[m] || [], (c) => c.amount_eur);
  }
  return total;
}

function computeKpis(D, filter = {}, opts = {}) {
  const S = slice(D, filter);
  const L = LABELS[S.funnel];
  const P = S.perf;
  const channels = Object.fromEntries((D.channels || []).map((c) => [c.id, c]));
  const out = {};
  const put = (k) => { out[k.id] = k; };

  if (!P.length) {
    put(nullKpi('spend', 'Marketing spend', 'EUR', 'Σ spend', 'no_data', 'No performance rows match this slice.'));
    return { filter, funnel: S.funnel, kpis: out, rows: 0 };
  }

  const spend = sum(P, (r) => r.spend_eur);
  const leads = sum(P, (r) => r.leads), mqls = sum(P, (r) => r.mqls), sqls = sum(P, (r) => r.sqls), customers = sum(P, (r) => r.customers);
  put(kpi('spend', 'Media & campaign spend', 'EUR', 'Σ spend_eur', round(spend, 0), { rows: P.length }));
  put(kpi('leads', L.leads, 'count', 'Σ leads', leads, {}));
  put(kpi('mqls', L.mqls, 'count', 'Σ mqls', mqls, {}));
  put(kpi('sqls', L.sqls, 'count', 'Σ sqls', sqls, {}));
  put(kpi('customers', L.customers, 'count', 'Σ customers (lead-month cohort)', customers, {}));

  // ── Media efficiency (only rows where the needed fields exist) ──
  const noImpressionChannel = P.every((r) => channels[r.channel] && channels[r.channel].has_impressions === false);
  const rImpr = P.filter((r) => isNum(r.impressions));
  const rClicks = P.filter((r) => isNum(r.clicks));
  const rBoth = P.filter((r) => isNum(r.impressions) && isNum(r.clicks));
  const cov = (n) => round(n / P.length, 4);
  const partialWarn = (n, what) => (n < P.length ? `${what} missing for ${P.length - n} of ${P.length} campaign-months; ratio computed on the ${n} complete rows only.` : undefined);
  if (noImpressionChannel) {
    for (const [id, label, f] of [['cpm', 'CPM', 'spend / impressions × 1000'], ['ctr', 'CTR', 'clicks / impressions'], ['cpc', 'CPC', 'spend / clicks']]) put(nullKpi(id, label, id === 'ctr' ? 'ratio' : 'EUR', f, 'not_applicable', 'This channel buys no media impressions or clicks (owned/earned channel).'));
  } else {
    put(ratio('cpm', 'CPM', 'EUR', 'spend / impressions × 1000', rImpr.length ? sum(rImpr, (r) => r.spend_eur) : null, rImpr.length ? sum(rImpr, (r) => r.impressions) : null, { scale: 1000, extra: { coverage: cov(rImpr.length) }, warning: partialWarn(rImpr.length, 'Impressions'), missingNumerator: 'No campaign-month in this slice has impressions recorded.', missingDenominator: 'No campaign-month in this slice has impressions recorded.' }));
    put(ratio('ctr', 'CTR', 'ratio', 'clicks / impressions', rBoth.length ? sum(rBoth, (r) => r.clicks) : null, rBoth.length ? sum(rBoth, (r) => r.impressions) : null, { digits: 4, extra: { coverage: cov(rBoth.length) }, warning: partialWarn(rBoth.length, 'Impressions or clicks'), missingNumerator: 'No campaign-month has both clicks and impressions.', missingDenominator: 'No campaign-month has both clicks and impressions.' }));
    put(ratio('cpc', 'CPC', 'EUR', 'spend / clicks', rClicks.length ? sum(rClicks, (r) => r.spend_eur) : null, rClicks.length ? sum(rClicks, (r) => r.clicks) : null, { extra: { coverage: cov(rClicks.length) }, warning: partialWarn(rClicks.length, 'Clicks'), missingNumerator: 'No click data.', missingDenominator: 'No click data.' }));
  }

  // ── Funnel ──
  put(ratio('cpl', L.cpl, 'EUR', 'spend / leads', spend, leads, { zeroDenominator: 'No lead recorded: cost per lead is undefined.' }));
  put(ratio('cpql', L.cpql, 'EUR', 'spend / mqls', spend, mqls, { zeroDenominator: 'No qualified lead recorded: cost per qualified lead is undefined.' }));
  put(ratio('lead_to_mql', L.l2m, 'ratio', 'mqls / leads', mqls, leads, { digits: 4 }));
  put(ratio('mql_to_sql', L.m2s, 'ratio', 'sqls / mqls', sqls, mqls, { digits: 4 }));
  const lastMonths = uniq(P.map((r) => r.month)).sort().slice(-2);
  put(ratio('sql_to_customer', L.s2c, 'ratio', 'customers / sqls (cohort)', customers, sqls, { digits: 4, warning: S.funnel === 'client' ? `Cohorts from ${lastMonths.join(', ')} are still maturing (open opportunities).` : undefined }));
  put(ratio(S.funnel === 'client' ? 'cac' : 'cost_per_placement', L.cac, 'EUR', 'spend / customers', spend, customers, { zeroDenominator: `No ${L.customers.toLowerCase()} yet: ${L.cac} is undefined (not zero, not infinite).` }));

  const overhead = allocatedOverhead(D, P);
  const loaded = spend + overhead;
  put(kpi('fully_loaded_cost', 'Fully loaded marketing cost', 'EUR', 'spend + overhead allocated by spend share', round(loaded, 0), { spend, overhead: round(overhead, 0) }));

  if (S.funnel === 'candidate') {
    const why = 'Self-serve funnel: subscription revenue is not attributed per account in this release. Judge it on self-serve CAC (cost per paid subscription) against the plan target.';
    for (const [id, label, unit, f] of [['cac', 'CAC', 'EUR', 'spend / new customers'], ['roas', 'ROAS', 'ratio', 'attributed revenue / spend'], ['marketing_roi', 'Marketing ROI', 'ratio', '(attributed GM − loaded cost) / loaded cost'], ['contribution_margin', 'Contribution margin', 'EUR', 'attributed GM − loaded cost'], ['ltv', 'LTV', 'EUR', 'avg monthly GM / monthly churn'], ['ltv_cac', 'LTV/CAC', 'ratio', 'LTV / CAC'], ['payback_months', 'Payback period', 'months', 'CAC / avg monthly GM'], ['pipeline_generated', 'Pipeline generated', 'EUR', 'Σ opportunity amount']]) put(nullKpi(id, label, unit, f, 'not_applicable_candidate_funnel', why));
    put(ratio('cac_fully_loaded', 'Self-serve CAC (fully loaded)', 'EUR', 'loaded cost / paid subscriptions', loaded, customers));
  } else {
    put(ratio('cac_fully_loaded', 'CAC (fully loaded)', 'EUR', 'loaded cost / new customers', loaded, customers, { zeroDenominator: 'No new customer: fully loaded CAC is undefined.' }));
    const rev = sum(S.revenue, (r) => r.revenue_eur), gm = sum(S.revenue, (r) => r.gross_margin_eur);
    const winWarn = 'Observed to date: revenue of recently acquired customers is incomplete inside the data window.';
    put(ratio('roas', 'ROAS (observed)', 'ratio', 'attributed revenue (last touch) / spend', S.revenue.length ? rev : (customers ? null : 0), spend, { warning: winWarn, missingNumerator: 'Customers exist but no revenue row was found for them.' }));
    put(ratio('marketing_roi', 'Marketing ROI (observed)', 'ratio', '(attributed GM − loaded cost) / loaded cost', gm - loaded, loaded, { digits: 4, warning: winWarn }));
    put(kpi('contribution_margin', 'Marketing contribution (observed)', 'EUR', 'attributed GM − loaded cost', round(gm - loaded, 0), { gm: round(gm, 0), loaded: round(loaded, 0) }, { warning: winWarn }));

    // LTV — needs churn observations
    const exposure = S.revenue.length, churns = S.customers.filter((c) => c.churned_month).length;
    const avgMonthlyGm = exposure ? gm / exposure : null;
    put(ratio('avg_monthly_gm', 'Avg monthly gross margin per customer', 'EUR', 'Σ GM / customer-months', exposure ? gm : null, exposure, { missingNumerator: 'No revenue history for this slice.' }));
    let ltv;
    if (!exposure) ltv = nullKpi('ltv', 'LTV (gross margin)', 'EUR', 'avg monthly GM / monthly churn', 'no_revenue_history', 'No customer-month of revenue in this slice.');
    else if (churns < MIN_CHURN_EVENTS) ltv = nullKpi('ltv', 'LTV (gross margin)', 'EUR', 'avg monthly GM / monthly churn', 'insufficient_churn_observations', `Only ${churns} churn event(s) over ${exposure} customer-months (minimum ${MIN_CHURN_EVENTS}). Lifetime cannot be estimated without inventing a churn rate.`, { churns, exposure });
    else { const churn = churns / exposure; ltv = kpi('ltv', 'LTV (gross margin)', 'EUR', 'avg monthly GM / monthly churn', round(avgMonthlyGm / churn, 0), { avgMonthlyGm: round(avgMonthlyGm), monthlyChurn: round(churn, 4), churns, exposure }, { warning: 'Undiscounted, constant-churn approximation.' }); }
    put(ltv);
    const cacV = out.cac_fully_loaded.value;
    if (ltv.value === null) put(nullKpi('ltv_cac', 'LTV/CAC', 'ratio', 'LTV / fully loaded CAC', 'ltv_unavailable', `LTV is null (${ltv.reason.code}).`));
    else put(ratio('ltv_cac', 'LTV/CAC', 'ratio', 'LTV / fully loaded CAC', ltv.value, cacV, { missingDenominator: 'CAC is null (no new customer).' }));
    put(ratio('payback_months', 'Payback period', 'months', 'fully loaded CAC / avg monthly GM per customer', cacV, avgMonthlyGm, { digits: 1, missingNumerator: 'CAC is null (no new customer).', missingDenominator: 'No revenue history to measure monthly margin.' }));
    const pipeline = P.every((r) => !isNum(r.pipeline_eur)) ? null : sum(P, (r) => r.pipeline_eur);
    put(isNum(pipeline) ? kpi('pipeline_generated', 'Pipeline generated', 'EUR', 'Σ opportunity amount (expected 12-month GM)', round(pipeline, 0), { opportunities: sum(P, (r) => r.opportunities) }) : nullKpi('pipeline_generated', 'Pipeline generated', 'EUR', 'Σ opportunity amount', 'missing_pipeline', 'No opportunity amount recorded.'));
    const openPipe = S.opps.filter((o) => o.stage === 'open');
    put(kpi('open_pipeline', 'Open pipeline', 'EUR', 'Σ amount of open opportunities', round(sum(openPipe, (o) => o.amount_eur), 0), { open: openPipe.length }));
  }

  // ── Budget & forecast ──
  const planned = S.budgets.length ? sum(S.budgets, (b) => b.planned_budget_eur) : null;
  put(ratio('budget_consumption', 'Budget consumption', 'ratio', 'actual spend / planned budget', spend, planned, { digits: 4, missingDenominator: 'No budget plan recorded for this slice.' }));
  const fcLeads = S.budgets.length ? sum(S.budgets, (b) => b.forecast_leads) : null;
  const fcCust = S.budgets.length ? sum(S.budgets, (b) => b.forecast_customers) : null;
  put(ratio('forecast_vs_actual_leads', 'Leads: actual vs forecast', 'ratio', 'actual leads / forecast leads', leads, fcLeads, { digits: 4, missingDenominator: 'No forecast recorded.' }));
  put(ratio('forecast_vs_actual_customers', `${L.customers}: actual vs forecast`, 'ratio', 'actual / forecast', customers, fcCust, { digits: 4, missingDenominator: 'No forecast recorded.' }));

  // ── Marginal economics (single campaign or channel×country slices) ──
  const byMonth = Object.values(groupBy(P, 'month')).map((rows) => ({ month: rows[0].month, spend_eur: sum(rows, (r) => r.spend_eur), leads: sum(rows, (r) => r.leads), customers: sum(rows, (r) => r.customers) }));
  const curve = responseCurve(byMonth, opts.curve);
  const mId = S.funnel === 'client' ? 'marginal_cac' : 'marginal_cost_per_placement';
  put(curve.marginalCac !== null
    ? kpi(mId, S.funnel === 'client' ? 'Marginal CAC' : 'Marginal self-serve CAC', 'EUR', '(1 / (a·b·x^(b−1))) / lead→customer rate at current spend x', curve.marginalCac, { elasticity: curve.elasticity, r2: curve.r2, currentMonthlySpend: curve.currentMonthlySpend }, { warning: curve.assumption })
    : nullKpi(mId, S.funnel === 'client' ? 'Marginal CAC' : 'Marginal self-serve CAC', 'EUR', 'marginal CPL / lead→customer rate', curve.reason.code, curve.reason.explanation));

  return { filter, funnel: S.funnel, rows: P.length, campaigns: S.campaignIds.length, kpis: out, curve };
}

/** Revenue attribution by campaign and channel under three models (client funnel). */
function attribution(D, opts = {}) {
  const revByCustomer = groupBy(D.revenue || [], 'customer_id');
  const camp = Object.fromEntries(D.campaigns.map((c) => [c.id, c]));
  const models = { last_touch: {}, first_touch: {}, linear: {} };
  let unattributed = 0;
  for (const c of D.customers || []) {
    const rev = sum(revByCustomer[c.id] || [], (r) => r.revenue_eur);
    const touches = (c.touches || []).filter((t) => camp[t]);
    if (!touches.length) { unattributed += rev; continue; }
    const add = (m, id, v) => { models[m][id] = (models[m][id] || 0) + v; };
    add('last_touch', touches[touches.length - 1], rev);
    add('first_touch', touches[0], rev);
    touches.forEach((t) => add('linear', t, rev / touches.length));
  }
  const total = sum(Object.values(models.last_touch));
  const byCampaign = D.campaigns.filter((c) => c.funnel === 'client').map((c) => ({ campaign_id: c.id, channel: c.channel, country: c.country, last_touch: round(models.last_touch[c.id] || 0, 0), first_touch: round(models.first_touch[c.id] || 0, 0), linear: round(models.linear[c.id] || 0, 0) }));
  const byChannel = Object.values(groupBy(byCampaign, 'channel')).map((rows) => ({ channel: rows[0].channel, last_touch: sum(rows, (r) => r.last_touch), first_touch: sum(rows, (r) => r.first_touch), linear: round(sum(rows, (r) => r.linear), 0) }));
  return { models: ['last_touch', 'first_touch', 'linear'], default: 'last_touch', totalAttributedRevenue: round(total, 0), unattributedRevenue: round(unattributed, 0), byCampaign, byChannel, note: 'Rule-based models on recorded touches. No model is "true"; divergence between models is the signal to investigate.' };
}

module.exports = { computeKpis, attribution, slice, allocatedOverhead, LABELS, MIN_CHURN_EVENTS };
