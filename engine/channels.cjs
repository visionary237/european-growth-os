/*
 * Multichannel Scale Engine (V2) — extends the V1 campaign engine to 8 channel
 * families. Each family gets an economics profile whose every field states its
 * provenance: "observed" (computed from data) or "assumed" (channelAssumptions /
 * planning constants). Same decision vocabulary as V1; budget may stay unallocated.
 */
'use strict';
const { round, sum, isNum, uniq, groupBy } = require('./util.cjs');
const { responseCurve } = require('./curves.cjs');
const { allocate } = require('./finops.cjs');
const scale = require('./scale.cjs');

const DEFAULTS = { hurdle: 1.5, step: 250, haircut: { low: 0, medium: 0.2, high: 0.4 }, lookbackMonths: 3 };
const FAMILIES = [
  ['paid_acquisition', 'Paid acquisition'], ['outbound_email', 'Outbound emailing'], ['outbound_calling', 'Outbound calling'], ['organic', 'Organic search'],
  ['content', 'Content marketing'], ['crm_reactivation', 'CRM reactivation'], ['partnerships', 'Partnerships'], ['events', 'Events'],
];

function valuePerCustomer(D) {
  const gm = sum(D.revenue, (r) => r.gross_margin_eur);
  return D.revenue.length ? round((gm / D.revenue.length) * 12, 0) : null; // 12-month GM per new client (observed average)
}

function profiles(D, cfg = DEFAULTS) {
  const months = uniq(D.performance.map((r) => r.month)).sort();
  const recent = months.slice(-cfg.lookbackMonths);
  const ledger = allocate(D.costLedger || []);
  const value = valuePerCustomer(D);
  const caps = scale.capacity(D);
  const salesUtil = round(sum(caps, (c) => c.sqlLoadPerMonth) / Math.max(1, sum(caps, (c) => c.sqlCapacityPerMonth)), 3);
  const opps = D.opportunities.filter((o) => o.stage !== 'open');
  const winRate = opps.length ? sum(opps, (o) => (o.stage === 'won' ? 1 : 0)) / opps.length : null;
  const A = Object.fromEntries((D.channelAssumptions || []).map((a) => [a.channel_family, a]));
  const P = [];
  const prof = (o) => P.push({ value, ...o, costPerCustomer: o.customersPerMonth > 0 ? round(o.monthlyCost / o.customersPerMonth, 0) : null });

  // Paid acquisition (client funnel) — observed, response curve
  const paid = D.performance.filter((r) => r.funnel === 'client' && ['google_search', 'linkedin_ads', 'meta_ads'].includes(r.channel));
  const pm = months.map((m) => { const rs = paid.filter((r) => r.month === m); return { month: m, spend_eur: sum(rs, (r) => r.spend_eur), leads: sum(rs, (r) => r.leads), customers: sum(rs, (r) => r.customers) }; });
  const pc = responseCurve(pm);
  const pr = pm.filter((x) => recent.includes(x.month));
  const v1 = scale.decisions(D).decisions.filter((d) => d.funnel === 'client' && ['google_search', 'linkedin_ads', 'meta_ads'].includes(d.channel));
  const v1Spend = sum(v1, (d) => d.evidence.currentMonthlySpend || 0);
  const campaignView = Object.fromEntries(['SCALE', 'OPTIMIZE', 'TEST', 'HOLD', 'STOP'].map((k) => [k, v1Spend ? round(sum(v1.filter((d) => d.decision === k), (d) => d.evidence.currentMonthlySpend || 0) / v1Spend, 3) : null]));
  prof({ family: 'paid_acquisition', monthlyCost: round(sum(pr, (x) => x.spend_eur) / pr.length, 0), fixedMonthly: 0, customersPerMonth: round(sum(pm, (x) => x.customers) / pm.length, 2), elasticity: pc.ok ? pc.elasticity : null, elasticitySource: 'observed (response curve)', marginalCostPerCustomer: pc.marginalCac, tam: null, saturation: pc.ok ? round(1 - pc.elasticity, 2) : null, saturationBasis: '1 − elasticity', lagDays: 45,
    campaignView, constraints: [{ name: 'Sales capacity (all countries)', utilization: salesUtil, source: 'observed' }], dataQuality: round(D.performance.filter((r) => r.impressions != null || r.channel === 'seo').length / D.performance.length, 3), source: 'observed', uncertainty: 'low', months: pm.length });

  // Outbound emailing — observed costs & volumes; elasticity assumed
  const ob = (D.outboundFunnel || []).filter((o) => o.status === 'live');
  const obCost = (ms) => sum(ledger.filter((l) => l.channel === 'outbound' && l.country === 'FR' && ms.includes(l.month)), (l) => l.marketing_eur);
  const obMonths = uniq(ob.map((o) => o.month)).sort(), obRecent = obMonths.slice(-cfg.lookbackMonths);
  const obOpps = sum(ob, (o) => o.opportunities), obCustomersExp = isNum(winRate) ? (obOpps * winRate) / obMonths.length : null;
  const mbx = ledger.filter((l) => l.category === 'domains_mailboxes' && obRecent.includes(l.month));
  const mailboxes = mbx.length ? sum(mbx, (l) => l.quantity) / obRecent.length : 0;
  const sendCap = Math.round((mailboxes * 40 * 21) / 3), sequencedRecent = sum(ob.filter((o) => obRecent.includes(o.month)), (o) => o.sequenced) / Math.max(1, obRecent.length);
  const quota = sum((D.outboundDims.providers || []).filter((p) => p.countries.includes('FR')), (p) => p.monthlyQuota);
  const sourcedRecent = sum(ob.filter((o) => obRecent.includes(o.month)), (o) => o.sourced) / Math.max(1, obRecent.length);
  const tamFR = sum(D.outboundDims.icps, (i) => i.tam_accounts.FR || 0);
  const st = (D.sequenceStats || []);
  prof({ family: 'outbound_email', monthlyCost: round(obCost(obRecent) / Math.max(1, obRecent.length), 0), fixedMonthly: round(sum(mbx, (l) => l.total_eur) / Math.max(1, obRecent.length), 0), customersPerMonth: round(obCustomersExp, 2), customersBasis: 'opportunities × observed win rate (cohorts still maturing)', elasticity: 0.85, elasticitySource: 'assumed (best-fit accounts are contacted first)', marginalCostPerCustomer: null, tam: tamFR, saturation: round(sum(ob, (o) => o.sourced) / tamFR, 3), saturationBasis: 'accounts sourced to date / FR addressable accounts (synthetic TAM)', lagDays: 60,
    constraints: [{ name: 'Mailbox sending capacity', utilization: sendCap ? round(sequencedRecent / sendCap, 3) : null, source: 'observed', stepCost: '€12 per extra mailbox (+280 contacts/month)' }, { name: 'Data provider quota (FR)', utilization: round(sourcedRecent / quota, 3), source: 'assumed quota' }, { name: 'Deliverability', utilization: null, value: round(sum(st, (s) => s.delivered) / Math.max(1, sum(st, (s) => s.sent)), 4), source: 'observed' }, { name: 'Sales capacity (FR)', utilization: (caps.find((c) => c.country === 'FR') || {}).utilization ?? null, source: 'observed' }],
    dataQuality: round(sum(ob, (o) => o.contacts_verified) / Math.max(1, sum(ob, (o) => o.contacts_identified)), 3), source: 'observed', uncertainty: 'medium', months: obMonths.length });

  // Organic & content — partition of the FR content hub (same data as the V1 SEO campaign)
  const assets = Object.fromEntries((D.contentAssets || []).map((a) => [a.id, a]));
  const seoCamp = D.performance.filter((r) => r.campaign_id === 'FR-SEO-ALL-CLI');
  const s2c = sum(seoCamp, (r) => r.sqls) ? sum(seoCamp, (r) => r.customers) / sum(seoCamp, (r) => r.sqls) : 0;
  for (const [family, types] of [['organic', ['article', 'guide', 'landing_page']], ['content', ['lead_magnet', 'webinar_replay']]]) {
    const cp = (D.contentPerformance || []).filter((x) => assets[x.asset_id] && types.includes(assets[x.asset_id].type));
    const cpr = cp.filter((x) => recent.includes(x.month));
    prof({ family, monthlyCost: round(sum(cpr, (x) => x.production_and_update_cost_eur) / recent.length, 0), fixedMonthly: 0, customersPerMonth: round((sum(cp, (x) => x.sqls) * s2c) / Math.max(1, uniq(cp.map((x) => x.month)).length), 2), customersBasis: 'SQLs × SEO SQL→customer rate', elasticity: 0.6, elasticitySource: 'assumed (content compounds slowly)', marginalCostPerCustomer: null, tam: null, saturation: null, lagDays: 90, constraints: [{ name: 'Content production capacity', utilization: null, source: 'not measured' }], dataQuality: 0.8, source: 'observed', uncertainty: 'medium', months: uniq(cp.map((x) => x.month)).length });
  }

  // Events — observed cost & opportunities; customers estimated with the company win rate
  const ev = D.events.filter((e) => e.status === 'completed' && e.funnel === 'client');
  const evMonths = months.length;
  prof({ family: 'events', monthlyCost: round(sum(ev, (e) => e.cost_eur) / evMonths, 0), fixedMonthly: 0, customersPerMonth: isNum(winRate) ? round((sum(ev, (e) => e.opportunities || 0) * winRate) / evMonths, 2) : null, customersBasis: 'event opportunities × company win rate (estimated)', elasticity: 0.7, elasticitySource: 'assumed', marginalCostPerCustomer: null, tam: null, saturation: null, lagDays: 75, constraints: [{ name: 'Team time per event', utilization: null, source: 'not measured' }], dataQuality: round(ev.filter((e) => !e.note).length / Math.max(1, ev.length), 2), source: 'observed', uncertainty: 'medium', months: evMonths });

  // Assumption-based families
  const churned = D.customers.filter((c) => c.churned_month).length;
  for (const fam of ['outbound_calling', 'crm_reactivation', 'partnerships']) {
    const a = A[fam]; if (!a) continue;
    const observedCost = sum(ledger.filter((l) => l.channel === fam && recent.includes(l.month)), (l) => l.marketing_eur) / recent.length;
    const units = a.current_units_month;
    const monthlyCost = round(observedCost || a.fixed_cost_month + a.variable_cost_per_unit * units, 0);
    const tam = fam === 'crm_reactivation' ? churned : a.tam_units;
    prof({ family: fam, monthlyCost, fixedMonthly: a.fixed_cost_month, customersPerMonth: round(units * a.unit_to_customer_rate, 2), customersBasis: `assumed conversion ${a.unit_to_customer_rate} per ${a.unit}`, elasticity: 0.9, elasticitySource: 'assumed', marginalCostPerCustomer: a.unit_to_customer_rate > 0 && a.variable_cost_per_unit > 0 ? round(a.variable_cost_per_unit / a.unit_to_customer_rate, 0) : null, tam, saturation: tam ? round(units / tam, 3) : null, saturationBasis: fam === 'crm_reactivation' ? `units / ${churned} churned clients (observed)` : 'units / assumed TAM', lagDays: a.lag_days,
      constraints: [{ name: 'Human capacity', utilization: round((units * a.human_hours_per_unit) / Math.max(1, a.human_hours_available_month), 3), source: 'assumed' }, { name: 'Unit capacity', utilization: a.capacity_units_month ? round(units / a.capacity_units_month, 3) : null, source: 'assumed' }],
      dataQuality: a.data_quality, source: observedCost ? 'observed cost, assumed conversion' : 'assumed', uncertainty: a.uncertainty, months: 0, capacityUnits: a.capacity_units_month, unitCost: a.variable_cost_per_unit, unitConversion: a.unit_to_customer_rate, note: a.note });
  }
  // marginal cost from elasticity where no curve: average cost / elasticity
  for (const p of P) if (!isNum(p.marginalCostPerCustomer) && p.unitCost !== 0 && isNum(p.costPerCustomer) && p.elasticity > 0) p.marginalCostPerCustomer = round(p.costPerCustomer / p.elasticity, 0);
  return P.map((p) => ({ ...p, label: FAMILIES.find((f) => f[0] === p.family)[1] }));
}

function decide(p, cfg = DEFAULTS) {
  const reasons = [];
  const mGM = isNum(p.marginalCostPerCustomer) && isNum(p.value) && p.marginalCostPerCustomer > 0 ? (p.value / p.marginalCostPerCustomer) * (1 - cfg.haircut[p.uncertainty]) : null;
  const binding = (p.constraints || []).filter((c) => isNum(c.utilization) && c.utilization > 0.9);
  let decision;
  if (p.campaignView && isNum(p.campaignView.SCALE) && p.campaignView.SCALE < 0.5) {
    decision = 'OPTIMIZE';
    reasons.push(`Family-level marginal return €${round(mGM, 2)} per €, but the campaign engine places only ${Math.round(p.campaignView.SCALE * 100)}% of current paid spend in SCALE lines (${Math.round(((p.campaignView.OPTIMIZE || 0) + (p.campaignView.STOP || 0)) * 100)}% in OPTIMIZE/STOP): reallocate inside the channel before adding budget.`);
  } else if (p.unitCost === 0) { decision = 'TEST'; reasons.push('Fixed-cost channel: growth means a new partner or programme, not more budget on the same line. Measure introductions → opportunities first.'); }
  else if (!isNum(p.customersPerMonth) || p.customersPerMonth === 0) { decision = p.source === 'assumed' || p.months < 4 ? 'TEST' : 'HOLD'; reasons.push(p.source === 'assumed' ? 'No customer observed: economics are assumptions. Run a bounded test with a stop rule.' : 'No customer observed yet on this family.'); }
  else if (!isNum(mGM)) { decision = 'TEST'; reasons.push('Marginal economics cannot be computed.'); }
  else if (mGM < 1) { decision = p.uncertainty === 'high' ? 'TEST' : 'STOP'; reasons.push(`Each marginal euro returns €${round(mGM, 2)} of 12-month gross margin (after a ${cfg.haircut[p.uncertainty] * 100}% uncertainty haircut): below break-even.`); }
  else if (binding.length) { decision = 'HOLD'; reasons.push(`Binding constraint: ${binding.map((b) => `${b.name} at ${Math.round(b.utilization * 100)}%`).join(', ')}.`); }
  else if (p.uncertainty === 'high') { decision = 'TEST'; reasons.push(`Assumed economics (uncertainty high): marginal return €${round(mGM, 2)} per € must be measured before scaling.`); }
  else if (mGM >= cfg.hurdle && (!isNum(p.saturation) || p.saturation < 0.6)) { decision = 'SCALE'; reasons.push(`Marginal return €${round(mGM, 2)} GM per € ≥ hurdle €${cfg.hurdle}; no binding constraint.`); }
  else { decision = 'OPTIMIZE'; reasons.push(`Marginal return €${round(mGM, 2)} GM per € is ${mGM >= cfg.hurdle ? 'above hurdle but the channel is saturating' : `below the €${cfg.hurdle} hurdle`}: improve efficiency before adding budget.`); }
  const measurable = isNum(mGM) && p.customersPerMonth > 0 && p.unitCost !== 0;
  return { family: p.family, label: p.label, decision, marginalGmPerEuro: measurable ? round(mGM, 2) : null, reasons, autoApply: false, status: 'proposal_requires_approval' };
}

/** Greedy allocation across families with a profitability hurdle: money that clears no hurdle stays unallocated. */
function allocateBudget(P, budget, cfg = DEFAULTS, decisions) {
  const dec = Object.fromEntries((decisions || P.map((p) => decide(p, cfg))).map((d) => [d.family, d]));
  const items = P.map((p) => {
    const d = dec[p.family].decision;
    const cur = p.monthlyCost || 0;
    const capUtil = Math.max(0, ...(p.constraints || []).map((c) => (isNum(c.utilization) ? c.utilization : 0)));
    const maxByCap = capUtil > 0 ? cur / capUtil : cur * 1.5;
    let min = cur, max = cur;
    if (d === 'STOP') { min = p.fixedMonthly || 0; max = min; }
    else if (d === 'SCALE') max = Math.min(cur * 1.5, maxByCap);
    else if (d === 'OPTIMIZE') min = cur * 0.8;
    const k = cur > 0 && p.customersPerMonth > 0 ? p.customersPerMonth / Math.pow(cur, p.elasticity || 1) : 0;
    return { p, d, cur, min: round(min, 0), max: round(Math.max(min, max), 0), alloc: round(min, 0), k };
  });
  let remaining = budget - sum(items, (i) => i.alloc);
  const cust = (i, x) => (i.k ? i.k * Math.pow(Math.max(0, x), i.p.elasticity || 1) : 0);
  const gain = (i) => (i.alloc + cfg.step > i.max ? -1 : ((cust(i, i.alloc + cfg.step) - cust(i, i.alloc)) * i.p.value * (1 - cfg.haircut[i.p.uncertainty])) / cfg.step);
  let guard = 0;
  while (remaining >= cfg.step && guard++ < 5000) {
    let best = null, g = cfg.hurdle;
    for (const i of items) { const v = gain(i); if (v >= g) { g = v; best = i; } }
    if (!best) break;
    best.alloc += cfg.step; remaining -= cfg.step;
  }
  const rows = items.map((i) => ({ family: i.p.family, label: i.p.label, decision: i.d, current: round(i.cur, 0), proposed: round(i.alloc, 0), delta: round(i.alloc - i.cur, 0), bounds: [i.min, i.max], projectedCustomers: round(cust(i, i.alloc), 2), currentCustomers: round(cust(i, i.cur), 2) }));
  return { budget: round(budget, 0), rows, allocated: round(sum(rows, (r) => r.proposed), 0), unallocated: round(Math.max(0, remaining), 0), projectedCustomers: round(sum(rows, (r) => r.projectedCustomers), 2), hurdle: cfg.hurdle, note: remaining >= cfg.step ? `€${round(remaining, 0)} kept unallocated: no family returns ≥ €${cfg.hurdle} of 12-month gross margin per marginal euro within its constraints.` : null, autoApply: false };
}

function costOfScaling(P, cfg = DEFAULTS) {
  const base = sum(P, (p) => p.monthlyCost || 0);
  const a = allocateBudget(P, base, cfg), b = allocateBudget(P, base * 1.25, cfg);
  const dCost = b.allocated - a.allocated, dCust = b.projectedCustomers - a.projectedCustomers;
  return { fromBudget: a.budget, toBudget: b.budget, incrementalSpend: round(dCost, 0), incrementalCustomers: round(dCust, 2), costPerIncrementalCustomer: dCust > 0 ? round(dCost / dCust, 0) : null, reason: dCust > 0 ? null : 'The extra 25% budget cannot be placed above the hurdle: scaling now would only buy unprofitable customers.', unallocatedAtTarget: b.unallocated };
}

function run(D, cfg = DEFAULTS) {
  const P = profiles(D, cfg);
  const decisions = P.map((p) => decide(p, cfg));
  const base = sum(P, (p) => p.monthlyCost || 0);
  return { profiles: P, decisions, allocation: allocateBudget(P, base, cfg, decisions), costOfScaling: costOfScaling(P, cfg), valuePerCustomer: valuePerCustomer(D), rules: cfg, method: 'Marginal 12-month GM per marginal euro, after an uncertainty haircut (low 0%, medium 20%, high 40%), compared with a €1.5 hurdle. Budget that clears no hurdle stays unallocated. Every field states whether it is observed or assumed.' };
}

module.exports = { run, profiles, decide, allocateBudget, costOfScaling, valuePerCustomer, FAMILIES, DEFAULTS };
