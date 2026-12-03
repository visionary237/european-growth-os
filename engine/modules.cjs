/*
 * The 10 Growth OS modules and their dependency graph.
 * Pure functions of the dataset D (+ upstream module outputs). Same code in CLI,
 * tests, n8n Code nodes and the browser demo.
 */
'use strict';
const { round, sum, groupBy, uniq, byId, isNum } = require('./util.cjs');
const { computeKpis, attribution } = require('./kpi.cjs');
const { validateDataset } = require('./schema.cjs');
const scale = require('./scale.cjs');
const handover = require('./handover.cjs');
const experiments = require('./experiments.cjs');
const rubicon = require('./rubicon-bridge.cjs');

const ENGINE_VERSION = '1.0.0';
const pick = (kpis, ids) => Object.fromEntries(ids.filter((id) => kpis[id]).map((id) => [id, kpis[id]]));
const HEADLINE_CLIENT = ['spend', 'leads', 'customers', 'cpl', 'cpql', 'lead_to_mql', 'mql_to_sql', 'sql_to_customer', 'cac', 'cac_fully_loaded', 'marginal_cac', 'roas', 'marketing_roi', 'contribution_margin', 'ltv', 'ltv_cac', 'payback_months', 'pipeline_generated', 'budget_consumption', 'forecast_vs_actual_customers', 'cpm', 'cpc', 'ctr'];
const HEADLINE_CANDIDATE = ['spend', 'leads', 'mqls', 'customers', 'cpl', 'cpql', 'lead_to_mql', 'mql_to_sql', 'sql_to_customer', 'cost_per_placement', 'marginal_cost_per_placement', 'budget_consumption', 'cpm', 'cpc', 'ctr'];

// ── 2 · Historical Growth Audit ──
function audit(D) {
  const dq = validateDataset(D);
  const checks = [{ id: 'schema', label: 'Schema & referential integrity', ok: dq.valid, detail: dq.valid ? 'All entities valid.' : `${dq.errorCount} error(s).`, errors: dq.errors.slice(0, 20) }];
  if (D.leads && D.leads.length) {
    const agg = groupBy(D.leads, (l) => `${l.campaign_id}|${l.created_month}`);
    const mismatches = D.performance.filter((r) => r.funnel === 'client').filter((r) => (agg[`${r.campaign_id}|${r.month}`] || []).length !== r.leads);
    checks.push({ id: 'lead_reconciliation', label: 'Lead rows reconcile with campaign aggregates', ok: mismatches.length === 0, detail: mismatches.length ? `${mismatches.length} campaign-month(s) differ.` : 'Row-level leads match aggregates exactly.' });
  } else checks.push({ id: 'lead_reconciliation', label: 'Lead rows reconcile with campaign aggregates', ok: null, detail: 'Row-level leads not loaded in this run (aggregates only).' });
  const custNoRev = D.customers.filter((c) => !D.revenue.some((r) => r.customer_id === c.id));
  checks.push({ id: 'customer_revenue', label: 'Every customer has revenue history', ok: custNoRev.length === 0, detail: custNoRev.length ? `${custNoRev.length} customer(s) without revenue rows (acquired in the last month or churned immediately).` : 'OK' });
  const missImpr = D.performance.filter((r) => r.impressions === null && (D.channels.find((c) => c.id === r.channel) || {}).has_impressions);
  checks.push({ id: 'media_completeness', label: 'Paid media rows have impressions', ok: missImpr.length === 0, detail: missImpr.length ? `${missImpr.length} paid campaign-month(s) without impressions.` : 'OK' });

  const months = uniq(D.performance.map((r) => r.month)).sort();
  const company = { client: computeKpis(D, { funnel: 'client' }), candidate: computeKpis(D, { funnel: 'candidate' }) };
  const byCountry = D.countries.filter((c) => D.performance.some((r) => r.country === c.id)).map((c) => ({ country: c.id, name: c.name, client: pick(computeKpis(D, { funnel: 'client', country: c.id }).kpis, HEADLINE_CLIENT), candidate: pick(computeKpis(D, { funnel: 'candidate', country: c.id }).kpis, HEADLINE_CANDIDATE) }));
  const byChannel = D.channels.filter((ch) => D.performance.some((r) => r.channel === ch.id)).map((ch) => ({ channel: ch.id, name: ch.name, client: D.performance.some((r) => r.channel === ch.id && r.funnel === 'client') ? pick(computeKpis(D, { funnel: 'client', channel: ch.id }).kpis, HEADLINE_CLIENT) : null, candidate: D.performance.some((r) => r.channel === ch.id && r.funnel === 'candidate') ? pick(computeKpis(D, { funnel: 'candidate', channel: ch.id }).kpis, HEADLINE_CANDIDATE) : null }));
  const monthly = months.map((m) => {
    const rows = D.performance.filter((r) => r.month === m);
    const cl = rows.filter((r) => r.funnel === 'client'), ca = rows.filter((r) => r.funnel === 'candidate');
    const s = (rs, f) => sum(rs, (r) => r[f]);
    return { month: m, clientSpend: s(cl, 'spend_eur'), clientLeads: s(cl, 'leads'), clientSqls: s(cl, 'sqls'), clientCustomers: s(cl, 'customers'), candidateSpend: s(ca, 'spend_eur'), applicants: s(ca, 'leads'), placements: s(ca, 'customers'), overhead: sum(D.marketingCosts.filter((c) => c.month === m && !c.campaign_id), (c) => c.amount_eur),
      gm: sum(D.revenue.filter((r) => r.month === m), (r) => r.gross_margin_eur), revenue: sum(D.revenue.filter((r) => r.month === m), (r) => r.revenue_eur) };
  });
  return { months, dataQuality: { checks, valid: dq.valid }, company: { client: pick(company.client.kpis, HEADLINE_CLIENT.concat(['fully_loaded_cost', 'avg_monthly_gm', 'open_pipeline', 'forecast_vs_actual_leads'])), candidate: pick(company.candidate.kpis, HEADLINE_CANDIDATE.concat(['fully_loaded_cost', 'cac_fully_loaded'])) }, byCountry, byChannel, monthly, attribution: attribution(D) };
}

// ── 3 · European Market Intelligence ──
function market(D, { audit: A }) {
  const bus = byId(D.businessUnits);
  const primaryBu = Object.values(bus).find((b) => b.primary) || bus.temp;
  const tempTarget = primaryBu ? primaryBu.target_cac_eur : null;
  const caps = byId(scale.capacity(D).map((c) => ({ ...c, id: c.country })));
  const countries = D.countries.map((c) => {
    const parts = [
      { factor: 'demand', value: c.demand_index, weight: 0.35 }, { factor: 'low_competition', value: 100 - c.competition_index, weight: 0.20 },
      { factor: 'media_cost_advantage', value: Math.max(0, Math.min(100, 150 - c.cpc_index)), weight: 0.15 }, { factor: 'digital_maturity', value: c.digital_maturity_index, weight: 0.15 },
      { factor: 'regulatory_ease', value: 100 - c.regulatory_complexity_index, weight: 0.15 },
    ];
    const attractiveness = round(sum(parts, (p) => p.value * p.weight), 1);
    const perf = A.byCountry.find((x) => x.country === c.id);
    const cac = perf && perf.client.cac ? perf.client.cac.value : null;
    return { id: c.id, name: c.name, entry_status: c.entry_status, active: c.active, currency: c.currency, languages: c.languages, attractiveness, attractivenessParts: parts, indicesAreSynthetic: true,
      performance: perf ? { clientCac: cac, clientCacVsTarget: isNum(cac) && tempTarget ? round(cac / tempTarget, 2) : null, clientCustomers: perf.client.customers ? perf.client.customers.value : null, placements: perf.candidate.customers ? perf.candidate.customers.value : null, spend: (perf.client.spend ? perf.client.spend.value : 0) + (perf.candidate.spend ? perf.candidate.spend.value : 0) } : null,
      capacity: caps[c.id] };
  }).sort((a, b) => b.attractiveness - a.attractiveness);
  return { countries, method: 'Attractiveness = 0.35·demand + 0.20·(100−competition) + 0.15·media-cost advantage + 0.15·digital maturity + 0.15·(100−regulatory complexity). Indices are SYNTHETIC in fixture mode.', note: 'Replace indices with sourced data (e.g. Eurostat labour-market series) in replay/live mode; see docs/INTEGRATION_PLAN.md.' };
}

// ── 4 · Multichannel Acquisition ──
function acquisition(D, { audit: A }) {
  const audiences = byId(D.audiences);
  const campaigns = D.campaigns.map((c) => {
    const k = computeKpis(D, { campaign_id: c.id, funnel: c.funnel });
    return { ...c, audience: c.audience_id ? audiences[c.audience_id] : null, kpis: pick(k.kpis, c.funnel === 'client' ? HEADLINE_CLIENT : HEADLINE_CANDIDATE), curve: { ok: k.curve.ok, elasticity: k.curve.elasticity, r2: k.curve.r2 ?? null, currentMonthlySpend: k.curve.currentMonthlySpend, reason: k.curve.reason || null } };
  });
  const mix = (funnel) => { const rows = D.performance.filter((r) => r.funnel === funnel); const tot = sum(rows, (r) => r.spend_eur); return Object.values(groupBy(rows, 'channel')).map((rs) => ({ channel: rs[0].channel, spend: sum(rs, (r) => r.spend_eur), share: round(sum(rs, (r) => r.spend_eur) / tot, 4), results: sum(rs, (r) => r.customers) })).sort((a, b) => b.spend - a.spend); };
  let outbound;
  try { outbound = rubicon.outboundLane(); } catch (e) { outbound = { error: String(e.message || e), note: 'RUBICON lane unavailable in this run.' }; }
  return { campaigns, channelMix: { client: mix('client'), candidate: mix('candidate') }, byChannel: A.byChannel, outboundLane: outbound, audienceOwnership: { total: D.audiences.length, outsideCompany: D.audiences.filter((a) => a.owner_type !== 'company').length, undocumented: D.audiences.filter((a) => !a.documented).length } };
}

// ── 5 · Conversion & CRM Lifecycle ──
function conversion(D) {
  const stages = { client: ['leads', 'mqls', 'sqls', 'customers'], candidate: ['leads', 'mqls', 'sqls', 'customers'] };
  const names = { client: ['Lead', 'MQL', 'SQL', 'Customer'], candidate: ['Trial sign-up', 'Activated', 'PQL', 'Paid'] };
  const funnel = (f, filter = {}) => {
    const rows = D.performance.filter((r) => r.funnel === f && Object.entries(filter).every(([k, v]) => r[k] === v));
    const counts = stages[f].map((s) => sum(rows, (r) => r[s]));
    return names[f].map((n, i) => ({ stage: n, count: counts[i], rateFromPrevious: i === 0 ? null : counts[i - 1] > 0 ? round(counts[i] / counts[i - 1], 4) : null }));
  };
  const out = { client: { total: funnel('client'), byCountry: {} }, candidate: { total: funnel('candidate'), byCountry: {} }, leaks: [] };
  for (const f of ['client', 'candidate']) {
    for (const c of uniq(D.performance.filter((r) => r.funnel === f).map((r) => r.country))) {
      out[f].byCountry[c] = funnel(f, { country: c });
      out[f].byCountry[c].forEach((st, i) => {
        const ref = out[f].total[i].rateFromPrevious;
        if (i > 0 && isNum(st.rateFromPrevious) && isNum(ref) && st.rateFromPrevious < 0.8 * ref && out[f].byCountry[c][i - 1].count >= 30) out.leaks.push({ funnel: f, country: c, stage: `${names[f][i - 1]} → ${st.stage}`, rate: st.rateFromPrevious, companyRate: ref, gap: round(st.rateFromPrevious / ref - 1, 3), thresholdPctOfCompanyRate: 80 });
      });
    }
  }
  const open = D.opportunities.filter((o) => o.stage === 'open');
  const won = D.opportunities.filter((o) => o.stage === 'won'), lost = D.opportunities.filter((o) => o.stage === 'lost');
  out.pipeline = { open: open.length, openAmount: sum(open, (o) => o.amount_eur), won: won.length, lost: lost.length, winRate: won.length + lost.length ? round(won.length / (won.length + lost.length), 4) : null };
  const churned = D.customers.filter((c) => c.churned_month);
  out.retention = { customers: D.customers.length, churned: churned.length, active: D.customers.length - churned.length };
  out.lifecycleGaps = [
    ...D.marketingAssets.filter((a) => a.category === 'crm' && /MQL definition not written|mapping table not provided/i.test(a.notes || '')).map((a) => ({ assetId: a.id, gap: a.notes })),
    { assetId: null, gap: 'Self-serve funnel stages (trial, activation, PQL) are not stored in the CRM in fixture data (aggregates only): define stage owners before replay mode.' },
  ];
  try { out.crmHygiene = rubicon.postCallLane(); } catch (e) { out.crmHygiene = { error: String(e.message || e) }; }
  return out;
}

// ── 6 · Budget Allocation & Marketing Economics (Scale engine core) ──
function budget(D, _deps, opts = {}) {
  const cfg = { ...scale.DEFAULTS, ...(opts.scale || {}) };
  const { capacity, decisions } = scale.decisions(D, cfg);
  const pool = (f) => sum(decisions.filter((d) => d.funnel === f), (d) => d.evidence.currentMonthlySpend || 0);
  const allocation = { client: scale.optimize(D, decisions, 'client', opts.clientBudget ?? pool('client'), cfg), candidate: scale.optimize(D, decisions, 'candidate', opts.candidateBudget ?? pool('candidate'), cfg) };
  const months = uniq(D.performance.map((r) => r.month)).sort();
  const pacing = months.map((m) => { const p = sum(D.budgets.filter((b) => b.month === m), (b) => b.planned_budget_eur), a = sum(D.performance.filter((r) => r.month === m), (r) => r.spend_eur); return { month: m, planned: p, actual: a, consumption: p ? round(a / p, 4) : null }; });
  const overhead = sum(D.marketingCosts.filter((c) => !c.campaign_id), (c) => c.amount_eur);
  const media = sum(D.marketingCosts.filter((c) => c.campaign_id), (c) => c.amount_eur);
  const averageVsMarginal = decisions.filter((d) => isNum(d.evidence.avgCost)).map((d) => ({ campaign_id: d.campaign_id, funnel: d.funnel, average: d.evidence.avgCost, marginal: d.evidence.marginalCost, target: d.evidence.target, elasticity: d.evidence.elasticity, gap: isNum(d.evidence.marginalCost) ? round(d.evidence.marginalCost / d.evidence.avgCost, 2) : null }));
  const count = (v) => decisions.filter((d) => d.decision === v).length;
  return { capacity, decisions, decisionCounts: { SCALE: count('SCALE'), OPTIMIZE: count('OPTIMIZE'), TEST: count('TEST'), HOLD: count('HOLD'), STOP: count('STOP') }, allocation, scenarios: { client: scale.scenarios(D, decisions, 'client', cfg), candidate: scale.scenarios(D, decisions, 'candidate', cfg) }, pacing, economics: { mediaAndCampaignCost: media, overhead, overheadShare: round(overhead / (media + overhead), 4), note: 'Overhead includes freelance fees (ending 2026-11-30) and martech.' }, averageVsMarginal, rules: cfg, guarantee: 'No real budget is ever changed by the engine. All allocations are proposals requiring approval.' };
}

// ── 8 · International Scale Engine ──
function international(D, { market: M, budget: B }) {
  const transfers = scale.transferability(D, B.decisions);
  const readiness = M.countries.map((c) => {
    const pilots = transfers.filter((t) => t.targetCountry === c.id);
    const cap = c.capacity;
    return { country: c.id, name: c.name, entry_status: c.entry_status, attractiveness: c.attractiveness, salesCapacity: cap.status, bestTransfer: pilots[0] || null, pilotCount: pilots.filter((p) => p.level === 'pilot').length,
      recommendation: !c.active && cap.status === 'no_sales_capacity' ? (c.attractiveness >= 60 ? 'Prepare entry: secure sales capacity first, then pilot.' : 'Monitor.') : c.entry_status === 'test' ? 'Complete the running test before any scale decision.' : pilots.some((p) => p.level === 'pilot') ? 'Pilot the best transferable campaign with local adaptations.' : 'Optimise existing campaigns first.' };
  });
  return { transfers, readiness, thresholds: { pilot: 70, prepare: 55 }, method: 'Transfer score = 0.30·market similarity + 0.20·channel evidence + 0.20·source confidence + 0.15·language proximity + 0.15·regulatory proximity (×100). Pilot ≥ 70, prepare ≥ 55. Blocked if the target has no sales capacity.' };
}

// ── 7 · Experimentation Engine ──
function experimentation(D, { budget: B, international: I }) { return experiments.run(D, { decisions: B.decisions, transfers: I.transfers }); }

// ── 9 · Communication & Event Management ──
function commsEvents(D) {
  const events = D.events.map((e) => {
    const r = (num, den) => (isNum(num) && isNum(den) && den > 0 ? round(num / den, 2) : null);
    const why = (num, den, label) => (!isNum(num) ? `${label}: numerator not recorded` : !isNum(den) ? `${label}: denominator not recorded` : den === 0 ? `${label}: zero denominator` : null);
    return { ...e, costPerLead: r(e.cost_eur, e.leads), costPerOpportunity: r(e.cost_eur, e.opportunities), pipelinePerEuro: r(e.pipeline_eur, e.cost_eur), gmPerEuro: r(e.won_gross_margin_eur, e.cost_eur), costPerPlacement: r(e.cost_eur, e.placements),
      nullReasons: [why(e.cost_eur, e.leads, 'cost per lead'), why(e.cost_eur, e.opportunities, 'cost per opportunity'), why(e.won_gross_margin_eur, e.cost_eur, 'GM per euro')].filter(Boolean).filter(() => e.status === 'completed') };
  });
  const done = events.filter((e) => e.status === 'completed');
  const planned = events.filter((e) => e.status === 'planned').sort((a, b) => (a.date < b.date ? -1 : 1));
  const calendar = [
    ...planned.map((e) => ({ date: e.date, type: 'event', title: e.name, country: e.country, status: 'planned', prep: ['Define target accounts and goal (leads, demos, trials)', 'Landing page + UTM in company-owned tools', 'Post-event follow-up sequence within 48 h'] })),
    { date: '2026-12-09', type: 'communication', title: 'Internal: marketing internalisation update to sales teams', country: 'ALL', status: 'proposal', prep: ['Who to contact for leads/campaigns', 'New lead routing', 'MQL definition'] },
    { date: '2027-01-12', type: 'communication', title: 'Q1 campaign calendar & budget proposal to management', country: 'ALL', status: 'proposal', prep: ['Scale decisions', 'Budget scenarios', 'Experiment backlog'] },
  ].sort((a, b) => (a.date < b.date ? -1 : 1));
  return { events, summary: { completed: done.length, planned: planned.length, totalCost: sum(done, (e) => e.cost_eur), totalLeads: sum(done, (e) => e.leads), totalPipeline: sum(done, (e) => e.pipeline_eur) }, calendar };
}

// ── 10 · Executive Reporting ──
function reporting(D, deps) {
  const { handover: H, audit: A, budget: B, experimentation: X, international: I, conversion: C } = deps;
  const k = A.company.client, kc = A.company.candidate;
  const alloc = B.allocation.client;
  const fmt = (n) => (isNum(n) ? Math.round(n).toLocaleString('en-GB') : 'n/a');
  const stopped = B.decisions.filter((d) => d.decision === 'STOP');
  const scaled = B.decisions.filter((d) => d.decision === 'SCALE');
  const headlines = [
    { id: 'H1', text: `Client acquisition: ${k.customers.value} new clients for €${fmt(k.spend.value)} media/campaign spend; media CAC €${fmt(k.cac.value)}, fully loaded €${fmt(k.cac_fully_loaded.value)}.`, evidence: ['audit.company.client.customers', 'audit.company.client.cac', 'audit.company.client.cac_fully_loaded'] },
    { id: 'H2', text: `Marginal CAC (€${fmt(k.marginal_cac.value)}) is ${isNum(k.marginal_cac.value) && isNum(k.cac.value) ? (k.marginal_cac.value / k.cac.value).toFixed(1) : 'n/a'}× the average: the portfolio is past its efficient spend level in several cells.`, evidence: ['audit.company.client.marginal_cac', 'audit.company.client.cac'] },
    { id: 'H3', text: `Reallocation proposal: ${stopped.length} STOP, ${scaled.length} SCALE; €${fmt(alloc.unallocated)} of the current €${fmt(alloc.totals.currentSpend)} monthly client budget cannot be placed efficiently under current constraints.`, evidence: ['budget.decisionCounts', 'budget.allocation.client.unallocated'] },
    { id: 'H4', text: `Self-serve acquisition: ${kc.customers.value} paid subscriptions at €${fmt(kc.cost_per_placement.value)} per paid subscription.`, evidence: ['audit.company.candidate.customers', 'audit.company.candidate.cost_per_placement'] },
    { id: 'H5', text: `Handover: ${H.riskCounts.critical} critical asset risks, ${H.supportDaysLeft} day(s) of paid support left.`, evidence: ['handover.riskCounts', 'handover.supportDaysLeft'] },
  ];
  const r = (horizon, items) => items.map((x, i) => ({ id: `${horizon}-${String(i + 1).padStart(2, '0')}`, horizon, ...x }));
  const roadmap = [
    ...r('D30', [
      ...H.checklist.filter((c) => c.risk === 'critical').map((c) => ({ title: `Secure: ${c.asset}`, why: c.actions[0], owner: 'Growth & Acquisition Manager', kpi: 'Critical handover risks = 0', source: `handover.${c.assetId}` })),
      { title: 'Freeze the tracking plan: document GA4 key events, dedupe lead events, UTM convention', why: 'Every KPI depends on it.', owner: 'Growth & Acquisition Manager', kpi: 'Lead reconciliation check passes on live data', source: 'audit.dataQuality' },
      ...stopped.map((d) => ({ title: `Propose STOP: ${d.campaign_id}`, why: d.reasons[0].text, owner: 'Growth & Acquisition Manager → approval: Management', kpi: 'Spend reallocated', source: `budget.decisions.${d.campaign_id}` })),
      { title: 'Write lifecycle definitions (Lead, MQL, SQL; trial, activation, PQL) with Sales and Product', why: C.lifecycleGaps.length ? C.lifecycleGaps[0].gap : 'Shared definitions', owner: 'Growth + Sales leads', kpi: 'Definitions signed off', source: 'conversion.lifecycleGaps' },
    ]),
    ...r('D60', [
      ...scaled.map((d) => ({ title: `Propose SCALE (+${Math.round(scale.DEFAULTS.maxIncrease * 100)}% max): ${d.campaign_id}`, why: d.reasons[d.reasons.length - 1].text, owner: 'Growth & Acquisition Manager → approval: Management', kpi: `Marginal cost ≤ €${d.evidence.target}`, source: `budget.decisions.${d.campaign_id}` })),
      ...X.backlog.slice(0, 3).map((h) => ({ title: `Run ${h.id}: ${h.hypothesis}`, why: `ICE ${h.iceScore}`, owner: 'Growth & Acquisition Manager', kpi: `${h.metric} ${h.successThreshold}`, source: `experimentation.backlog.${h.id}` })),
      ...B.capacity.filter((c) => c.status === 'constrained').map((c) => ({ title: `Business case: sales capacity in ${c.country}`, why: `SQL load at ${Math.round(c.utilization * 100)}% of capacity.`, owner: 'Management', kpi: 'Utilisation ≤ 90%', source: 'budget.capacity' })),
    ]),
    ...r('D90', [
      ...I.transfers.filter((t) => t.level === 'pilot').slice(0, 2).map((t) => ({ title: `Pilot ${t.source_campaign_id} → ${t.targetCountry}`, why: `Transfer score ${t.score}; adaptations: ${t.adaptations.slice(0, 2).join(' ')}`, owner: 'Growth & Acquisition Manager + local sales', kpi: 'CAC within target after 90 days', source: 'international.transfers' })),
      ...I.readiness.filter((c) => !c.active && /Prepare entry/.test(c.recommendation)).map((c) => ({ title: `Market entry file: ${c.name}`, why: c.recommendation, owner: 'Management', kpi: 'Go/no-go decision', source: 'international.readiness' })),
      { title: 'Quarterly growth review: decisions vs outcomes', why: 'Close the loop: every decision is reviewed against its KPI.', owner: 'Growth & Acquisition Manager', kpi: 'Decision log 100% reviewed', source: 'growthDecisions' },
    ]),
  ];
  return { company: D.meta?.company, asOf: D.meta?.asOf, simulated: true, disclaimer: D.meta?.disclaimer, headlines, kpis: { client: k, candidate: kc }, decisionCounts: B.decisionCounts, experiments: X.summary, handover: { readiness: H.readiness, riskCounts: H.riskCounts, supportDaysLeft: H.supportDaysLeft }, roadmap };
}

const MODULES = {
  handover: { n: 1, name: 'Marketing Handover & Asset Inventory', deps: [], run: (D) => handover.run(D) },
  audit: { n: 2, name: 'Historical Growth Audit', deps: [], run: (D) => audit(D) },
  market: { n: 3, name: 'European Market Intelligence', deps: ['audit'], run: market },
  acquisition: { n: 4, name: 'Multichannel Acquisition', deps: ['audit'], run: acquisition },
  conversion: { n: 5, name: 'Conversion & CRM Lifecycle', deps: [], run: (D) => conversion(D) },
  budget: { n: 6, name: 'Budget Allocation & Marketing Economics', deps: [], run: budget },
  experimentation: { n: 7, name: 'Experimentation Engine', deps: ['budget', 'international'], run: experimentation },
  international: { n: 8, name: 'International Scale Engine', deps: ['market', 'budget'], run: international },
  commsEvents: { n: 9, name: 'Communication & Event Management', deps: [], run: (D) => commsEvents(D) },
  reporting: { n: 10, name: 'Executive Reporting', deps: ['handover', 'audit', 'budget', 'experimentation', 'international', 'conversion'], run: reporting },
};
const ORDER = Object.keys(MODULES).sort((a, b) => MODULES[a].n - MODULES[b].n);

/** Run one module, computing missing dependencies (memoised in `cache`). */
function runModule(id, D, cache = {}, opts = {}) {
  if (cache[id]) return cache[id];
  const m = MODULES[id];
  if (!m) throw new Error(`UNKNOWN_MODULE: ${id}`);
  const deps = {};
  for (const d of m.deps) deps[d] = runModule(d, D, cache, opts);
  cache[id] = m.run(D, deps, opts[id] || {});
  if (opts.onCheckpoint) opts.onCheckpoint(id, cache[id]);
  return cache[id];
}

/** Topological order honouring dependencies. */
function executionPlan() {
  const seen = new Set(), out = [];
  const visit = (id) => { if (seen.has(id)) return; seen.add(id); MODULES[id].deps.forEach(visit); out.push(id); };
  ORDER.forEach(visit);
  return out;
}

function runAll(D, opts = {}) {
  const cache = { ...(opts.resumeFrom || {}) };
  for (const id of executionPlan()) runModule(id, D, cache, opts);
  return { engineVersion: ENGINE_VERSION, meta: D.meta, modules: cache, plan: executionPlan() };
}

module.exports = { MODULES, ORDER, ENGINE_VERSION, runModule, runAll, executionPlan, audit, market, acquisition, conversion, budget, international, commsEvents, reporting };
