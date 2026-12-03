/*
 * Scale Engine — decisions, allocation, scenarios, transferability.
 *
 * Every output is a PROPOSAL (autoApply:false). The engine never changes a real
 * budget; it produces numbers and reasons for a human to approve.
 *
 * Campaign decisions use MEDIA CAC (variable cost): fixed overhead does not move
 * with one more euro of spend and is evaluated at portfolio level instead.
 */
'use strict';
const { isNum, round, sum, groupBy, byId, clamp, uniq } = require('./util.cjs');
const { computeKpis } = require('./kpi.cjs');
const { predictLeads } = require('./curves.cjs');

const eurTxt = (v) => (isNum(v) ? Math.round(v).toLocaleString('en-GB') : 'n/a');

const DEFAULTS = {
  minCustomers: { client: 5, candidate: 20 },
  minMonths: 4,
  stopCostMultiple: 3,          // spend ≥ 3 × target with CAC > 2 × target and thin sample → STOP
  optimizeBand: 1.5,            // target < CAC ≤ 1.5 × target → OPTIMIZE
  marginalTolerance: 1.25,      // marginal CAC must stay ≤ 1.25 × target to SCALE
  saturationElasticity: 0.45,
  saturationMarginalMultiple: 2,
  capacityUtilizationMax: 0.9,
  launchProtectionMonths: 9,
  maxIncrease: 0.30, maxCut: 0.30,
  explorationShare: 0.10,
  step: 250,
};

/** Country sales capacity vs current SQL load (client funnel, last 3 months). */
function capacity(D, cfg = {}) {
  const extra = cfg.extraReps || {};
  const months = uniq(D.performance.map((r) => r.month)).sort().slice(-3);
  return D.countries.map((c) => {
    const reps = c.sales_reps + (extra[c.id] || 0);
    const cap = round(reps * c.sql_capacity_per_rep_month, 1);
    const rows = D.performance.filter((r) => r.country === c.id && r.funnel === 'client' && months.includes(r.month));
    const load = rows.length ? round(sum(rows, (r) => r.sqls) / months.length, 1) : 0;
    const utilization = cap > 0 ? round(load / cap, 3) : null;
    return { country: c.id, salesReps: reps, sqlCapacityPerMonth: cap, sqlLoadPerMonth: load, utilization, headroomSqlPerMonth: round(Math.max(0, cap - load), 1),
      status: cap === 0 ? 'no_sales_capacity' : utilization > DEFAULTS.capacityUtilizationMax ? 'constrained' : 'available', basis: `avg SQLs/month over ${months.join(', ')}` };
  });
}

function decideCampaign(D, camp, ctx, cfg = DEFAULTS) {
  const bu = ctx.bus[camp.business_unit];
  const funnel = camp.funnel;
  const r = computeKpis(D, { campaign_id: camp.id, funnel });
  const K = r.kpis, curve = r.curve;
  const target = funnel === 'client' ? bu.target_cac_eur : bu.target_cost_per_placement_eur;
  const cac = funnel === 'client' ? K.cac.value : K.cost_per_placement.value;
  const marginal = funnel === 'client' ? K.marginal_cac.value : K.marginal_cost_per_placement.value;
  const customers = K.customers.value, months = r.rows, spend = K.spend.value;
  const minC = cfg.minCustomers[funnel];
  const cap = ctx.capacity.find((c) => c.country === camp.country);
  const saturated = curve.ok && ((isNum(curve.elasticity) && curve.elasticity < cfg.saturationElasticity) || (isNum(marginal) && isNum(cac) && marginal > cfg.saturationMarginalMultiple * cac));
  const evidence = { avgCost: cac, marginalCost: marginal, target, customers, months, spend, elasticity: curve.elasticity ?? null, r2: curve.r2 ?? null, saturated, capacityStatus: funnel === 'client' ? cap.status : 'not_applicable', capacityUtilization: funnel === 'client' ? cap.utilization : null, currentMonthlySpend: curve.currentMonthlySpend,
    costToTarget: isNum(cac) && isNum(target) ? round(cac / target, 2) : null, marginalToTarget: isNum(marginal) && isNum(target) ? round(marginal / target, 2) : null };
  const reasons = [];
  let decision;

  if (!isNum(target)) { decision = 'HOLD'; reasons.push({ code: 'no_target_defined', text: `No cost target defined for ${bu.name} (${funnel === 'candidate' ? 'self-serve' : 'sales-led'} funnel): the engine cannot judge efficiency.` }); }
  else if (months < cfg.minMonths || customers < minC) {
    if (months >= cfg.minMonths && spend >= cfg.stopCostMultiple * target && (!isNum(cac) || cac > 2 * target)) {
      decision = 'STOP'; reasons.push({ code: 'expensive_without_evidence', text: `${months} months and €${eurTxt(spend)} spent (≥ ${cfg.stopCostMultiple}× target) with ${customers} result(s): average cost ${isNum(cac) ? '€' + eurTxt(cac) : 'undefined'} vs target €${eurTxt(target)}.` });
    } else {
      decision = 'TEST'; reasons.push({ code: 'insufficient_sample', text: `Sample too small to judge (${customers}/${minC} results, ${months}/${cfg.minMonths} months). Keep at test budget and define a stop rule.` });
      if (isNum(cac)) reasons.push({ code: 'early_signal', text: `Early average cost €${eurTxt(cac)} vs target €${eurTxt(target)} (${cac <= target ? 'promising' : 'above target'}; not conclusive).` });
    }
  } else if (cac > cfg.optimizeBand * target) {
    const launch = ctx.countries && ['launch', 'test'].includes((ctx.countries[camp.country] || {}).entry_status) && months < cfg.launchProtectionMonths;
    decision = (isNum(marginal) && marginal <= target) || launch ? 'OPTIMIZE' : 'STOP';
    reasons.push({ code: 'cost_far_above_target', text: `Average cost €${eurTxt(cac)} is ${round(cac / target, 2)}× the €${eurTxt(target)} target over ${customers} results.` });
    if (isNum(marginal) && marginal <= target) reasons.push({ code: 'marginal_below_target', text: `Marginal cost €${eurTxt(marginal)} is below target: reduce spend toward the efficient zone rather than stop.` });
    else if (launch) reasons.push({ code: 'launch_phase_protection', text: `${camp.country} is in its launch phase (${months} of ${cfg.launchProtectionMonths} protected months; recent cohorts still maturing): optimise and review at month ${cfg.launchProtectionMonths} instead of stopping.` });
  } else if (cac > target) {
    decision = 'OPTIMIZE'; reasons.push({ code: 'cost_above_target', text: `Average cost €${eurTxt(cac)} is above the €${eurTxt(target)} target (within ${cfg.optimizeBand}×): fix targeting/creative/landing before adding budget.` });
  } else {
    reasons.push({ code: 'average_within_target', text: `Average cost €${eurTxt(cac)} ≤ target €${eurTxt(target)} over ${customers} results.` });
    if (!curve.ok && curve.reason.code === 'non_positive_elasticity') { decision = 'OPTIMIZE'; reasons.push({ code: 'saturated_no_response', text: `${curve.reason.explanation} Do not add budget; test creative/audience refresh.` }); }
    else if (!curve.ok) { decision = 'TEST'; reasons.push({ code: curve.reason.code, text: `${curve.reason.explanation} Run a controlled +20% spend step-test to measure the marginal response before scaling.` }); }
    else if (saturated || (isNum(marginal) && marginal > cfg.marginalTolerance * target)) {
      decision = 'OPTIMIZE';
      reasons.push({ code: 'marginal_above_target', text: `Marginal cost €${eurTxt(marginal)} at current spend (elasticity ${curve.elasticity}) is ${round(marginal / target, 2)}× target: the next euro is far less efficient than the average one. Do not scale; reallocate the increment.` });
    } else if (funnel === 'client' && cap.status !== 'available') {
      decision = 'HOLD'; reasons.push({ code: 'sales_capacity_constrained', text: `${camp.country} sales capacity is ${cap.status === 'no_sales_capacity' ? 'zero' : `at ${round(cap.utilization * 100, 0)}% utilisation`}: more leads would not be worked. Scale after capacity is added.` });
    } else { decision = 'SCALE'; reasons.push({ code: 'marginal_within_target', text: `Marginal cost €${eurTxt(marginal)} stays within ${cfg.marginalTolerance}× target and capacity is available.` }); }
  }

  const confidence = customers >= 2 * minC && months >= 6 && (curve.r2 ?? 0) >= 0.5 ? 'high' : customers >= minC && months >= cfg.minMonths ? 'medium' : 'low';
  return { campaign_id: camp.id, name: camp.name, country: camp.country, channel: camp.channel, business_unit: camp.business_unit, funnel, decision, confidence, reasons, evidence, autoApply: false, status: 'proposal_requires_approval' };
}

function decisions(D, cfg = DEFAULTS) {
  const ctx = { bus: byId(D.businessUnits), countries: byId(D.countries), capacity: capacity(D, cfg) };
  return { capacity: ctx.capacity, decisions: D.campaigns.filter((c) => c.status === 'active').map((c) => decideCampaign(D, c, ctx, cfg)) };
}

/** Value of one result for the optimiser objective. */
function unitValue(D, camp) {
  if (camp.funnel === 'candidate') return 1; // maximise placements
  const rev = D.revenue.filter((r) => r.business_unit === camp.business_unit);
  const gmMonth = rev.length ? sum(rev, (r) => r.gross_margin_eur) / rev.length : 0;
  return gmMonth > 0 ? gmMonth * 12 : 1; // 12-month gross margin per new client; without revenue history, maximise new clients
}

/**
 * Greedy marginal allocation within a funnel pool.
 * budget: total monthly budget for the pool. Returns proposal rows + diagnostics.
 */
function optimize(D, decisionList, funnel, budget, cfg = DEFAULTS) {
  const camps = byId(D.campaigns);
  cfg = { ...DEFAULTS, ...cfg };
  const caps = Object.fromEntries(capacity(D, cfg).map((c) => [c.country, c]));
  const items = decisionList.filter((d) => d.funnel === funnel).map((d) => {
    const camp = camps[d.campaign_id];
    const k = computeKpis(D, { campaign_id: d.campaign_id, funnel });
    const curve = k.curve;
    const current = curve.currentMonthlySpend || 0;
    const sqlRate = k.kpis.leads.value > 0 ? k.kpis.sqls.value / k.kpis.leads.value : 0;
    const l2c = k.kpis.leads.value > 0 ? k.kpis.customers.value / k.kpis.leads.value : 0;
    let min, max;
    switch (d.decision) {
      case 'STOP': min = 0; max = 0; break;
      case 'TEST': { const t = Math.max(current, (D.channels.find((c) => c.id === camp.channel) || {}).min_test_budget_eur || 0); min = t; max = t; break; }
      case 'HOLD': min = current; max = d.reasons.some((r) => r.code === 'sales_capacity_constrained') ? current * (1 + cfg.maxIncrease) : current; break;
      case 'OPTIMIZE': min = current * (1 - cfg.maxCut); max = current; break;
      default: min = current; max = current * (1 + cfg.maxIncrease);
    }
    return { d, camp, curve, current, min: round(min, 0), max: round(max, 0), alloc: round(min, 0), sqlRate, l2c, value: unitValue(D, camp), pool: d.decision === 'TEST' ? 'exploration' : 'exploitation' };
  });
  const exploration = items.filter((i) => i.pool === 'exploration');
  const explorationSpend = sum(exploration, (i) => i.alloc);
  const explorationTarget = round(budget * cfg.explorationShare, 0);
  const floor = sum(items.filter((i) => i.pool === 'exploitation'), (i) => i.alloc);
  let remaining = budget - explorationSpend - floor;
  const notes = [];
  if (explorationSpend < explorationTarget) notes.push(`Exploration reserve: €${explorationTarget} targeted (${cfg.explorationShare * 100}%), €${round(explorationSpend, 0)} used by TEST campaigns; €${round(explorationTarget - explorationSpend, 0)} kept unallocated for new tests (see Experimentation Engine).`);
  remaining -= Math.max(0, explorationTarget - explorationSpend);
  if (remaining < 0) notes.push(`Budget €${budget} is below the sum of floors (€${round(floor + explorationSpend, 0)}); floors kept, no increment allocated.`);

  const sqlUsed = {};
  for (const i of items) { const l = predictLeads(i.curve, i.alloc); sqlUsed[i.camp.country] = (sqlUsed[i.camp.country] || 0) + (isNum(l) ? l : 0) * i.sqlRate; }
  const capLimit = (country) => (funnel === 'client' ? caps[country].sqlCapacityPerMonth : Infinity);
  const gain = (i) => {
    if (!i.curve.ok || i.alloc + cfg.step > i.max) return -1;
    const dl = predictLeads(i.curve, i.alloc + cfg.step) - predictLeads(i.curve, i.alloc);
    if (funnel === 'client' && sqlUsed[i.camp.country] + dl * i.sqlRate > capLimit(i.camp.country)) return -1;
    return dl * i.l2c * i.value;
  };
  let guard = 0;
  while (remaining >= cfg.step && guard++ < 10000) {
    let best = null, bestGain = 0;
    for (const i of items) { if (i.pool !== 'exploitation') continue; const g = gain(i); if (g > bestGain) { bestGain = g; best = i; } }
    if (!best) break;
    const dl = predictLeads(best.curve, best.alloc + cfg.step) - predictLeads(best.curve, best.alloc);
    sqlUsed[best.camp.country] += dl * best.sqlRate;
    best.alloc += cfg.step; remaining -= cfg.step;
  }
  const unallocated = round(Math.max(0, remaining), 0) + Math.max(0, explorationTarget - explorationSpend);
  if (remaining >= cfg.step) notes.push(`€${eurTxt(remaining)} could not be placed: every eligible campaign hit its +${cfg.maxIncrease * 100}% cap, its saturation point or its country's sales capacity. Unallocated budget is a signal, not an error.`);

  const proj = (i, spend) => { const l = predictLeads(i.curve, spend); return isNum(l) ? { leads: round(l, 1), results: round(l * i.l2c, 2) } : { leads: null, results: null }; };
  const rows = items.map((i) => {
    const a = proj(i, i.current), b = proj(i, i.alloc);
    return { campaign_id: i.camp.id, name: i.camp.name, country: i.camp.country, channel: i.camp.channel, decision: i.d.decision, pool: i.pool, currentMonthly: round(i.current, 0), proposedMonthly: round(i.alloc, 0), delta: round(i.alloc - i.current, 0), deltaPct: i.current > 0 ? round((i.alloc - i.current) / i.current, 3) : null, bounds: [i.min, i.max], projectedCurrent: a, projectedProposed: b, curveAvailable: i.curve.ok };
  });
  const tot = (k) => round(sum(rows, (r) => (r[k] && isNum(r[k].results) ? r[k].results : 0)), 1);
  const spendCur = sum(rows, (r) => r.currentMonthly), spendProp = sum(rows, (r) => r.proposedMonthly);
  return {
    funnel, budget: round(budget, 0), rows, notes, unallocated: round(unallocated, 0), explorationReserve: explorationTarget,
    totals: { currentSpend: round(spendCur, 0), proposedSpend: round(spendProp, 0), currentResults: tot('projectedCurrent'), proposedResults: tot('projectedProposed'),
      projectedCostPerResult: tot('projectedProposed') > 0 ? round(spendProp / tot('projectedProposed'), 0) : null },
    capacityAfter: funnel === 'client' ? Object.entries(sqlUsed).map(([c, s]) => ({ country: c, projectedSqlPerMonth: round(s, 1), capacity: capLimit(c), utilization: capLimit(c) > 0 ? round(s / capLimit(c), 3) : null })) : null,
    autoApply: false, status: 'proposal_requires_approval', assumption: 'Response curves fitted on 2025-12→2026-11 synthetic history; projections are model outputs, not forecasts of real results.',
  };
}

function scenarios(D, decisionList, funnel = 'client', cfg = DEFAULTS) {
  const base = sum(decisionList.filter((d) => d.funnel === funnel), (d) => d.evidence.currentMonthlySpend || 0);
  const list = [
    ['conservative', -0.15, {}, 'Budget −15%, current constraints'],
    ['base', 0, {}, 'Current budget, reallocated'],
    ['growth', 0.25, {}, 'Budget +25%, current constraints'],
    ['growth_plus_capacity', 0.25, { extraReps: { FR: 1, BE: 0.5 }, maxIncrease: 0.5 }, 'Budget +25%, +1 sales rep FR, +0.5 BE, increments up to +50% on SCALE/HOLD lines'],
  ];
  return list.map(([name, pct, over, label]) => {
    const o = optimize(D, decisionList, funnel, base * (1 + pct), { ...cfg, ...over });
    return { scenario: name, label, assumptions: over, budgetChangePct: pct, monthlyBudget: o.budget, allocatedSpend: o.totals.proposedSpend, unallocated: o.unallocated, projectedResults: o.totals.proposedResults, projectedCostPerResult: o.totals.projectedCostPerResult, capacity: o.capacityAfter, binding: o.notes };
  });
}

// ── Transferability between countries ──
const LOCAL_NOTES = {
  DE: ['Works councils (Betriebsrat) often co-decide on HR software: plan a data-protection (DSGVO) pack and German hosting answer before demos.'],
  BE: ['Bilingual market: plan FR and NL creative and landing pages.'],
  PL: ['Localise payroll rules (ZUS) and invoicing in PLN before launch.'],
  IT: ['Localise payroll rules and e-invoicing (SdI) before launch.'],
  ES: ['Localise payroll rules (Seguridad Social) before launch.'],
};

/** Market similarity between two countries on the synthetic indices (0–1). */
function marketSimilarity(src, t) {
  return 1 - (Math.abs(src.demand_index - t.demand_index) + Math.abs(src.competition_index - t.competition_index) + Math.abs(src.digital_maturity_index - t.digital_maturity_index)) / 300;
}
/** Local adaptations needed to move a campaign/playbook from src to t (shared by V1 transfers and V2 playbooks). */
function localAdaptations(src, t) {
  const out = [];
  if (!t.languages.some((l) => src.languages.includes(l))) out.push(`Native ${t.languages.join('/').toUpperCase()} copy and landing page (translation alone is not enough for search intent).`);
  if (t.currency !== src.currency) out.push(`Local currency (${t.currency}) in offers and budgets.`);
  if (Math.abs(t.cpc_index - src.cpc_index) >= 15) out.push(`Recalibrate bids: CPC index ${t.cpc_index} vs ${src.cpc_index} in ${src.id} (synthetic index).`);
  if (t.regulatory_complexity_index >= 70) out.push('Regulatory review before launch (complexity index ≥ 70).');
  out.push(...(LOCAL_NOTES[t.id] || []));
  return out;
}

function transferability(D, decisionList) {
  const C = byId(D.countries), camps = byId(D.campaigns);
  const caps = byId(capacity(D).map((c) => ({ ...c, id: c.country })));
  const sources = decisionList.filter((d) => d.funnel === 'client' && isNum(d.evidence.avgCost) && isNum(d.evidence.target) && d.evidence.avgCost <= d.evidence.target && d.evidence.customers >= DEFAULTS.minCustomers.client);
  const active = D.countries.filter((c) => c.active).length;
  const out = [];
  for (const s of sources) {
    const src = C[s.country], camp = camps[s.campaign_id];
    const channelProvenIn = uniq(decisionList.filter((d) => d.channel === s.channel && d.funnel === 'client' && ['SCALE', 'OPTIMIZE', 'HOLD'].includes(d.decision) && d.evidence.avgCost <= d.evidence.target).map((d) => d.country));
    for (const t of D.countries) {
      if (t.id === s.country) continue;
      const existing = D.campaigns.find((c) => c.country === t.id && c.channel === s.channel && c.business_unit === s.business_unit && c.funnel === 'client');
      const sim = marketSimilarity(src, t);
      const channelEvidence = Math.min(1, channelProvenIn.length / Math.max(1, active));
      const sampleConfidence = s.confidence === 'high' ? 1 : s.confidence === 'medium' ? 0.7 : 0.4;
      const sharedLang = t.languages.some((l) => src.languages.includes(l));
      const language = sharedLang ? 1 : 0.6;
      const regGap = Math.abs(src.regulatory_complexity_index - t.regulatory_complexity_index) / 100;
      const parts = [
        { factor: 'market_similarity', value: round(sim, 3), weight: 0.30 }, { factor: 'channel_evidence', value: round(channelEvidence, 3), weight: 0.20 },
        { factor: 'source_confidence', value: sampleConfidence, weight: 0.20 }, { factor: 'language_proximity', value: language, weight: 0.15 },
        { factor: 'regulatory_proximity', value: round(1 - regGap, 3), weight: 0.15 },
      ];
      const score = round(100 * sum(parts, (p) => p.value * p.weight), 1);
      const blockers = [], adaptations = [];
      const cap = caps[t.id];
      if (cap.status === 'no_sales_capacity') blockers.push('No sales capacity in this market: leads would not be worked.');
      if (existing) continue; // already running there: judged on its own data, not transferred
      adaptations.push(...localAdaptations(src, t));
      adaptations.push(`Rebuild audience ${camp.audience_id ? camp.audience_id.replace(src.id, t.id) : ''} with local keywords and job titles; do not reuse ${src.id} lists.`.replace('  ', ' '));
      const level = blockers.length ? 'blocked' : score >= 70 ? 'pilot' : score >= 55 ? 'prepare' : 'not_now';
      out.push({ source_campaign_id: s.campaign_id, sourceCountry: s.country, targetCountry: t.id, channel: s.channel, business_unit: s.business_unit, score, parts, level, blockers, adaptations, suggestedPilotBudget: (D.channels.find((c) => c.id === s.channel) || {}).min_test_budget_eur || null, sourceEvidence: { avgCac: s.evidence.avgCost, customers: s.evidence.customers, confidence: s.confidence } });
    }
  }
  const best = {};
  for (const x of out) { const k = `${x.targetCountry}|${x.channel}|${x.business_unit}`; if (!best[k] || best[k].score < x.score) best[k] = x; }
  return Object.values(best).sort((a, b) => b.score - a.score);
}

module.exports = { DEFAULTS, capacity, decisions, decideCampaign, optimize, scenarios, transferability, unitValue, LOCAL_NOTES, marketSimilarity, localAdaptations };
