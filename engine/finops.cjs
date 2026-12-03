/*
 * Marketing FinOps — one ledger, explicit allocation, no double counting.
 *
 *  - Each cost exists ONCE in `costLedger`. Shared costs carry an allocation split
 *    (e.g. CRM 40% marketing / 60% sales); allocations always sum to the row total.
 *  - "Marketing CAC (fully loaded)" = marketing-allocated costs / new clients (same
 *    calculation as the V1 KPI engine, reused, not re-coded).
 *  - "Full CAC incl. sales" adds the sales-allocated costs.
 *  - Missing data → null + reason (util.ratio).
 */
'use strict';
const { round, sum, groupBy, isNum, ratio, kpi, nullKpi, uniq } = require('./util.cjs');
const { computeKpis } = require('./kpi.cjs');

/** Price of `qty` under tiered unit prices: tiers = [{ upTo, unit }], last upTo = null. */
function tieredCost(qty, tiers) {
  if (!isNum(qty) || qty < 0) return null;
  let left = qty, prev = 0, cost = 0;
  for (const t of tiers) { const cap = t.upTo == null ? Infinity : t.upTo - prev; const q = Math.min(left, cap); cost += q * t.unit; left -= q; prev = t.upTo == null ? prev : t.upTo; if (left <= 0) break; }
  return round(cost, 2);
}
/** Step cost: number of capacity units needed for a volume, and their cost. */
function stepCost(volume, unitCapacity, unitPrice, minUnits = 0) {
  if (!isNum(volume) || !(unitCapacity > 0)) return null;
  const units = Math.max(minUnits, Math.ceil(volume / unitCapacity));
  return { units, cost: round(units * unitPrice, 2), headroom: units * unitCapacity - volume };
}

/** Split every ledger row by cost center. Shares must sum to 1 (checked). */
function allocate(ledger) {
  return ledger.map((l) => {
    const a = l.allocation || { [l.cost_center]: 1 };
    const shareSum = Object.values(a).reduce((x, y) => x + y, 0);
    return { ...l, marketing_eur: round(l.total_eur * (a.marketing || 0), 2), sales_eur: round(l.total_eur * (a.sales || 0), 2), allocationValid: Math.abs(shareSum - 1) < 1e-9 };
  });
}

function matches(l, f) {
  if (f.country && f.country !== 'ALL' && l.country !== f.country) return false;
  if (f.category && l.category !== f.category) return false;
  if (f.channel && l.channel !== f.channel) return false;
  if (f.agent && l.agent !== f.agent) return false;
  if (f.months && !f.months.includes(l.month)) return false;
  return true;
}

function registry(D, filter = {}) {
  const rows = allocate((D.costLedger || []).filter((l) => matches(l, filter)));
  const total = sum(rows, (r) => r.total_eur);
  const by = (k) => Object.values(groupBy(rows, (r) => r[k] ?? '(none)')).map((rs) => ({ key: rs[0][k] ?? '(none)', total: round(sum(rs, (r) => r.total_eur), 2), marketing: round(sum(rs, (r) => r.marketing_eur), 2), sales: round(sum(rs, (r) => r.sales_eur), 2), rows: rs.length })).sort((a, b) => b.total - a.total);
  return {
    rows, total: round(total, 2), marketing: round(sum(rows, (r) => r.marketing_eur), 2), sales: round(sum(rows, (r) => r.sales_eur), 2),
    byCategory: by('category'), byCostCenter: by('cost_center'), byNature: by('fixed_or_variable'), byCountry: by('country'), byAgent: by('agent').filter((x) => x.key !== '(none)'),
    shared: rows.filter((r) => r.cost_center === 'shared').map((r) => ({ id: r.id, category: r.category, total: r.total_eur, allocation: r.allocation, method: r.allocation_method })),
    statuses: uniq(rows.map((r) => r.status)),
  };
}

/** Reconciliation checks — every one must hold (tested). */
function reconcile(D) {
  const A = allocate(D.costLedger || []);
  const ledgerTotal = sum(A, (r) => r.total_eur), mk = sum(A, (r) => r.marketing_eur), sl = sum(A, (r) => r.sales_eur);
  const mc = sum(D.marketingCosts || [], (r) => r.amount_eur);
  const runs = sum(D.agentRuns || [], (r) => r.cost_eur), agentLedger = sum(A.filter((r) => r.category === 'ai_agent_executions'), (r) => r.total_eur);
  const campaignSpend = sum(D.performance, (p) => p.spend_eur);
  const campaignLedger = sum(A.filter((r) => r.campaign_id && D.performance.some((p) => p.campaign_id === r.campaign_id)), (r) => r.marketing_eur);
  const eq = (a, b) => Math.abs(a - b) < 0.05 * Math.max(1, A.length / 100);
  return [
    { id: 'allocation_shares', label: 'Every allocation split sums to 100%', ok: A.every((r) => r.allocationValid) },
    { id: 'no_double_count', label: 'Ledger total = marketing share + sales share (each cost counted once)', ok: eq(ledgerTotal, mk + sl), values: { ledgerTotal: round(ledgerTotal, 2), marketing: round(mk, 2), sales: round(sl, 2) } },
    { id: 'v1_costs_derived', label: 'KPI-engine marketing costs = marketing share of the ledger', ok: eq(mc, mk), values: { marketingCosts: round(mc, 2), ledgerMarketing: round(mk, 2) } },
    { id: 'campaign_spend', label: 'Campaign spend (performance) = campaign-linked ledger rows', ok: eq(campaignSpend, campaignLedger), values: { performance: round(campaignSpend, 2), ledger: round(campaignLedger, 2) } },
    { id: 'agent_runs', label: 'Agent execution costs = sum of agent runs', ok: eq(runs, agentLedger), values: { runs: round(runs, 2), ledger: round(agentLedger, 2) } },
    { id: 'unique_ids', label: 'Ledger ids are unique', ok: new Set(A.map((r) => r.id)).size === A.length },
  ];
}

const funnelCost = (D, country, months) => sum(allocate((D.costLedger || []).filter((l) => l.channel === 'outbound' && (!country || country === 'ALL' || l.country === country) && (!months || months.includes(l.month)))), (r) => r.marketing_eur);

function unitEconomics(D, filter = {}) {
  const country = filter.country || 'ALL';
  const ob = (D.outboundFunnel || []).filter((o) => (country === 'ALL' || o.country === country) && (!filter.months || filter.months.includes(o.month)));
  const S = (k) => sum(ob, (o) => o[k]);
  const cost = funnelCost(D, country, filter.months);
  const pilotOnly = ob.length > 0 && ob.every((o) => o.status !== 'live');
  const notSent = 'Pilot prepared but not sent (awaiting approval): no reply, meeting or opportunity can exist yet.';
  const out = {};
  const put = (k) => { out[k.id] = k; };
  put(ratio('cost_per_sourced_account', 'Cost per sourced account', 'EUR', 'outbound cost / sourced accounts', cost, S('sourced'), { zeroDenominator: 'No account sourced in this scope.' }));
  put(ratio('cost_per_qualified_account', 'Cost per qualified account', 'EUR', 'outbound cost / ICP-qualified accounts', cost, S('qualified')));
  put(ratio('cost_per_verified_contact', 'Cost per verified contact', 'EUR', 'outbound cost / verified contacts', cost, S('contacts_verified')));
  put(ratio('cost_per_positive_reply', 'Cost per positive reply', 'EUR', 'outbound cost / positive replies', cost, S('positive_replies'), { zeroDenominator: pilotOnly ? notSent : 'No positive reply recorded.' }));
  put(ratio('cost_per_meeting', 'Cost per meeting', 'EUR', 'outbound cost / qualified meetings', cost, S('meetings'), { zeroDenominator: pilotOnly ? notSent : 'No meeting recorded.' }));
  put(ratio('cost_per_opportunity', 'Cost per opportunity', 'EUR', 'outbound cost / opportunities', cost, S('opportunities'), { zeroDenominator: pilotOnly ? notSent : 'No opportunity recorded.' }));
  for (const k of Object.values(out)) k.scope = 'outbound (fully loaded: sourcing, enrichment, verification, AI drafting, sending, mailboxes)';

  const v1 = computeKpis(D, { funnel: 'client' }).kpis;
  put({ ...v1.cac, id: 'media_cac', label: 'Media CAC', scope: 'sales-led funnel · campaign costs only' });
  put({ ...v1.cac_fully_loaded, id: 'marketing_cac_fully_loaded', label: 'Marketing CAC (fully loaded)', scope: 'sales-led funnel · all marketing-allocated costs (KPI engine, same calculation)' });
  put({ ...v1.marginal_cac, id: 'marginal_cac', scope: 'sales-led funnel · response curve' });
  const salesCost = sum(allocate(D.costLedger || []), (r) => r.sales_eur);
  put(ratio('full_cac_incl_sales', 'Full CAC incl. sales costs', 'EUR', '(marketing fully loaded cost for sales-led funnel + sales-allocated costs) / new clients', isNum(v1.fully_loaded_cost.value) ? v1.fully_loaded_cost.value + salesCost : null, v1.customers.value, { inputs: { salesCost: round(salesCost, 0) } }));
  const runs = D.agentRuns || [];
  const agentCost = sum(runs, (r) => r.cost_eur), billed = runs.filter((r) => r.cost_eur > 0).length, validatedOutputs = sum(runs.filter((r) => r.validated), (r) => r.outputs);
  put(ratio('cost_per_agent_mission', 'Cost per agent mission', 'EUR', 'agent execution cost / billed missions', agentCost, billed, { digits: 3 }));
  put(ratio('cost_per_validated_output', 'Cost per validated agent output', 'EUR', 'agent execution cost / validated outputs', agentCost, validatedOutputs, { digits: 3 }));
  // Company-level contribution (client GM − ALL marketing-allocated costs, client + candidate)
  const gm = sum(D.revenue, (r) => r.gross_margin_eur), mkt = sum(allocate(D.costLedger || []), (r) => r.marketing_eur);
  put(kpi('marketing_contribution', 'Marketing contribution (company, observed)', 'EUR', 'observed client gross margin − all marketing-allocated costs', round(gm - mkt, 0), { gm: round(gm, 0), marketingCosts: round(mkt, 0) }, { warning: 'Gross margin observed inside the 12-month window (sales-led customers). Self-serve funnel costs are included but self-serve subscription revenue is not attributed in this release, so contribution is conservative.' }));
  put(ratio('marketing_roi', 'Marketing ROI (company, observed)', 'ratio', '(GM − marketing costs) / marketing costs', gm - mkt, mkt, { digits: 3 }));
  return out;
}

function budgetVariance(D, months) {
  const cats = uniq([...(D.costLedger || []).map((l) => l.category), ...(D.costBudgets || []).map((b) => b.category)]);
  const rows = cats.map((c) => {
    const actual = sum((D.costLedger || []).filter((l) => l.category === c && (!months || months.includes(l.month))), (l) => l.total_eur);
    const planned = (D.costBudgets || []).filter((b) => b.category === c && (!months || months.includes(b.month)));
    const plan = planned.length ? sum(planned, (b) => b.planned_eur) : null;
    return { category: c, actual: round(actual, 2), planned: plan, variance: isNum(plan) ? round(actual - plan, 2) : null, variancePct: isNum(plan) && plan > 0 ? round((actual - plan) / plan, 4) : null, reason: isNum(plan) ? null : 'No budget line for this category: variance undefined.' };
  }).sort((a, b) => Math.abs(b.variance || 0) - Math.abs(a.variance || 0));
  const withPlan = rows.filter((r) => isNum(r.planned));
  return { rows, total: { actual: round(sum(withPlan, (r) => r.actual), 2), planned: round(sum(withPlan, (r) => r.planned), 2), variance: round(sum(withPlan, (r) => r.variance), 2) }, unbudgeted: rows.filter((r) => !isNum(r.planned)).map((r) => r.category) };
}

function run(D, filter = {}) {
  const months = uniq((D.costLedger || []).map((l) => l.month)).sort();
  const monthly = months.map((m) => { const rs = allocate(D.costLedger.filter((l) => l.month === m)); return { month: m, marketing: round(sum(rs, (r) => r.marketing_eur), 0), sales: round(sum(rs, (r) => r.sales_eur), 0), fixed: round(sum(rs.filter((r) => r.fixed_or_variable === 'fixed'), (r) => r.total_eur), 0), variable: round(sum(rs.filter((r) => r.fixed_or_variable !== 'fixed'), (r) => r.total_eur), 0) }; });
  return { registry: registry(D, filter), reconciliation: reconcile(D), unitEconomics: unitEconomics(D, filter), budgetVariance: budgetVariance(D, filter.months), monthly, statusNote: 'Every ledger row in fixture mode has status "simulated". In replay/live mode rows carry "actual" or "estimated".' };
}

module.exports = { run, registry, reconcile, unitEconomics, budgetVariance, allocate, tieredCost, stepCost, nullKpi };
