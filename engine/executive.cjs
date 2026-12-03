/*
 * GOVERN — Executive Command Center, risk register, approval queue, executive
 * report and job-coverage matrix. Pure aggregation of engine outputs: no KPI is
 * re-computed here with a different formula.
 */
'use strict';
const { round, sum, isNum, uniq } = require('./util.cjs');

const fmt = (v) => (isNum(v) ? (v < 0 ? '−' : '') + Math.round(Math.abs(v)).toLocaleString('en-GB') : 'n/a');

function objectivesVsResults(D, V1) {
  return (D.objectives || []).map((o) => {
    const c = V1.audit.byCountry.find((x) => x.country === o.country) || { client: {}, candidate: {} };
    const val = (k, f = 'client') => (c[f][k] ? c[f][k].value : null);
    const row = (metric, actual, target, better) => ({ metric, actual, target, attainment: isNum(actual) && target ? round(actual / target, 3) : null, status: !isNum(actual) ? 'no_data' : better === 'low' ? (actual <= target ? 'on_track' : 'behind') : actual >= target ? 'on_track' : actual >= 0.85 * target ? 'at_risk' : 'behind' });
    return { country: o.country, source: o.source, rows: [row('new_clients', val('customers'), o.new_clients_target, 'high'), row('pipeline_eur', val('pipeline_generated'), o.pipeline_target_eur, 'high'), row('paid_subscriptions', val('customers', 'candidate'), o.placements_target, 'high'), row('media_cac_eur', val('cac'), o.cac_cap_eur, 'low')] };
  });
}

function countryPerformance(D, V1, V2) {
  const led = V2.finops.registry.rows;
  return V1.audit.byCountry.map((c) => {
    const rev = D.revenue.filter((r) => r.country === c.country);
    const direct = sum(led.filter((l) => l.country === c.country), (l) => l.marketing_eur);
    const pbs = (D.playbooks || []).filter((p) => p.countries.includes(c.country) && !['retire', 'idea', 'hypothesis'].includes(p.lifecycle_stage)).map((p) => p.id);
    const cap = V1.budget.capacity.find((x) => x.country === c.country);
    return { country: c.country, name: c.name, directMarketingCost: round(direct, 0), pipeline: c.client.pipeline_generated ? c.client.pipeline_generated.value : null, revenue: round(sum(rev, (r) => r.revenue_eur), 0), grossMargin: round(sum(rev, (r) => r.gross_margin_eur), 0), newClients: c.client.customers ? c.client.customers.value : null, mediaCac: c.client.cac ? c.client.cac.value : null, placements: c.candidate.customers ? c.candidate.customers.value : null, channels: uniq(D.campaigns.filter((x) => x.country === c.country).map((x) => x.channel)), activePlaybooks: pbs, salesCapacity: cap ? cap.status : null, capacityUtilization: cap ? cap.utilization : null, opportunities: V1.international.transfers.filter((t) => t.targetCountry === c.country && t.level === 'pilot').map((t) => t.source_campaign_id), drill: { view: 'scale-countries', filter: { country: c.country } } };
  });
}

function risks(D, V1, V2) {
  const R = [];
  const add = (severity, title, detail, source, drill) => R.push({ id: `RK-${String(R.length + 1).padStart(2, '0')}`, severity, title, detail, source, drill });
  const H = V1.handover;
  if (H.riskCounts.critical) add('critical', `${H.riskCounts.critical} marketing assets not owned by the company`, `${H.supportDaysLeft} days of paid freelance support left. ${H.ruptureRisks.slice(0, 3).map((r) => r.asset).join(', ')}…`, 'handover', { view: 'run-handover' });
  for (const c of V1.budget.capacity.filter((x) => x.status === 'constrained')) add('high', `Sales capacity ${c.country} at ${Math.round(c.utilization * 100)}%`, 'Additional leads in this market would not be worked; scaling is blocked by sales, not marketing.', 'budget.capacity', { view: 'scale-marginal' });
  const sat = V1.budget.averageVsMarginal.filter((x) => x.funnel === 'client' && isNum(x.gap) && x.gap >= 2);
  if (sat.length) add('high', `${sat.length} client campaign(s) saturated`, `Marginal cost ≥ 2× average on ${sat.map((s) => s.campaign_id).join(', ')}.`, 'budget.averageVsMarginal', { view: 'scale-marginal' });
  const st = V2.stack;
  for (const t of st.tools.filter((x) => x.owner !== 'company' && x.status !== 'planned')) add('high', `${t.name} owned by ${t.owner}`, t.risks || 'External ownership of a production tool.', 'stack', { view: 'build-stack' });
  for (const r of st.redundancies) add('medium', `Redundant tools: ${r.tools.join(' + ')}`, `Same function (${r.function}); consolidate or justify.`, 'stack', { view: 'build-stack' });
  const ob = V2.outbound.funnel.stages.find((s) => s.key === 'sequenced');
  if (ob.quality && ob.quality.value < 0.98) add('medium', `Outbound deliverability ${round(ob.quality.value * 100, 1)}%`, 'Below 98%: monitor bounces before adding mailboxes.', 'outbound', { view: 'run-outbound' });
  const fails = V2.finops.reconciliation.filter((x) => !x.ok);
  if (fails.length) add('critical', 'Cost reconciliation failed', fails.map((f) => f.label).join('; '), 'finops', { view: 'run-finops' });
  add('medium', 'All figures are simulated', 'Fictional company and synthetic data: decisions illustrate the method, not a real market.', 'meta', { view: 'home' });
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  return R.sort((a, b) => order[a.severity] - order[b.severity]);
}

function approvals(D, V1, V2, agents) {
  const A = [];
  const add = (type, title, rationale, requestedBy, impact, drill) => A.push({ id: `AP-${String(A.length + 1).padStart(3, '0')}`, type, title, rationale, requestedBy, impact, drill, status: 'pending' });
  for (const d of V1.budget.decisions.filter((x) => ['SCALE', 'STOP'].includes(x.decision))) add('budget_decision', `${d.decision} ${d.campaign_id}`, d.reasons.map((r) => r.text).join(' '), 'ledger', d.decision === 'STOP' ? `−€${fmt(d.evidence.currentMonthlySpend)}/month` : `up to +30% on €${fmt(d.evidence.currentMonthlySpend)}/month`, { view: 'scale-marginal' });
  for (const s of (D.sequences || []).filter((x) => x.status === 'draft_awaiting_approval')) add('outbound_pilot', `Launch outbound pilot ${s.country} (${s.id})`, 'List prepared and verified; copy must be rewritten by a native speaker before any send. Approving here does NOT send anything in this demo.', 'echo', `${(D.outboundFunnel || []).filter((o) => o.sequence_id === s.id).reduce((a, o) => a + o.outreach_prepared, 0)} contacts`, { view: 'run-sequences' });
  for (const c of V2.channels.decisions.filter((x) => ['SCALE', 'STOP'].includes(x.decision))) add('channel_allocation', `${c.decision} channel family: ${c.label}`, c.reasons.join(' '), 'ledger', null, { view: 'scale-channels' });
  for (const t of V1.international.transfers.filter((x) => x.level === 'pilot').slice(0, 3)) add('market_pilot', `Pilot ${t.source_campaign_id} → ${t.targetCountry}`, `Transfer score ${t.score}. ${t.adaptations.slice(0, 2).join(' ')}`, 'orbit', `test budget €${fmt(t.suggestedPilotBudget)}`, { view: 'scale-transfer' });
  for (const c of V1.handover.checklist.filter((x) => x.risk === 'critical').slice(0, 4)) add('handover', `Secure ${c.asset}`, c.actions[0], 'vision', 'before end of paid support', { view: 'run-handover' });
  for (const a of Object.values(agents || {})) for (const r of a.recommendations.slice(0, 2)) if (!A.some((x) => x.title === r.action)) add('agent_recommendation', r.action, r.rationale, a.agent, null, { view: 'build-workforce' });
  return A;
}

function commandCenter(D, V1, V2) {
  const k = V1.audit.company.client, kc = V1.audit.company.candidate, ue = V2.finops.unitEconomics;
  const gm = sum(D.revenue, (r) => r.gross_margin_eur), rev = sum(D.revenue, (r) => r.revenue_eur);
  const alloc = V1.budget.allocation.client;
  const lastGm = (() => { const ms = uniq(D.revenue.map((r) => r.month)).sort(); return sum(D.revenue.filter((r) => r.month === ms[ms.length - 1]), (r) => r.gross_margin_eur); })();
  const lastRev = (() => { const ms = uniq(D.revenue.map((r) => r.month)).sort(); return sum(D.revenue.filter((r) => r.month === ms[ms.length - 1]), (r) => r.revenue_eur); })();
  const churn = D.customers.filter((c) => c.churned_month).length / Math.max(1, D.revenue.length);
  const forecast = [1, 2, 3].map((h) => ({ horizon: `M+${h}`, newClients: round(alloc.totals.proposedResults, 1), gmRunRate: round(lastGm * Math.pow(1 - churn, h), 0), basis: 'base allocation projection + existing-client margin decayed by observed churn (model, not a commitment)' }));
  const kpis = [
    { id: 'new_clients', label: 'New B2B clients', value: k.customers.value, unit: 'count', drill: { view: 'run-paid' } },
    { id: 'pipeline', label: 'Pipeline generated', value: k.pipeline_generated.value, unit: 'EUR', drill: { view: 'run-crm' } },
    { id: 'revenue', label: 'Client revenue (observed)', value: round(rev, 0), unit: 'EUR', drill: { view: 'scale-countries' } },
    { id: 'arr', label: 'ARR run-rate (sales-led, observed)', value: round(lastRev * 12, 0), unit: 'EUR', drill: { view: 'scale-countries' } },
    { id: 'logo_churn', label: 'Monthly logo churn (observed)', value: round(churn, 4), unit: 'ratio', drill: { view: 'run-crm' } },
    { id: 'gross_margin', label: 'Gross margin (observed)', value: round(gm, 0), unit: 'EUR', drill: { view: 'scale-countries' } },
    { id: 'marketing_investment', label: 'Marketing investment (fully loaded)', value: V2.finops.registry.marketing, unit: 'EUR', drill: { view: 'run-finops' } },
    { id: 'contribution', label: 'Marketing contribution', value: ue.marketing_contribution.value, unit: 'EUR', drill: { view: 'run-finops' } },
    { id: 'roi', label: 'Marketing ROI', value: ue.marketing_roi.value, unit: 'ratio', drill: { view: 'run-finops' } },
    { id: 'media_cac', label: 'Media CAC', value: ue.media_cac.value, unit: 'EUR', drill: { view: 'run-paid' } },
    { id: 'loaded_cac', label: 'Marketing CAC (fully loaded)', value: ue.marketing_cac_fully_loaded.value, unit: 'EUR', drill: { view: 'run-finops' } },
    { id: 'full_cac', label: 'Full CAC incl. sales', value: ue.full_cac_incl_sales.value, unit: 'EUR', drill: { view: 'run-finops' } },
    { id: 'marginal_cac', label: 'Marginal CAC', value: ue.marginal_cac.value, unit: 'EUR', drill: { view: 'scale-marginal' } },
    { id: 'placements', label: 'Paid subscriptions (self-serve)', value: kc.customers.value, unit: 'count', drill: { view: 'run-paid' } },
    { id: 'budget_variance', label: 'Budget variance', value: V2.finops.budgetVariance.total.variance, unit: 'EUR', drill: { view: 'run-finops' } },
  ];
  return { kpis, objectives: objectivesVsResults(D, V1), countries: countryPerformance(D, V1, V2), forecast, allocation: { client: { budget: alloc.budget, proposed: alloc.totals.proposedSpend, unallocated: alloc.unallocated }, channels: V2.channels.allocation }, risks: risks(D, V1, V2), opportunities: [
    ...V1.budget.decisions.filter((d) => d.decision === 'SCALE').map((d) => ({ title: `Scale ${d.campaign_id}`, detail: d.reasons[d.reasons.length - 1].text, drill: { view: 'scale-marginal' } })),
    ...V2.channels.decisions.filter((d) => d.decision === 'SCALE').map((d) => ({ title: `Grow ${d.label}`, detail: d.reasons[0], drill: { view: 'scale-channels' } })),
    ...V2.playbooks.playbooks.filter((p) => p.transferTargets.some((t) => t.level === 'pilot')).map((p) => ({ title: `Duplicate ${p.id} to ${p.transferTargets.find((t) => t.level === 'pilot').target}`, detail: p.name, drill: { view: 'build-playbooks' } })),
  ], decisions: V1.reporting.decisionCounts, actionPlan: V1.reporting.roadmap.filter((r) => r.horizon === 'D30'), simulated: true };
}

function reportMarkdown(D, cc, V1) {
  const L = [`# Executive report · ${D.meta.company.name}`, '', `> SIMULATED DATA — fictional company, synthetic figures. As of ${D.meta.asOf}.`, '', '## Headline numbers', ...cc.kpis.map((k) => `- **${k.label}:** ${k.unit === 'EUR' ? (k.value < 0 ? '−€' + fmt(-k.value) : '€' + fmt(k.value)) : k.unit === 'ratio' ? (isNum(k.value) ? round(k.value * 100, 1) + '%' : 'n/a') : fmt(k.value)}`), '', '## Objectives vs results (demo targets)'];
  for (const o of cc.objectives) L.push(`- **${o.country}:** ${o.rows.map((r) => `${r.metric.replace(/_/g, ' ')} ${r.status.replace('_', ' ')} (${fmt(r.actual)} / ${fmt(r.target)})`).join(' · ')}`);
  L.push('', '## Top risks', ...cc.risks.slice(0, 6).map((r) => `- [${r.severity}] ${r.title}: ${r.detail}`), '', '## Recommended decisions (approval required)', ...Object.entries(cc.decisions).map(([d, n]) => `- ${d}: ${n} campaign(s)`), ...V1.reporting.headlines.map((h) => `- ${h.text}`), '', '## Next 30 days', ...cc.actionPlan.map((a) => `- ${a.title} — ${a.why}`), '', '_Generated by European Growth OS from engine outputs. Every figure is reproducible with `npm run demo`._');
  return L.join('\n') + '\n';
}

const RESPONSIBILITIES = [
  ['Take over an outsourced marketing activity', ['run-handover', 'govern-roadmap'], 'handover.run · roadmap D30', 'operational'],
  ['Run existing marketing operations', ['run-overview', 'run-paid', 'run-crm', 'run-inbound', 'run-brand', 'run-tasks'], 'modules 2,4,5,9', 'operational'],
  ['Build new acquisition engines', ['run-outbound', 'run-sequences', 'build-playbooks', 'build-experiments'], 'outbound.funnel · playbooks · experiments', 'operational (simulation & drafts; no real sending)'],
  ['Industrialise what works', ['build-playbooks', 'build-stack', 'build-workforce'], 'playbooks lifecycle · stack registry · workforce mapping', 'operational'],
  ['Replicate validated strategies across European markets', ['scale-transfer', 'scale-countries', 'scale-roadmap', 'build-playbooks'], 'scale.transferability · playbooks.duplicate', 'operational (synthetic market indices)'],
  ['Supervise a team of AI agents', ['build-workforce', 'build-mission', 'build-approvals'], 'workforce · agents validator · approval queue', 'operational (deterministic agents, not connected to an LLM)'],
  ['Steer the fully loaded cost of growth', ['run-finops', 'scale-channels', 'scale-budget'], 'finops.run · channels.run · budget', 'operational'],
  ['Present trade-offs and recommendations to general management', ['govern-command', 'govern-report', 'govern-risks'], 'executive.commandCenter · reportMarkdown', 'operational'],
  ['Manage brand, communication and events across countries', ['run-brand', 'run-tasks'], 'commsEvents · content', 'partial (calendar & events; brand guidelines are an inventory, not a tool)'],
  ['Budget ownership and allocation', ['scale-budget', 'scale-channels', 'scale-marginal'], 'scale.optimize · channels.allocateBudget', 'operational'],
];
function coverageMatrix() {
  return { source: 'Responsibilities listed in the project brief for a Head of Marketing Europe role. Replace with the exact wording of the job posting before sending.', rows: RESPONSIBILITIES.map(([responsibility, views, evidence, status]) => ({ responsibility, views, evidence, status })) };
}

module.exports = { commandCenter, reportMarkdown, coverageMatrix, approvals, risks, objectivesVsResults, RESPONSIBILITIES };
