/*
 * Growth Playbook Factory — reusable growth processes with a lifecycle.
 * Results are never stored on the playbook: they are recomputed from the linked
 * campaigns / programmes with the same KPI engine as every other view.
 */
'use strict';
const { round, sum, isNum, byId } = require('./util.cjs');
const { computeKpis } = require('./kpi.cjs');
const { allocate } = require('./finops.cjs');
const outbound = require('./outbound.cjs');
const scale = require('./scale.cjs');

const LIFECYCLE = ['idea', 'hypothesis', 'build', 'test', 'measure', 'validate', 'stack', 'scale', 'monitor', 'retire'];

/** Allowed: next stage, retire from anywhere, back to test from measure/validate/monitor. */
function canTransition(from, to) {
  const i = LIFECYCLE.indexOf(from), j = LIFECYCLE.indexOf(to);
  if (i < 0 || j < 0) return { ok: false, reason: 'unknown_stage' };
  if (from === 'retire') return { ok: false, reason: 'retired playbooks are archived; duplicate to restart' };
  if (to === 'retire' || j === i + 1) return { ok: true };
  if (to === 'test' && ['measure', 'validate', 'monitor'].includes(from)) return { ok: true };
  return { ok: false, reason: `${from} → ${to} skips required stages` };
}

function results(D, pb) {
  const camps = (pb.linked_campaigns || []).filter((id) => D.campaigns.some((c) => c.id === id));
  const out = { metrics: {}, source: null };
  if (pb.channel === 'outbound') {
    const f = outbound.funnel(D, { country: 'FR', status: 'live' });
    const st = Object.fromEntries(f.stages.map((s) => [s.key, s]));
    out.metrics.cost_per_opportunity = st.opportunities.volume ? { value: round(f.totalCost / st.opportunities.volume, 0), unit: 'EUR' } : { value: null, reason: 'No opportunity yet.' };
    out.metrics.opportunities = { value: st.opportunities.volume, unit: 'count' };
    out.metrics.meetings = { value: st.meetings.volume, unit: 'count' };
    out.source = 'outbound funnel (FR live)';
  } else if (camps.length) {
    const funnel = D.campaigns.find((c) => c.id === camps[0]).funnel;
    const k = computeKpis(D, { campaign_id: camps, funnel }).kpis;
    const pick = funnel === 'client' ? ['spend', 'customers', 'cac', 'marginal_cac', 'cpl'] : ['spend', 'customers', 'cost_per_placement', 'marginal_cost_per_placement'];
    for (const id of pick) out.metrics[id] = { value: k[id].value, unit: k[id].unit, reason: k[id].reason ? k[id].reason.explanation : null };
    out.source = `KPI engine on ${camps.join(', ')}`;
  } else if ((pb.linked_events || []).length) {
    const ev = D.events.filter((e) => pb.linked_events.includes(e.id));
    out.metrics.leads = { value: sum(ev, (e) => e.leads), unit: 'count' };
    out.metrics.opportunities = { value: sum(ev, (e) => e.opportunities), unit: 'count' };
    out.metrics.cost = { value: sum(ev, (e) => e.cost_eur), unit: 'EUR' };
    out.source = `events ${pb.linked_events.join(', ')}`;
  } else out.source = null;
  if (!out.source) out.reason = 'No linked data yet: the playbook is a hypothesis, results will appear when campaigns, events or programmes are linked.';
  return out;
}

function costs(D, pb) {
  const camps = new Set(pb.linked_campaigns || []);
  const L = allocate((D.costLedger || []).filter((l) => (l.campaign_id && camps.has(l.campaign_id)) || (pb.channel === 'outbound' && l.channel === 'outbound') || (pb.channel === 'partnerships' && l.channel === 'partnerships') || ((pb.linked_events || []).includes(l.program))));
  return { total: round(sum(L, (l) => l.marketing_eur), 0), byCategory: Object.entries(L.reduce((m, l) => { m[l.category] = (m[l.category] || 0) + l.marketing_eur; return m; }, {})).map(([k, v]) => ({ category: k, total: round(v, 0) })).sort((a, b) => b.total - a.total) };
}

function evaluateCriteria(D, pb, res) {
  const bus = byId(D.businessUnits);
  const primaryBu = Object.values(bus).find((b) => b.primary) || bus.temp;
  const target = primaryBu ? primaryBu.target_cac_eur : null;
  return (pb.success_criteria || []).map((c) => {
    const m = res.metrics[c.metric];
    let threshold = null;
    if (/business-unit target/.test(c.threshold)) threshold = c.metric === 'cost_per_placement' ? (primaryBu || {}).target_cost_per_placement_eur : target;
    else if (/1\.25× target/.test(c.threshold)) threshold = target * 1.25;
    else if (/€/.test(c.threshold)) threshold = Number(c.threshold.replace(/[^0-9.]/g, ''));
    if (!m || !isNum(m.value) || !isNum(threshold)) return { ...c, status: 'not_measurable', value: m ? m.value : null, thresholdValue: threshold, reason: !m ? 'Metric not produced by linked data.' : 'Threshold or value missing.' };
    const ok = c.operator === '<=' ? m.value <= threshold : m.value >= threshold;
    return { ...c, status: ok ? 'met' : 'not_met', value: m.value, thresholdValue: threshold };
  });
}

const STAGE_EVIDENCE = { scale: 1, stack: 1, monitor: 0.8, validate: 0.7, measure: 0.5, test: 0.4, build: 0.2, hypothesis: 0.1, idea: 0.05, retire: 0 };
const MATURITY = { mature: 1, established: 0.85, launch: 0.6, test: 0.4, candidate: 0.2 };

/** Transfer score for a playbook (V2): market, language, regulation, commercial maturity, data availability, operational capacity, evidence. */
function transferScore(D, pb, targetId) {
  const C = byId(D.countries), src = C[pb.countries[0]], t = C[targetId];
  const caps = Object.fromEntries(scale.capacity(D).map((c) => [c.country, c]));
  const providers = (D.outboundDims || {}).providers || [];
  const dataAvail = pb.channel === 'outbound' ? Math.min(1, providers.filter((p) => p.countries.includes(targetId)).length / Math.max(1, providers.length)) : t.digital_maturity_index / 100;
  const cap = caps[targetId];
  const parts = [
    { factor: 'market_similarity', value: round(scale.marketSimilarity(src, t), 3), weight: 0.2 },
    { factor: 'language_proximity', value: t.languages.some((l) => src.languages.includes(l)) ? 1 : 0.6, weight: 0.1 },
    { factor: 'regulatory_proximity', value: round(1 - Math.abs(src.regulatory_complexity_index - t.regulatory_complexity_index) / 100, 3), weight: 0.1 },
    { factor: 'commercial_maturity', value: MATURITY[t.entry_status] ?? 0.2, weight: 0.15 },
    { factor: 'data_availability', value: round(dataAvail, 3), weight: 0.15 },
    { factor: 'operational_capacity', value: cap.status === 'available' ? 1 : cap.status === 'constrained' ? 0.4 : 0, weight: 0.15 },
    { factor: 'playbook_evidence', value: STAGE_EVIDENCE[pb.lifecycle_stage] ?? 0, weight: 0.15 },
  ];
  const score = round(100 * sum(parts, (p) => p.value * p.weight), 1);
  const blockers = [];
  if (cap.status === 'no_sales_capacity') blockers.push(`No sales capacity in ${t.name}: leads would not be worked.`);
  if (pb.lifecycle_stage === 'retire') blockers.push('Retired playbook: not transferable.');
  if (['idea', 'hypothesis', 'build'].includes(pb.lifecycle_stage)) blockers.push('Not yet proven in its source market.');
  return { target: targetId, score, parts, blockers, level: blockers.length ? 'blocked' : score >= 70 ? 'pilot' : score >= 55 ? 'prepare' : 'not_now' };
}

/** Duplicate a playbook to a new market: a new DRAFT version with the adaptations required. */
function duplicate(D, pb, targetId) {
  const C = byId(D.countries);
  const src = C[pb.countries[0]], t = C[targetId];
  if (!t) return { ok: false, reason: `Unknown country ${targetId}` };
  if (pb.countries.includes(targetId)) return { ok: false, reason: `${pb.id} already runs in ${targetId}.` };
  const score = transferScore(D, pb, targetId);
  const adaptations = [...scale.localAdaptations(src, t), ...(pb.replication_conditions || []).map((r) => `Replication condition: ${r}`)];
  if (pb.channel === 'outbound') adaptations.push(`Data coverage: ${((D.outboundDims || {}).providers || []).filter((p) => p.countries.includes(targetId)).map((p) => p.name).join(', ') || 'no configured provider covers this country'}.`);
  const draft = { ...pb, id: `${pb.id}-${targetId}`, parent_id: pb.id, name: `${pb.name} · ${t.name} (draft)`, countries: [targetId], lifecycle_stage: 'hypothesis', version: '0.1', linked_campaigns: [], linked_experiments: [], owner: `${pb.owner} + local lead ${targetId}` };
  return { ok: true, draft, transfer: score, adaptations, status: 'draft_requires_approval', autoApply: false };
}

function run(D) {
  const list = (D.playbooks || []).map((pb) => {
    const res = results(D, pb);
    const criteria = evaluateCriteria(D, pb, res);
    const targets = D.countries.filter((c) => !pb.countries.includes(c.id)).map((c) => transferScore(D, pb, c.id)).sort((a, b) => b.score - a.score);
    return { ...pb, results: res, costs: costs(D, pb), criteria, readyToScale: criteria.length > 0 && criteria.every((c) => c.status === 'met') && ['validate', 'stack', 'scale'].includes(pb.lifecycle_stage), nextStage: LIFECYCLE[LIFECYCLE.indexOf(pb.lifecycle_stage) + 1] || null, transferTargets: targets };
  });
  return { lifecycle: LIFECYCLE, playbooks: list, byStage: LIFECYCLE.map((s) => ({ stage: s, count: list.filter((p) => p.lifecycle_stage === s).length })) };
}

module.exports = { run, LIFECYCLE, canTransition, results, evaluateCriteria, transferScore, duplicate };
