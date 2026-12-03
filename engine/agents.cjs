/*
 * AI agents — contracts, deterministic fixture implementations, and validation.
 *
 * In fixture mode each agent is a deterministic function of its module output
 * (no LLM, no network). In live mode an LLM provider may draft the same contract
 * (runtime/providers.cjs); its output is accepted ONLY if validateAgentOutput()
 * passes: every claim cites evidence paths that resolve in the module output, and
 * every number in a statement must appear in that evidence. Otherwise it is rejected.
 */
'use strict';
const { isNum, round } = require('./util.cjs');
const { DECISIONS } = require('./schema.cjs');

// ── evidence paths: "a.b[2].c" or "list[key=value].field" ──
function getPath(obj, path) {
  const parts = String(path).match(/[^.[\]]+|\[[^\]]*\]/g) || [];
  let cur = obj;
  for (const p of parts) {
    if (cur === undefined || cur === null) return undefined;
    if (p.startsWith('[')) {
      const inner = p.slice(1, -1);
      if (/^\d+$/.test(inner)) cur = cur[Number(inner)];
      else { const [k, v] = inner.split('='); cur = Array.isArray(cur) ? cur.find((x) => String(x[k]) === v) : undefined; }
    } else cur = cur[p];
  }
  return cur;
}
const fmt = (v) => (isNum(v) ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-GB') : String(round(v, 2))) : String(v));
const pct = (v) => (isNum(v) ? `${round(v * 100, 1)}%` : 'n/a');

function mk(out) {
  const ev = (ref) => { const value = getPath(out, ref); return { ref, value: value && typeof value === 'object' && 'value' in value ? value.value : value }; };
  return { ev };
}

// ── contracts ──
const OUTPUT_CONTRACT = {
  type: 'object', required: ['agent', 'module', 'provider', 'findings', 'recommendations', 'hypotheses', 'dataGaps'],
  properties: {
    agent: { type: 'string' }, module: { type: 'string' }, provider: { type: 'string' },
    findings: { type: 'array', items: { type: 'object', required: ['id', 'statement', 'evidence'], properties: { id: { type: 'string' }, statement: { type: 'string' }, severity: { enum: ['info', 'warning', 'critical'] }, evidence: { type: 'array', minItems: 1, items: { type: 'object', required: ['ref'], properties: { ref: { type: 'string' }, value: {} } } } } } },
    recommendations: { type: 'array', items: { type: 'object', required: ['id', 'action', 'rationale', 'evidence', 'requiresApproval'], properties: { id: { type: 'string' }, action: { type: 'string' }, decision: { enum: [...DECISIONS, null] }, rationale: { type: 'string' }, evidence: { type: 'array', minItems: 1 }, requiresApproval: { const: true } } } },
    hypotheses: { type: 'array', items: { type: 'object', required: ['id', 'statement', 'metric', 'threshold', 'horizonDays'], properties: { id: { type: 'string' }, statement: { type: 'string' }, metric: { type: 'string' }, threshold: { type: 'string' }, horizonDays: { type: 'integer', minimum: 1 } } } },
    dataGaps: { type: 'array', items: { type: 'string' } },
  },
};

// ── deterministic agent implementations (fixture provider) ──
const IMPL = {
  handover(out) {
    const { ev } = mk(out);
    const crit = out.checklist.filter((c) => c.risk === 'critical');
    return {
      findings: [
        { id: 'F1', severity: out.riskCounts.critical ? 'critical' : 'info', statement: `${out.riskCounts.critical} critical and ${out.riskCounts.high} high-risk assets; ${out.supportDaysLeft} days of paid support left.`, evidence: [ev('riskCounts.critical'), ev('riskCounts.high'), ev('supportDaysLeft')] },
        ...out.ruptureRisks.slice(0, 4).map((r, i) => ({ id: `F${i + 2}`, severity: 'critical', statement: `${r.asset}: ${r.what_breaks}`, evidence: [ev(`ruptureRisks[assetId=${r.assetId}].what_breaks`)] })),
      ],
      recommendations: crit.map((c, i) => ({ id: `R${i + 1}`, action: `${c.asset}: ${c.actions[0]}`, decision: null, rationale: `Risk ${c.risk}; due ${c.due}.`, evidence: [ev(`checklist[assetId=${c.assetId}].risk`), ev(`checklist[assetId=${c.assetId}].asset`), ev(`checklist[assetId=${c.assetId}].actions`)], requiresApproval: true })),
      hypotheses: [{ id: 'HY1', statement: 'Once tracking assets are company-owned and documented, platform and CRM lead counts reconcile.', metric: 'lead_reconciliation_gap', threshold: '≤ 2% monthly', horizonDays: 30 }],
      dataGaps: out.dataGaps.map((g) => g.text),
    };
  },
  audit(out) {
    const { ev } = mk(out);
    const c = out.company.client;
    const failed = out.dataQuality.checks.filter((x) => x.ok === false);
    const attr = out.attribution.byChannel.map((x) => ({ ...x, gap: x.last_touch ? x.first_touch / x.last_touch : null })).filter((x) => isNum(x.gap)).sort((a, b) => b.gap - a.gap)[0];
    return {
      findings: [
        { id: 'F1', severity: 'info', statement: `Media CAC €${fmt(c.cac.value)}; fully loaded €${fmt(c.cac_fully_loaded.value)}.`, evidence: [ev('company.client.cac'), ev('company.client.cac_fully_loaded')] },
        { id: 'F2', severity: 'warning', statement: `Marginal CAC €${fmt(c.marginal_cac.value)} vs average €${fmt(c.cac.value)}.`, evidence: [ev('company.client.marginal_cac'), ev('company.client.cac')] },
        ...failed.map((f, i) => ({ id: `F${i + 3}`, severity: 'warning', statement: `Data quality check failed: ${f.label} — ${f.detail}`, evidence: [ev(`dataQuality.checks[id=${f.id}].ok`), ev(`dataQuality.checks[id=${f.id}].detail`)] })),
        ...(attr ? [{ id: 'FA', severity: 'info', statement: `${attr.channel}: first-touch revenue €${fmt(attr.first_touch)} vs last-touch €${fmt(attr.last_touch)}; last-touch undervalues it as an opener.`, evidence: [ev(`attribution.byChannel[channel=${attr.channel}].first_touch`), ev(`attribution.byChannel[channel=${attr.channel}].last_touch`)] }] : []),
      ],
      recommendations: failed.map((f, i) => ({ id: `R${i + 1}`, action: `Fix data source for “${f.label}” before using affected KPIs for decisions.`, decision: null, rationale: f.detail, evidence: [ev(`dataQuality.checks[id=${f.id}].detail`)], requiresApproval: true })),
      hypotheses: attr ? [{ id: 'HY1', statement: `${attr.channel} creates demand converted later by search; cutting it would reduce search-attributed customers.`, metric: 'customers_with_first_touch_' + attr.channel, threshold: 'holdout difference significant at α=0.05', horizonDays: 60 }] : [],
      dataGaps: out.dataQuality.checks.filter((x) => x.ok === null).map((x) => x.detail),
    };
  },
  market(out) {
    const { ev } = mk(out);
    const top = out.countries.slice(0, 3);
    return {
      findings: top.map((c, i) => ({ id: `F${i + 1}`, severity: 'info', statement: `${c.name}: attractiveness ${c.attractiveness} (synthetic indices), status ${c.entry_status}.`, evidence: [ev(`countries[id=${c.id}].attractiveness`), ev(`countries[id=${c.id}].entry_status`)] })),
      recommendations: out.countries.filter((c) => !c.active).map((c, i) => ({ id: `R${i + 1}`, action: `Replace synthetic indices for ${c.name} with sourced market data before any entry decision.`, decision: 'HOLD', rationale: 'Fixture indices are not market evidence.', evidence: [ev(`countries[id=${c.id}].indicesAreSynthetic`)], requiresApproval: true })),
      hypotheses: [],
      dataGaps: ['All market indices are synthetic in fixture mode.'],
    };
  },
  acquisition(out) {
    const { ev } = mk(out);
    const cl = out.campaigns.filter((c) => c.funnel === 'client' && c.kpis.cac && isNum(c.kpis.cac.value)).sort((a, b) => a.kpis.cac.value - b.kpis.cac.value);
    const best = cl[0], worst = cl[cl.length - 1];
    return {
      findings: [
        { id: 'F1', severity: 'info', statement: `Lowest client CAC: ${best.id} at €${fmt(best.kpis.cac.value)}.`, evidence: [ev(`campaigns[id=${best.id}].kpis.cac`)] },
        { id: 'F2', severity: 'warning', statement: `Highest client CAC: ${worst.id} at €${fmt(worst.kpis.cac.value)}.`, evidence: [ev(`campaigns[id=${worst.id}].kpis.cac`)] },
        { id: 'F3', severity: 'warning', statement: `${out.audienceOwnership.outsideCompany} of ${out.audienceOwnership.total} audiences sit outside company ownership.`, evidence: [ev('audienceOwnership.outsideCompany'), ev('audienceOwnership.total')] },
        ...(out.outboundLane && out.outboundLane.actions ? [{ id: 'F4', severity: 'info', statement: `Outbound lane (RUBICON): ${out.outboundLane.actions.planned} actions planned, ${out.outboundLane.actions.escalated} escalation(s), €0 spent.`, evidence: [ev('outboundLane.actions.planned'), ev('outboundLane.actions.escalated'), ev('outboundLane.enrichment.actualSpendCents')] }] : []),
      ],
      recommendations: [{ id: 'R1', action: `Review ${worst.id} in the Scale engine before any further spend.`, decision: null, rationale: 'Highest CAC in the client portfolio.', evidence: [ev(`campaigns[id=${worst.id}].kpis.cac`)], requiresApproval: true }],
      hypotheses: [],
      dataGaps: out.campaigns.filter((c) => c.curve && !c.curve.ok).map((c) => `${c.id}: ${c.curve.reason.explanation}`),
    };
  },
  conversion(out) {
    const { ev } = mk(out);
    return {
      findings: [
        { id: 'F1', severity: 'info', statement: `Opportunity win rate ${pct(out.pipeline.winRate)} (${out.pipeline.won} won, ${out.pipeline.lost} lost, ${out.pipeline.open} open).`, evidence: [ev('pipeline.winRate'), ev('pipeline.won'), ev('pipeline.lost'), ev('pipeline.open')] },
        ...out.leaks.map((l, i) => ({ id: `F${i + 2}`, severity: 'warning', statement: `${l.country} ${l.funnel === 'candidate' ? 'self-serve' : 'sales-led'} funnel: ${l.stage} at ${pct(l.rate)} vs ${pct(l.companyRate)} company-wide.`, evidence: [ev(`leaks[${i}].rate`), ev(`leaks[${i}].companyRate`)] })),
      ],
      recommendations: out.leaks.map((l, i) => ({ id: `R${i + 1}`, action: `Review ${l.country} ${l.stage} with sales: qualification criteria, response time, offer fit.`, decision: 'OPTIMIZE', rationale: 'Stage conversion below 80% of company rate.', evidence: [ev(`leaks[${i}].gap`), ev(`leaks[${i}].thresholdPctOfCompanyRate`)], requiresApproval: true })),
      hypotheses: out.leaks.map((l, i) => ({ id: `HY${i + 1}`, statement: `Faster first response in ${l.country} raises ${l.stage} conversion toward the company rate.`, metric: 'stage_conversion_rate', threshold: `≥ ${pct(l.companyRate)}`, horizonDays: 60 })),
      dataGaps: out.lifecycleGaps.map((g) => g.gap),
    };
  },
  budget(out) {
    const { ev } = mk(out);
    const sel = out.decisions.filter((d) => ['SCALE', 'STOP'].includes(d.decision));
    const s = out.scenarios.client;
    return {
      findings: [
        { id: 'F1', severity: 'info', statement: `Decisions: ${out.decisionCounts.SCALE} SCALE, ${out.decisionCounts.OPTIMIZE} OPTIMIZE, ${out.decisionCounts.TEST} TEST, ${out.decisionCounts.HOLD} HOLD, ${out.decisionCounts.STOP} STOP.`, evidence: [ev('decisionCounts')] },
        { id: 'F2', severity: 'warning', statement: `€${fmt(out.allocation.client.unallocated)} of monthly client budget cannot be placed efficiently under current constraints.`, evidence: [ev('allocation.client.unallocated')] },
        ...s.map((x, i) => ({ id: `FS${i + 1}`, severity: 'info', statement: `Scenario ${x.scenario}: €${fmt(x.monthlyBudget)} budget, €${fmt(x.allocatedSpend)} allocated, ${x.projectedResults} projected new clients per month.`, evidence: [ev(`scenarios.client[scenario=${x.scenario}].monthlyBudget`), ev(`scenarios.client[scenario=${x.scenario}].allocatedSpend`), ev(`scenarios.client[scenario=${x.scenario}].projectedResults`)] })),
      ],
      recommendations: sel.map((d, i) => ({ id: `R${i + 1}`, action: `${d.decision} ${d.campaign_id}`, decision: d.decision, rationale: d.reasons.map((r) => r.text).join(' '), evidence: [ev(`decisions[campaign_id=${d.campaign_id}].evidence`), ev('rules')], requiresApproval: true })),
      hypotheses: out.decisions.filter((d) => d.decision === 'SCALE').map((d, i) => ({ id: `HY${i + 1}`, statement: `Increasing ${d.campaign_id} by up to 30% keeps marginal cost within target.`, metric: d.funnel === 'client' ? 'marginal_cac' : 'marginal_cost_per_placement', threshold: `≤ €${d.evidence.target}`, horizonDays: 45 })),
      dataGaps: [],
    };
  },
  experimentation(out) {
    const { ev } = mk(out);
    return {
      findings: out.readouts.filter((r) => r.test).map((r, i) => ({ id: `F${i + 1}`, severity: r.verdict === 'winner' ? 'info' : 'warning', statement: `${r.id} ${r.verdict}: p = ${r.test.pValue}, ${r.test.observedPerArm} of ${r.test.requiredPerArm} required observations per arm.`, evidence: [ev(`readouts[id=${r.id}].test.pValue`), ev(`readouts[id=${r.id}].test.observedPerArm`), ev(`readouts[id=${r.id}].test.requiredPerArm`)] })),
      recommendations: out.readouts.filter((r) => ['winner', 'inconclusive_underpowered', 'data_missing'].includes(r.verdict)).map((r, i) => ({ id: `R${i + 1}`, action: `${r.id}: ${r.decision}`, decision: null, rationale: r.explanation, evidence: [ev(`readouts[id=${r.id}].verdict`), ev(`readouts[id=${r.id}].decision`), ev(`readouts[id=${r.id}].explanation`), ev(`readouts[id=${r.id}].test`)], requiresApproval: true })),
      hypotheses: out.backlog.slice(0, 5).map((h) => ({ id: h.id, statement: h.hypothesis, metric: h.metric, threshold: h.successThreshold, horizonDays: h.horizonDays })),
      dataGaps: out.readouts.filter((r) => r.verdict === 'data_missing').map((r) => `${r.id}: ${r.explanation}`),
    };
  },
  international(out) {
    const { ev } = mk(out);
    const pilots = out.transfers.filter((t) => t.level === 'pilot').slice(0, 3);
    const blocked = out.readiness.filter((r) => r.salesCapacity === 'no_sales_capacity');
    return {
      findings: [
        ...pilots.map((t, i) => ({ id: `F${i + 1}`, severity: 'info', statement: `${t.source_campaign_id} → ${t.targetCountry}: transfer score ${t.score}.`, evidence: [ev(`transfers[${out.transfers.indexOf(t)}].score`)] })),
        ...blocked.map((r, i) => ({ id: `FB${i + 1}`, severity: 'warning', statement: `${r.name}: no sales capacity, transfers blocked.`, evidence: [ev(`readiness[country=${r.country}].salesCapacity`)] })),
      ],
      recommendations: pilots.map((t, i) => ({ id: `R${i + 1}`, action: `Pilot ${t.source_campaign_id} in ${t.targetCountry} at test budget with adaptations: ${t.adaptations.join(' ')}`, decision: 'TEST', rationale: 'Transfer score ≥ 70 and sales capacity available.', evidence: [ev(`transfers[${out.transfers.indexOf(t)}].level`), ev(`transfers[${out.transfers.indexOf(t)}].adaptations`), ev('thresholds.pilot')], requiresApproval: true })),
      hypotheses: pilots.map((t, i) => ({ id: `HY${i + 1}`, statement: `${t.source_campaign_id} adapted for ${t.targetCountry} reaches target CAC within 90 days.`, metric: 'cac', threshold: 'business-unit target CAC', horizonDays: 90 })),
      dataGaps: ['Market similarity uses synthetic indices in fixture mode.'],
    };
  },
  commsEvents(out) {
    const { ev } = mk(out);
    const done = out.events.filter((e) => e.status === 'completed' && isNum(e.pipelinePerEuro)).sort((a, b) => b.pipelinePerEuro - a.pipelinePerEuro);
    return {
      findings: done.slice(0, 2).map((e, i) => ({ id: `F${i + 1}`, severity: 'info', statement: `${e.id}: €${fmt(e.pipelinePerEuro)} of pipeline per euro spent.`, evidence: [ev(`events[id=${e.id}].pipelinePerEuro`)] })).concat(out.events.filter((e) => e.note).map((e, i) => ({ id: `FN${i + 1}`, severity: 'warning', statement: `${e.id}: ${e.note}`, evidence: [ev(`events[id=${e.id}].note`)] }))),
      recommendations: out.calendar.filter((c) => c.type === 'event').map((c, i) => ({ id: `R${i + 1}`, action: `Prepare ${c.title} (${c.date}): ${c.prep.join('; ')}.`, decision: null, rationale: 'Planned event: tracking and follow-up must be ready before the date.', evidence: [ev(`calendar[${out.calendar.indexOf(c)}].date`), ev(`calendar[${out.calendar.indexOf(c)}].prep`)], requiresApproval: true })),
      hypotheses: [],
      dataGaps: out.events.filter((e) => e.status === 'completed').flatMap((e) => e.nullReasons.map((r) => `${e.id}: ${r}`)),
    };
  },
  reporting(out) {
    const { ev } = mk(out);
    return {
      findings: out.headlines.map((h, i) => ({ id: h.id, severity: 'info', statement: h.text, evidence: [ev(`headlines[${i}].text`)] })),
      recommendations: out.roadmap.filter((r) => r.horizon === 'D30').slice(0, 5).map((r, i) => ({ id: `R${i + 1}`, action: r.title, decision: null, rationale: r.why, evidence: [ev(`roadmap[id=${r.id}].title`)], requiresApproval: true })),
      hypotheses: [],
      dataGaps: ['All figures are simulated (fixture mode).'],
    };
  },
};

const AGENTS = {
  'handover-agent': { module: 'handover', title: 'Marketing Handover Agent' },
  'audit-agent': { module: 'audit', title: 'Historical Growth Audit Agent' },
  'market-agent': { module: 'market', title: 'European Market Intelligence Agent' },
  'acquisition-agent': { module: 'acquisition', title: 'Multichannel Acquisition Agent' },
  'conversion-agent': { module: 'conversion', title: 'Conversion & CRM Lifecycle Agent' },
  'budget-agent': { module: 'budget', title: 'Budget Allocation & Economics Agent' },
  'experimentation-agent': { module: 'experimentation', title: 'Experimentation Agent' },
  'international-agent': { module: 'international', title: 'International Scale Agent' },
  'comms-events-agent': { module: 'commsEvents', title: 'Communication & Events Agent' },
  'executive-reporting-agent': { module: 'reporting', title: 'Executive Reporting Agent' },
};

// ── validation ──
const ID_RE = /\b[A-Z]{2,}(?:-[A-Z0-9]+)+\b|\b(?:HY|HYP|R|F|FS|FA|FB|FN|H|D30|D60|D90)-?\d+\b/g;
function numbersIn(text) {
  return (String(text).replace(ID_RE, ' ').replace(/(\d),(\d{3})/g, '$1$2').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
}
function evidenceNumbers(evidence) {
  const out = [];
  const walk = (v) => { if (isNum(v)) out.push(v); else if (typeof v === 'string') out.push(...numbersIn(v)); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  evidence.forEach((e) => walk(e.value));
  return out;
}
function numberSupported(n, pool) {
  return pool.some((v) => [0, 1, 2, 3, 4].some((d) => round(v, d) === n || round(v * 100, d) === n) || Math.round(v) === n);
}

function validateAgentOutput(output, moduleOutput) {
  const errors = [];
  for (const k of OUTPUT_CONTRACT.required) if (output[k] === undefined) errors.push({ path: k, error: 'required' });
  const checkItems = (list, kind, requiredKeys) => (list || []).forEach((it, i) => {
    for (const k of requiredKeys) if (it[k] === undefined || it[k] === null || it[k] === '') errors.push({ path: `${kind}[${i}].${k}`, error: 'required' });
    if (!it.evidence) return;
    if (!Array.isArray(it.evidence) || !it.evidence.length) { errors.push({ path: `${kind}[${i}].evidence`, error: 'evidence_required' }); return; }
    for (const e of it.evidence) {
      const actual = getPath(moduleOutput, e.ref);
      if (actual === undefined) errors.push({ path: `${kind}[${i}]`, error: 'unresolvable_evidence', ref: e.ref });
      else { const a = actual && typeof actual === 'object' && 'value' in actual ? actual.value : actual; if (JSON.stringify(a) !== JSON.stringify(e.value)) errors.push({ path: `${kind}[${i}]`, error: 'evidence_value_mismatch', ref: e.ref }); }
    }
    const pool = evidenceNumbers(it.evidence);
    for (const n of numbersIn([it.statement, it.action, it.rationale].filter(Boolean).join(' '))) if (!numberSupported(n, pool)) errors.push({ path: `${kind}[${i}]`, error: 'unsupported_number', number: n });
  });
  checkItems(output.findings, 'findings', ['id', 'statement', 'evidence']);
  checkItems(output.recommendations, 'recommendations', ['id', 'action', 'rationale', 'evidence']);
  (output.recommendations || []).forEach((r, i) => {
    if (r.requiresApproval !== true) errors.push({ path: `recommendations[${i}].requiresApproval`, error: 'must_be_true' });
    if (r.decision != null && !DECISIONS.includes(r.decision)) errors.push({ path: `recommendations[${i}].decision`, error: 'enum' });
    if ('autoApply' in r && r.autoApply !== false) errors.push({ path: `recommendations[${i}].autoApply`, error: 'auto_apply_forbidden' });
  });
  (output.hypotheses || []).forEach((h, i) => {
    for (const k of ['id', 'statement', 'metric', 'threshold']) if (!h[k]) errors.push({ path: `hypotheses[${i}].${k}`, error: 'required' });
    if (!Number.isInteger(h.horizonDays) || h.horizonDays < 1) errors.push({ path: `hypotheses[${i}].horizonDays`, error: 'must_be_positive_integer' });
  });
  return { valid: errors.length === 0, errors };
}

function runAgent(agentId, moduleOutput) {
  const a = AGENTS[agentId];
  if (!a) throw new Error(`UNKNOWN_AGENT: ${agentId}`);
  const body = IMPL[a.module](moduleOutput);
  const output = { agent: agentId, module: a.module, provider: 'fixture-deterministic', ...body };
  const validation = validateAgentOutput(output, moduleOutput);
  return { ...output, validation };
}

module.exports = { AGENTS, OUTPUT_CONTRACT, runAgent, validateAgentOutput, getPath, numbersIn };
