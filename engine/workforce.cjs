/*
 * AI Workforce — interface identities mapped onto EXISTING capabilities.
 * No new engine per identity: each one points at V1 agents (engine/agents.cjs),
 * RUBICON skills/functions, and V2 engine functions. None is connected to an
 * external model in this demo (provider: fixture-deterministic).
 */
'use strict';
const { round, sum, groupBy, uniq } = require('./util.cjs');
const { AGENTS, runAgent } = require('./agents.cjs');
const { runModule } = require('./modules.cjs');
const rubicon = require('./rubicon-bridge.cjs');

const ID = (o) => ({ connected: false, provider: 'fixture-deterministic', ...o });
const IDENTITIES = [
  ID({ id: 'atlas', name: 'Atlas', color: 1, department: 'BUILD', role: 'Market Intelligence', mission: 'Score European markets and keep the addressable-market view current.', v1Agents: ['market-agent'], rubicon: [], engine: ['modules.market', 'outbound.funnel (stage 1)'], skills: ['Weighted market scoring', 'Capacity overlay', 'Source tracking for indices'], dataSources: ['countries', 'campaign_performance_monthly', 'outbound_funnel_monthly'], tools: ['TOOL-GOS'], workflows: ['03-european-market-intelligence.n8n.json'], autonomy: ['Recompute scores', 'Flag synthetic indices'], approval: ['Any market-entry recommendation'], avatar: { head: 'round', eyes: 'dot', accessory: 'globe' } }),
  ID({ id: 'scout', name: 'Scout', color: 2, department: 'RUN', role: 'Market Sourcing', mission: 'Source and deduplicate target accounts within provider quotas.', v1Agents: [], rubicon: ['market-sourcing (skill)', 'source-registry', 'prepare() dedupe'], engine: ['outbound.funnel (stages 2–3)'], skills: ['Segment sourcing', 'Entity resolution', 'Quota pacing'], dataSources: ['outbound_funnel_monthly', 'cost_ledger'], tools: ['TOOL-RUBICON', 'TOOL-DATA-A', 'TOOL-DATA-B'], workflows: ['RUBICON daily run'], autonomy: ['Prepare account lists'], approval: ['Any paid data purchase', 'New data provider'], avatar: { head: 'square', eyes: 'visor', accessory: 'antenna' } }),
  ID({ id: 'hunter', name: 'Hunter', color: 3, department: 'RUN', role: 'Account & Contact Qualification', mission: 'Apply the ICP gate, qualify contacts and quote enrichment before spending.', v1Agents: ['acquisition-agent'], rubicon: ['icp-builder (skill)', 'qualifyAccount', 'qualifyContact', 'enrichment cost gate'], engine: ['outbound.funnel (stages 4–7)'], skills: ['ICP scoring', 'Persona fit', 'Enrichment cost gate'], dataSources: ['outbound_funnel_monthly', 'campaigns'], tools: ['TOOL-RUBICON', 'TOOL-ENRICH', 'TOOL-VERIFY'], workflows: ['RUBICON daily run', '04-multichannel-acquisition.n8n.json'], autonomy: ['Score and route accounts', 'Prepare enrichment quotes'], approval: ['Enrichment spend above quote', 'Low-confidence contacts'], avatar: { head: 'hex', eyes: 'dot', accessory: 'scope' } }),
  ID({ id: 'echo', name: 'Echo', color: 4, department: 'RUN', role: 'Outbound & Emailing', mission: 'Draft sequences and variants; never send without approval.', v1Agents: [], rubicon: ['outbound-batch (skill)', 'nextBestAction', 'daily roadmap'], engine: ['outbound.sequences', 'outbound.TEMPLATES'], skills: ['Sequence design', 'A/B variants', 'Deliverability watch'], dataSources: ['sequences', 'sequence_step_stats'], tools: ['TOOL-SEND', 'TOOL-MBX', 'TOOL-LLM'], workflows: ['RUBICON daily run'], autonomy: ['Write drafts', 'Propose variants'], approval: ['Every send', 'Every new sequence', 'Any new country'], avatar: { head: 'round', eyes: 'arc', accessory: 'wave' } }),
  ID({ id: 'pulse', name: 'Pulse', color: 5, department: 'RUN', role: 'CRM & Lifecycle', mission: 'Keep CRM data clean, classify replies, detect funnel leaks.', v1Agents: ['conversion-agent'], rubicon: ['post-call-sync (skill)', 'postCallSync'], engine: ['modules.conversion', 'outbound.replyClasses'], skills: ['Lifecycle stages', 'Leak detection', 'Reply classification'], dataSources: ['leads', 'opportunities', 'customers', 'sequence_step_stats'], tools: ['TOOL-CRM', 'TOOL-RUBICON'], workflows: ['05-conversion-crm-lifecycle.n8n.json'], autonomy: ['Propose CRM patches (no write)'], approval: ['Every CRM write', 'Lifecycle definition changes'], avatar: { head: 'square', eyes: 'dot', accessory: 'heart' } }),
  ID({ id: 'pixel', name: 'Pixel', color: 6, department: 'RUN', role: 'Content & SEO', mission: 'Turn keyword gaps into briefs and track content as assets.', v1Agents: ['comms-events-agent'], rubicon: [], engine: ['v2.content', 'modules.commsEvents'], skills: ['Keyword gap briefs', 'Editorial calendar', 'Asset performance'], dataSources: ['content_assets', 'content_performance_monthly', 'keyword_opportunities', 'events'], tools: ['TOOL-CMS'], workflows: ['09-communication-event-management.n8n.json'], autonomy: ['Draft briefs'], approval: ['Publication', 'Brand-sensitive copy'], avatar: { head: 'hex', eyes: 'arc', accessory: 'pen' } }),
  ID({ id: 'nova', name: 'Nova', color: 7, department: 'BUILD', role: 'Growth Experimentation', mission: 'Read out tests honestly and keep the hypothesis backlog prioritised.', v1Agents: ['experimentation-agent'], rubicon: [], engine: ['modules.experimentation', 'stats.twoProportionTest'], skills: ['Power analysis', 'z-tests', 'ICE prioritisation'], dataSources: ['experiments'], tools: ['TOOL-GOS'], workflows: ['07-experimentation-engine.n8n.json'], autonomy: ['Compute read-outs'], approval: ['Rolling out a winner', 'Stopping a test early'], avatar: { head: 'round', eyes: 'visor', accessory: 'flask' } }),
  ID({ id: 'orbit', name: 'Orbit', color: 8, department: 'SCALE', role: 'European Expansion', mission: 'Score transfers and list the local adaptations before any pilot.', v1Agents: ['international-agent'], rubicon: [], engine: ['modules.international', 'playbooks.transferScore', 'playbooks.duplicate'], skills: ['Transfer scoring', 'Localisation checklist'], dataSources: ['countries', 'playbooks'], tools: ['TOOL-GOS'], workflows: ['08-international-scale-engine.n8n.json'], autonomy: ['Propose pilots'], approval: ['Every market pilot'], avatar: { head: 'square', eyes: 'arc', accessory: 'orbit' } }),
  ID({ id: 'ledger', name: 'Ledger', color: 9, department: 'SCALE', role: 'Marketing FinOps', mission: 'Reconcile every euro, allocate shared costs once, compute unit economics.', v1Agents: ['budget-agent'], rubicon: ['enrichment cost gate'], engine: ['finops.run', 'modules.budget', 'channels.run'], skills: ['Cost allocation', 'Unit economics', 'Budget variance'], dataSources: ['cost_ledger', 'cost_budgets', 'agent_runs'], tools: ['TOOL-GOS'], workflows: ['06-budget-allocation-marketing-economics.n8n.json'], autonomy: ['Reconcile', 'Propose allocations'], approval: ['Every budget change'], avatar: { head: 'hex', eyes: 'dot', accessory: 'coin' } }),
  ID({ id: 'vision', name: 'Vision', color: 10, department: 'GOVERN', role: 'Executive Intelligence', mission: 'Summarise performance, risks and decisions for management, with evidence.', v1Agents: ['executive-reporting-agent', 'audit-agent', 'handover-agent'], rubicon: [], engine: ['modules.reporting', 'modules.audit', 'modules.handover', 'executive.commandCenter'], skills: ['Evidence-backed headlines', 'Risk register', '30/60/90 planning'], dataSources: ['all modules'], tools: ['TOOL-GOS'], workflows: ['00-orchestrator.n8n.json', '10-executive-reporting.n8n.json'], autonomy: ['Draft reports'], approval: ['Report sent to management'], avatar: { head: 'round', eyes: 'visor', accessory: 'crown' } }),
];

function coverage() {
  const mapped = IDENTITIES.flatMap((i) => i.v1Agents);
  return { allV1AgentsMapped: Object.keys(AGENTS).every((a) => mapped.includes(a)), unmapped: Object.keys(AGENTS).filter((a) => !mapped.includes(a)), unknown: mapped.filter((a) => !AGENTS[a]) };
}

function stats(D) {
  const runs = D.agentRuns || [];
  const by = groupBy(runs, 'agent');
  return IDENTITIES.map((i) => {
    const r = by[i.id] || [];
    const done = r.filter((x) => x.status === 'done');
    const cnt = (s) => r.filter((x) => x.status === s).length;
    return { id: i.id, missions: r.length, done: done.length, needsApproval: cnt('needs_approval'), errors: cnt('error'), running: cnt('running'), pending: cnt('pending'), cost: round(sum(r, (x) => x.cost_eur), 2), avgDuration: done.length ? round(sum(done, (x) => x.duration_s) / done.length, 0) : null, validationRate: done.length ? round(done.filter((x) => x.validated).length / done.length, 3) : null, outputs: sum(r, (x) => x.outputs), synthetic: true };
  });
}

function missionControl(D) {
  const runs = D.agentRuns || [];
  const months = uniq(runs.map((r) => r.month)).sort(), last = months[months.length - 1];
  const cur = runs.filter((r) => r.month === last);
  const budget = sum((D.costBudgets || []).filter((b) => b.month === last && ['ai_agent_executions', 'ai_tokens'].includes(b.category)), (b) => b.planned_eur);
  const consumed = sum((D.costLedger || []).filter((l) => l.month === last && ['ai_agent_executions', 'ai_tokens'].includes(l.category)), (l) => l.total_eur);
  const col = (s) => cur.filter((r) => r.status === s).sort((a, b) => (a.date < b.date ? 1 : -1));
  return { month: last, columns: { pending: col('pending'), running: col('running'), needs_approval: col('needs_approval'), done: col('done').slice(0, 25), error: col('error') }, counts: Object.fromEntries(['pending', 'running', 'needs_approval', 'done', 'error'].map((s) => [s, col(s).length])),
    budget: { planned: round(budget, 2), consumed: round(consumed, 2), remaining: budget ? round(budget - consumed, 2) : null }, avgDurationS: round(sum(cur.filter((r) => r.duration_s), (r) => r.duration_s) / Math.max(1, cur.filter((r) => r.duration_s).length), 0), outputs: sum(cur, (r) => r.outputs), synthetic: true, note: 'History = synthetic execution events (fixture). Local missions below run the real engine in your browser.' };
}

/** Run an identity's mission for real with the local engine. No external call is made or simulated. */
function runLocalMission(D, identityId, clock = () => Date.now()) {
  const idt = IDENTITIES.find((i) => i.id === identityId);
  if (!idt) return { ok: false, error: `Unknown identity ${identityId}` };
  const steps = [];
  const step = (label, fn) => { const t0 = clock(); try { const detail = fn(); steps.push({ label, ok: true, ms: round(clock() - t0, 1), detail }); return true; } catch (e) { steps.push({ label, ok: false, ms: round(clock() - t0, 1), detail: String(e.message || e) }); return false; } };
  const cache = {};
  for (const a of idt.v1Agents) {
    const mod = AGENTS[a].module;
    step(`Run module ${mod} (engine)`, () => { runModule(mod, D, cache); return `${Object.keys(cache).length} module output(s) in memory`; });
    step(`Run agent ${a} (deterministic) + validator`, () => { const o = runAgent(a, cache[mod]); if (!o.validation.valid) throw new Error(`validation failed: ${o.validation.errors.length} error(s)`); return `${o.findings.length} findings · ${o.recommendations.length} recommendations (approval required) · ${o.hypotheses.length} hypotheses`; });
  }
  if (idt.rubicon.length && ['scout', 'hunter', 'echo'].includes(idt.id)) step('Run RUBICON daily engine (vendored, reference workspace)', () => { const l = rubicon.outboundLane(); return `${l.qualification.imported} accounts imported · ${l.actions.planned} actions planned · €${l.enrichment.actualSpendCents / 100} spent`; });
  if (idt.id === 'pulse') step('Run RUBICON post-call sync (proposals only)', () => { const p = rubicon.postCallLane(); return `${p.crmOperationsProposed} CRM operations proposed · ${p.writesPerformed} writes`; });
  return { ok: steps.every((s) => s.ok), identity: idt.id, name: idt.name, provider: 'fixture-deterministic', externalCalls: 0, steps, totalMs: round(sum(steps, (s) => s.ms), 1), note: 'Executed locally by the engine. No LLM, API or email call was made.' };
}

function orgChart() {
  const nodes = [{ id: 'head', label: 'Head of Marketing Europe', kind: 'human' }, ...['RUN', 'BUILD', 'SCALE', 'GOVERN'].map((d) => ({ id: d, label: d, kind: 'department' })), ...IDENTITIES.map((i) => ({ id: i.id, label: `${i.name} · ${i.role}`, kind: 'agent', department: i.department })), { id: 'sales', label: 'Sales leads (per country)', kind: 'human' }, { id: 'mgmt', label: 'General management', kind: 'human' }];
  const edges = [...['RUN', 'BUILD', 'SCALE', 'GOVERN'].map((d) => ({ from: 'head', to: d, kind: 'owns' })), ...IDENTITIES.map((i) => ({ from: i.department, to: i.id, kind: 'contains' })), { from: 'head', to: 'mgmt', kind: 'reports_to' }, { from: 'pulse', to: 'sales', kind: 'handoff' }, ...IDENTITIES.map((i) => ({ from: i.id, to: 'head', kind: 'approval' }))];
  return { nodes, edges };
}

function run(D) { return { identities: IDENTITIES, stats: stats(D), missionControl: missionControl(D), orgChart: orgChart(), coverage: coverage() }; }

module.exports = { run, IDENTITIES, stats, missionControl, runLocalMission, orgChart, coverage };
