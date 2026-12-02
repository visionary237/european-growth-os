/*
 * Module 1 — Marketing Handover & Asset Inventory.
 * Internalising a function previously run by a freelancer: who owns what, what is
 * missing, what breaks when the contract ends, and in which order to secure it.
 */
'use strict';
const { round, groupBy } = require('./util.cjs');

const REQUIRED = [
  ['campaign_history', 'Campaign history'], ['ad_accounts', 'Ad accounts'], ['asset_ownership', 'Asset ownership (domains, brand)'],
  ['analytics', 'Google Analytics & tracking'], ['search_console', 'Search Console'], ['crm', 'CRM'], ['audiences', 'Audiences'],
  ['ad_creatives', 'Ad creatives'], ['landing_pages', 'Landing pages'], ['budgets', 'Budgets'], ['automations', 'Automations'],
  ['documentation', 'Documentation'], ['freelancer_dependency', 'Freelancer dependencies'],
];
const LEVEL = { low: 0, medium: 1, high: 2, critical: 3 };
const CRITICAL_CATEGORIES = ['ad_accounts', 'analytics', 'automations', 'search_console', 'landing_pages'];
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

function assessAsset(a) {
  const issues = [];
  const external = a.owner_type !== 'company';
  if (external && !a.admin_access_company) issues.push({ level: 'critical', code: 'no_company_admin', text: `Owned by ${a.owner_type} and the company has no admin access: access can be lost when the contract ends.` });
  if (a.status === 'missing') issues.push({ level: CRITICAL_CATEGORIES.includes(a.category) ? 'critical' : 'high', code: 'not_handed_over', text: 'Not handed over.' });
  if (a.status === 'partial') issues.push({ level: 'high', code: 'partial_handover', text: 'Only partially handed over.' });
  if (a.contains_personal_data && external) issues.push({ level: 'high', code: 'personal_data_outside_company', text: 'Contains personal data held outside company control: confirm controller/processor roles with the DPO.' });
  if (!a.documented) issues.push({ level: 'medium', code: 'undocumented', text: 'No documentation.' });
  if (!a.last_verified) issues.push({ level: 'medium', code: 'never_verified', text: 'Access never verified by the company.' });
  const level = issues.reduce((m, i) => (LEVEL[i.level] > LEVEL[m] ? i.level : m), 'low');
  return { ...a, risk: level, issues };
}

const ACTIONS = {
  no_company_admin: 'Transfer ownership / grant company admin, then remove personal access.',
  not_handed_over: 'Request export or transfer before support ends; if impossible, plan a rebuild.',
  partial_handover: 'Complete the handover: list the missing parts and get them before support ends.',
  personal_data_outside_company: 'Move data into company-owned systems; document legal basis with the DPO.',
  undocumented: 'Document definitions, naming and owners in the marketing runbook.',
  never_verified: 'Log in with a company account and record the verification date.',
};

function run(D) {
  const asOf = D.meta?.asOf || null;
  const ho = D.meta?.handover || {};
  const assets = (D.marketingAssets || []).map(assessAsset);
  const byCat = groupBy(assets, 'category');
  const coverage = REQUIRED.map(([id, label]) => {
    const list = byCat[id] || [];
    const worst = list.reduce((m, a) => (LEVEL[a.risk] > LEVEL[m] ? a.risk : m), 'low');
    return { category: id, label, assets: list.length, status: !list.length ? 'no_inventory_entry' : list.every((a) => a.status === 'available') ? 'available' : list.some((a) => a.status === 'missing') ? 'missing' : 'partial', worstRisk: list.length ? worst : 'high' };
  });
  const missingCategories = coverage.filter((c) => c.status === 'no_inventory_entry').map((c) => ({ category: c.category, text: `No inventory entry for “${c.label}”: unknown whether it exists.` }));

  // Data gaps found in the historical data (feeds the handover pack)
  const dataGaps = [];
  const noImpr = D.performance.filter((r) => r.impressions === null && (D.channels.find((c) => c.id === r.channel) || {}).has_impressions);
  if (noImpr.length) dataGaps.push({ code: 'missing_impressions', text: `Impressions missing for ${noImpr.length} paid campaign-month(s): ${[...new Set(noImpr.map((r) => `${r.campaign_id} ${r.month}`))].join(', ')}.`, impact: 'CPM/CTR computed on partial coverage.' });
  const noRationale = (D.growthDecisions || []).filter((g) => !g.rationale || !g.evidence);
  if (noRationale.length) dataGaps.push({ code: 'undocumented_decisions', text: `${noRationale.length} historical growth decision(s) without rationale or evidence: ${noRationale.map((g) => g.id).join(', ')}.`, impact: 'Past budget moves cannot be audited.' });
  const expMissing = (D.experiments || []).filter((e) => e.status === 'completed' && (e.variant_n == null || e.control_n == null));
  if (expMissing.length) dataGaps.push({ code: 'experiment_results_missing', text: `Completed experiment(s) without exported results: ${expMissing.map((e) => e.id).join(', ')}.`, impact: 'Learnings lost; test may need to be re-run.' });
  const evMissing = (D.events || []).filter((e) => e.status === 'completed' && e.note);
  if (evMissing.length) dataGaps.push({ code: 'event_data_incomplete', text: `Event data flagged incomplete: ${evMissing.map((e) => e.id).join(', ')}.`, impact: 'Event ROI may be understated.' });

  const supportDaysLeft = asOf && ho.paid_support_until ? daysBetween(asOf, ho.paid_support_until) : null;
  const checklist = assets.filter((a) => LEVEL[a.risk] >= LEVEL.high).sort((a, b) => LEVEL[b.risk] - LEVEL[a.risk]).map((a, i) => ({
    order: i + 1, assetId: a.id, asset: a.name, category: a.category, risk: a.risk,
    actions: [...new Set(a.issues.filter((x) => LEVEL[x.level] >= LEVEL.medium).map((x) => ACTIONS[x.code]))],
    due: a.risk === 'critical' ? 'before end of paid support' : 'within 30 days', ownerRole: 'Growth & Acquisition Manager', status: 'open',
  }));
  const counts = Object.fromEntries(Object.keys(LEVEL).map((l) => [l, assets.filter((a) => a.risk === l).length]));
  const readiness = assets.length ? round(assets.filter((a) => LEVEL[a.risk] <= LEVEL.medium).length / assets.length, 3) : null;
  const ruptureRisks = assets.filter((a) => a.issues.some((x) => x.code === 'no_company_admin') || (a.category === 'freelancer_dependency' && a.status !== 'available'))
    .map((a) => ({ assetId: a.id, asset: a.name, what_breaks: a.category === 'automations' ? 'Lead routing/nurture stops when the freelancer instance is switched off.' : a.category === 'landing_pages' ? 'Campaign landing pages go offline: paid clicks land on dead pages.' : a.category === 'ad_accounts' || a.category === 'audiences' ? 'Campaign history, pixels and audiences become inaccessible.' : a.category === 'analytics' ? 'Tracking changes cannot be made; conversions may silently break.' : a.category === 'search_console' ? 'Loss of organic search data for the domain.' : a.category === 'freelancer_dependency' ? 'Account lockout at next 2FA challenge.' : 'Asset becomes unavailable.', deadline: ho.paid_support_until || null }));

  return {
    asOf, contract: ho, supportDaysLeft, readiness, riskCounts: counts, assets, coverage, missingCategories, dataGaps, ruptureRisks, checklist,
    summary: `${counts.critical} critical and ${counts.high} high-risk assets out of ${assets.length}; ${ruptureRisks.length} rupture risks; ${supportDaysLeft === null ? 'support window unknown' : `${supportDaysLeft} day(s) of paid support left`}.`,
  };
}

module.exports = { run, assessAsset, REQUIRED };
