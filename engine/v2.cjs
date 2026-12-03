/*
 * V2 extensions runner. The 10 V1 business modules stay untouched (engine/modules.cjs);
 * V2 adds FinOps, Outbound, Multichannel scale, Playbooks, AI Workforce, Content,
 * Stack registry and the Executive layer on the SAME dataset and V1 outputs.
 */
'use strict';
const { round, sum, isNum, groupBy, uniq } = require('./util.cjs');
const finops = require('./finops.cjs');
const outbound = require('./outbound.cjs');
const channels = require('./channels.cjs');
const playbooks = require('./playbooks.cjs');
const workforce = require('./workforce.cjs');
const executive = require('./executive.cjs');
const { allocate } = require('./finops.cjs');

const V2_VERSION = '2.0.0';

function content(D, V1) {
  const perf = groupBy(D.contentPerformance || [], 'asset_id');
  const assets = (D.contentAssets || []).map((a) => {
    const p = (perf[a.id] || []).sort((x, y) => (x.month < y.month ? -1 : 1));
    const cost = sum(p, (x) => x.production_and_update_cost_eur), q = sum(p, (x) => x.qualified_leads);
    return { ...a, months: p.length, sessions: sum(p, (x) => x.sessions), leads: sum(p, (x) => x.leads), qualifiedLeads: q, sqls: sum(p, (x) => x.sqls), cost, costPerQualifiedLead: q ? round(cost / q, 0) : null, costPerQualifiedLeadReason: q ? null : a.status === 'published' ? 'No qualified lead yet.' : `Not published (${a.status}).`, trend: p.map((x) => ({ month: x.month, sessions: x.sessions, leads: x.leads })) };
  });
  const months = uniq((D.contentPerformance || []).map((x) => x.month)).sort();
  const monthly = months.map((m) => { const rs = D.contentPerformance.filter((x) => x.month === m); return { month: m, sessions: sum(rs, (x) => x.sessions), leads: sum(rs, (x) => x.leads), qualified: sum(rs, (x) => x.qualified_leads), cost: sum(rs, (x) => x.production_and_update_cost_eur) }; });
  const seoAttr = V1.audit.attribution.byCampaign.find((c) => c.campaign_id === 'FR-SEO-ALL-CLI');
  return { assets, monthly, keywords: D.keywordOpportunities || [], pipelineAttribution: seoAttr || null, reconciliation: { contentLeads: sum(D.contentPerformance || [], (x) => x.leads), seoCampaignLeads: sum(D.performance.filter((r) => r.campaign_id === 'FR-SEO-ALL-CLI'), (r) => r.leads) }, note: 'Content leads reconcile with the V1 SEO campaign. Keyword volume/difficulty are synthetic indices.' };
}

function stack(D) {
  const L = allocate(D.costLedger || []);
  const months = uniq(L.map((l) => l.month)).sort().slice(-3);
  const ids = workforce.IDENTITIES;
  const tools = (D.stackTools || []).map((t) => {
    const cost = sum(L.filter((l) => l.tool_id === t.id && months.includes(l.month)), (l) => l.total_eur) / months.length;
    const dependents = (D.stackTools || []).filter((x) => (x.dependencies || []).includes(t.id)).map((x) => x.id);
    const pbs = (D.playbooks || []).filter((p) => (p.stack || []).includes(t.id)).map((p) => p.id);
    const agents = ids.filter((i) => i.tools.includes(t.id)).map((i) => i.name);
    const platform = ['orchestration', 'decision_engine', 'crm', 'analytics'].includes(t.function);
    const unproven = t.status === 'active' && cost > 0 && (t.usage_level < 0.4 || (!platform && pbs.length === 0 && agents.length === 0));
    return { ...t, monthlyCost: round(cost, 0), dependents, playbooks: pbs, agents, critical: dependents.length >= 2 || (pbs.length >= 2 && t.owner !== 'company'), unproven };
  });
  const byFn = groupBy(tools.filter((t) => t.status === 'active'), 'function');
  const redundancies = Object.entries(byFn).filter(([, ts]) => ts.length > 1 && ts.some((a) => ts.some((b) => a !== b && a.countries.some((c) => b.countries.includes(c))))).map(([fn, ts]) => ({ function: fn, tools: ts.map((t) => t.name) }));
  return { tools, redundancies, monthlyTotal: round(sum(tools, (t) => t.monthlyCost), 0), costBasis: `average of ${months.join(', ')} from the cost ledger` };
}

function runV2(D, V1, agents) {
  const out = { version: V2_VERSION };
  out.finops = finops.run(D);
  out.outbound = outbound.run(D);
  out.channels = channels.run(D);
  out.playbooks = playbooks.run(D);
  out.workforce = workforce.run(D);
  out.content = content(D, V1);
  out.stack = stack(D);
  out.executive = executive.commandCenter(D, V1, out);
  out.approvals = executive.approvals(D, V1, out, agents);
  out.executiveReport = executive.reportMarkdown(D, out.executive, V1);
  out.coverage = executive.coverageMatrix();
  return out;
}

module.exports = { runV2, content, stack, V2_VERSION, isNum };
