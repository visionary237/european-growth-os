/*
 * V2 synthetic data — layered on top of the V1 fixture, with its own seeded PRNG so
 * every V1 number is unchanged. SYNTHETIC: fictional company, invented figures.
 *
 * Consistency rules (tested):
 *  - The cost ledger is the single source of costs. V1 `marketingCosts` is DERIVED
 *    from it (marketing share of each ledger row), so V1 fully-loaded KPIs and FinOps agree.
 *  - Shared costs appear ONCE in the ledger with an allocation split (no double counting).
 *  - The FR outbound funnel ends exactly on the V1 FR-OUT-MULTI-SL campaign figures
 *    (positive replies = V1 leads, meetings = MQLs, opportunities = SQLs, customers).
 *  - FR-OUT-MULTI-SL ledger rows sum exactly to its V1 spend.
 *  - Agent execution costs in the ledger equal the sum of the agent runs.
 */
'use strict';

function prng(seed) {
  let a = seed >>> 0;
  const next = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = next(); while (v === 0) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return { next, gauss };
}
const r2 = (x) => Math.round(x * 100) / 100;

/** Split `total` across items proportionally to weights, never exceeding caps (largest remainder). */
function distribute(total, weights, caps) {
  const n = weights.length; const out = new Array(n).fill(0);
  let remaining = total;
  for (let pass = 0; pass < 5 && remaining > 0; pass++) {
    const open = weights.map((w, i) => (caps && out[i] >= caps[i] ? 0 : w));
    const W = open.reduce((a, b) => a + b, 0); if (!W) break;
    const raw = open.map((w) => (remaining * w) / W);
    const add = raw.map((x, i) => Math.min(Math.floor(x), caps ? caps[i] - out[i] : Infinity));
    add.forEach((x, i) => { out[i] += x; });
    let left = remaining - add.reduce((a, b) => a + b, 0);
    const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [, i] of order) { if (!left) break; if (!caps || out[i] < caps[i]) { out[i]++; left--; } }
    remaining = total - out.reduce((a, b) => a + b, 0);
  }
  return out;
}

/** Tiered price: tiers = [{upTo, unit}] (upTo null = unbounded). */
function tieredCost(qty, tiers) {
  let left = qty, prev = 0, cost = 0;
  for (const t of tiers) { const cap = t.upTo == null ? Infinity : t.upTo - prev; const q = Math.min(left, cap); cost += q * t.unit; left -= q; prev = t.upTo == null ? prev : t.upTo; if (left <= 0) break; }
  return r2(cost);
}

const SENDING_TIERS = [{ upTo: 5000, unit: 0.004 }, { upTo: 20000, unit: 0.003 }, { upTo: null, unit: 0.002 }];
const MAILBOX = { price: 12, emailsPerDay: 40, workingDays: 21 };
const STAGES = ['tam_accounts', 'sourced', 'deduplicated', 'qualified', 'contacts_identified', 'contacts_verified', 'offer_matched', 'outreach_prepared', 'sequenced', 'replies', 'positive_replies', 'meetings', 'opportunities', 'customers'];

function buildV2(F, seed) {
  const R = prng(seed + 7);
  const MONTHS = F.meta.months;
  const out = {};

  // ── Outbound program (RUBICON lane): dimensions ──
  const ICPS = [
    { id: 'ICP-MS', name: 'Multi-site / multi-entity SMEs (200–500 employees)', tam: { FR: 9200, BE: 2100, NL: 2600, DE: 11800 } },
    { id: 'ICP-LW', name: 'Fast-growing SMEs (50–200 employees, hiring ≥ 10/yr)', tam: { FR: 7400, BE: 1900, NL: 2900, DE: 9600 } },
  ];
  const PERSONAS = [{ id: 'hr_director', name: 'HR director', rubicon: 'decision_maker' }, { id: 'cfo', name: 'CFO / finance director', rubicon: 'economic_buyer' }, { id: 'office_manager', name: 'Office & HR manager', rubicon: 'champion' }];
  const OFFERS = [{ id: 'hr-core', name: 'HR Core suite (absences, documents, onboarding)', rubiconOfferId: 'hr-core' }, { id: 'payroll', name: 'Payroll module (multi-entity)', rubiconOfferId: 'payroll' }];
  const PROVIDERS = [{ id: 'PROV-A', name: 'Data provider A (synthetic)', monthlyQuota: 3000, countries: ['FR', 'BE', 'NL', 'DE'] }, { id: 'PROV-B', name: 'Data provider B (synthetic)', monthlyQuota: 1500, countries: ['FR', 'DE'] }];
  const CELLS = [
    { icp: 'ICP-MS', persona: 'hr_director', offer: 'hr-core', provider: 'PROV-A', sequence: 'SEQ-FR-FM', w: 0.30 },
    { icp: 'ICP-MS', persona: 'cfo', offer: 'hr-core', provider: 'PROV-A', sequence: 'SEQ-FR-OPS', w: 0.18 },
    { icp: 'ICP-MS', persona: 'hr_director', offer: 'payroll', provider: 'PROV-B', sequence: 'SEQ-FR-FM', w: 0.14 },
    { icp: 'ICP-LW', persona: 'office_manager', offer: 'hr-core', provider: 'PROV-A', sequence: 'SEQ-FR-OPS', w: 0.20 },
    { icp: 'ICP-LW', persona: 'cfo', offer: 'payroll', provider: 'PROV-B', sequence: 'SEQ-FR-OPS', w: 0.10 },
    { icp: 'ICP-LW', persona: 'hr_director', offer: 'hr-core', provider: 'PROV-B', sequence: 'SEQ-FR-FM', w: 0.08 },
  ];
  out.outboundDims = { icps: ICPS.map(({ id, name, tam }) => ({ id, name, tam_accounts: tam })), personas: PERSONAS, offers: OFFERS, providers: PROVIDERS, stages: STAGES, note: 'Offers and personas are defined for this SaaS case and mapped onto RUBICON roles (decision maker, economic buyer, champion). TAM counts are synthetic.' };

  const outbound = [];
  const frOut = F.performance.filter((r) => r.campaign_id === 'FR-OUT-MULTI-SL');
  for (const p of frOut) {
    // backward from V1 (positive replies = V1 leads) with synthetic but plausible ratios
    const j = (x) => x * (1 + 0.05 * R.gauss());
    const T = {};
    T.customers = p.customers; T.opportunities = p.sqls; T.meetings = p.mqls; T.positive_replies = p.leads;
    T.replies = Math.round(T.positive_replies / j(0.36));
    T.sequenced = Math.round(T.replies / j(0.058));
    T.outreach_prepared = Math.round(T.sequenced * j(1.05));
    T.offer_matched = Math.round(T.outreach_prepared * j(1.04));
    T.contacts_verified = Math.round(T.offer_matched / j(0.93));
    T.contacts_identified = Math.round(T.contacts_verified / j(0.82));
    T.qualified = Math.round(T.contacts_identified / j(2.1));
    T.deduplicated = Math.round(T.qualified / j(0.46));
    T.sourced = Math.round(T.deduplicated / j(0.88));
    const order = ['sourced', 'deduplicated', 'qualified', 'contacts_identified', 'contacts_verified', 'offer_matched', 'outreach_prepared', 'sequenced', 'replies', 'positive_replies', 'meetings', 'opportunities', 'customers'];
    const rows = CELLS.map((c) => ({ month: p.month, country: 'FR', status: 'live', campaign_id: 'FR-OUT-MULTI-SL', icp: c.icp, persona: c.persona, offer: c.offer, provider: c.provider, sequence_id: c.sequence }));
    let caps = null;
    for (const s of order) {
      const v = distribute(T[s], CELLS.map((c) => c.w), s === 'contacts_identified' ? null : caps); // accounts → contacts: new unit, no subset cap
      rows.forEach((row, i) => { row[s] = v[i]; });
      caps = v;
    }
    rows.forEach((row) => { row.tam_accounts = ICPS.find((i) => i.id === row.icp).tam.FR; });
    outbound.push(...rows);
  }
  // Pilots: prepared, NOT sent (awaiting approval) — no prospecting is triggered
  for (const [country, seq, provider] of [['BE', 'SEQ-BE-FM-DRAFT', 'PROV-A'], ['NL', 'SEQ-NL-OPS-DRAFT', 'PROV-A'], ['DE', 'SEQ-DE-FM-DRAFT', 'PROV-B']]) {
    const sourced = Math.round(380 + 160 * R.next());
    const row = { month: '2026-11', country, status: 'pilot_awaiting_approval', campaign_id: null, icp: 'ICP-MS', persona: 'hr_director', offer: 'hr-core', provider, sequence_id: seq, tam_accounts: ICPS[0].tam[country], sourced };
    row.deduplicated = Math.round(sourced * 0.87); row.qualified = Math.round(row.deduplicated * (country === 'DE' ? 0.38 : 0.44));
    row.contacts_identified = Math.round(row.qualified * 2.0); row.contacts_verified = Math.round(row.contacts_identified * (country === 'DE' ? 0.71 : 0.8));
    row.offer_matched = Math.round(row.contacts_verified * 0.92); row.outreach_prepared = row.offer_matched;
    for (const s of ['sequenced', 'replies', 'positive_replies', 'meetings', 'opportunities', 'customers']) row[s] = 0;
    outbound.push(row);
  }
  out.outboundFunnel = outbound;

  // ── Sequences + step/variant stats (FR live reconcile with funnel) ──
  const STEPS = [{ step: 1, day: 0, channel: 'email', share: 0.42 }, { step: 2, day: 3, channel: 'email', share: 0.28 }, { step: 3, day: 7, channel: 'call_task', share: 0.18 }, { step: 4, day: 12, channel: 'email', share: 0.12 }];
  out.sequences = [
    { id: 'SEQ-FR-FM', name: 'HR directors · time lost on manual HR admin', country: 'FR', language: 'fr', status: 'live', icp: 'ICP-MS', persona: 'hr_director', offer: 'hr-core', personalization: 'segment + 1 account signal', steps: STEPS.map(({ step, day, channel }) => ({ step, day, channel })), variants: [{ id: 'A', subject: 'Hours lost on HR admin at your sites' }, { id: 'B', subject: 'Question about your HR software renewal' }], owner: 'Echo (drafts) · Head of Marketing Europe (approval)', mode: 'simulation_and_drafts' },
    { id: 'SEQ-FR-OPS', name: 'CFOs · one payroll across entities', country: 'FR', language: 'fr', status: 'live', icp: 'ICP-LW', persona: 'cfo', offer: 'hr-core', personalization: 'segment', steps: STEPS.map(({ step, day, channel }) => ({ step, day, channel })), variants: [{ id: 'A', subject: 'One payroll for all your entities' }, { id: 'B', subject: 'Harmonising HR and payroll across entities' }], owner: 'Echo (drafts) · Head of Marketing Europe (approval)', mode: 'simulation_and_drafts' },
    ...[['BE', 'SEQ-BE-FM-DRAFT', 'fr/nl'], ['NL', 'SEQ-NL-OPS-DRAFT', 'nl'], ['DE', 'SEQ-DE-FM-DRAFT', 'de']].map(([c, id, lang]) => ({ id, name: `HR directors · ${c} pilot (draft)`, country: c, language: lang, status: 'draft_awaiting_approval', icp: 'ICP-MS', persona: 'hr_director', offer: 'hr-core', personalization: 'segment', steps: STEPS.map(({ step, day, channel }) => ({ step, day, channel })), variants: [{ id: 'A', subject: '(native-language subject to write — not machine-translated)' }], owner: 'Echo (drafts) · local sales lead (review)', mode: 'drafts_only' })),
  ];
  const seqStats = [];
  for (const m of [...new Set(outbound.filter((o) => o.status === 'live').map((o) => o.month))]) {
    for (const seq of ['SEQ-FR-FM', 'SEQ-FR-OPS']) {
      const rows = outbound.filter((o) => o.month === m && o.sequence_id === seq);
      const S = (k) => rows.reduce((a, r) => a + r[k], 0);
      const enrolled = S('sequenced'), replies = S('replies'), pos = S('positive_replies'), meetings = S('meetings'), opps = S('opportunities');
      const cells = STEPS.flatMap((st) => ['A', 'B'].map((v) => ({ st, v, w: st.share * (v === 'A' ? 0.47 : 0.53) })));
      const rep = distribute(replies, cells.map((c) => c.w)); const ps = distribute(pos, cells.map((c) => c.w), rep);
      const mt = distribute(meetings, cells.map((c) => c.w), ps); const op = distribute(opps, cells.map((c) => c.w), mt);
      let reachA = Math.round(enrolled * 0.5), reachB = enrolled - reachA;
      cells.forEach((c, i) => {
        const reach = c.v === 'A' ? reachA : reachB;
        const sent = c.st.channel === 'email' ? reach : 0;
        const bounced = c.st.channel === 'email' ? Math.round(sent * (0.018 + 0.012 * R.next())) : 0;
        const nonPos = rep[i] - ps[i];
        const cls = [0, 0, 0, 0, 0]; // neutral, objection, not now, out of office, unsubscribe
        for (let k = 0; k < nonPos; k++) { const x = R.next(); cls[x < 0.34 ? 0 : x < 0.58 ? 1 : x < 0.78 ? 2 : x < 0.9 ? 3 : 4]++; }
        const [neutral, objection, notNow, ooo, unsub] = cls;
        seqStats.push({ id: `SS-${seq}-${m}-${c.st.step}${c.v}`, month: m, sequence_id: seq, step: c.st.step, channel: c.st.channel, variant: c.v, contacts_reached: reach, sent, delivered: sent - bounced, bounced, calls_made: c.st.channel === 'call_task' ? Math.round(reach * 0.6) : 0, replies: rep[i], replies_positive: ps[i], replies_neutral: neutral, replies_objection: objection, replies_not_now: notNow, replies_unsubscribe: unsub, replies_out_of_office: ooo, meetings: mt[i], opportunities: op[i] });
        if (c.v === 'A') reachA = Math.max(0, reachA - rep[i]); else reachB = Math.max(0, reachB - rep[i]);
      });
    }
  }
  out.sequenceStats = seqStats;

  // ── Agent runs (synthetic Mission Control history) ──
  const IDS = ['atlas', 'scout', 'hunter', 'echo', 'pulse', 'pixel', 'nova', 'orbit', 'ledger', 'vision'];
  const MISSIONS = { atlas: 'Refresh market scores', scout: 'Source accounts for a segment', hunter: 'Qualify accounts & contacts', echo: 'Draft sequence variants', pulse: 'CRM hygiene & lifecycle review', pixel: 'Brief content from keyword gaps', nova: 'Read out experiments', orbit: 'Score playbook transfer', ledger: 'Reconcile marketing costs', vision: 'Draft executive report' };
  const UNIT = { atlas: 0.18, scout: 0.06, hunter: 0.05, echo: 0.09, pulse: 0.07, pixel: 0.22, nova: 0.11, orbit: 0.14, ledger: 0.04, vision: 0.31 };
  const VOLUME = { atlas: 4, scout: 22, hunter: 30, echo: 26, pulse: 18, pixel: 8, nova: 6, orbit: 5, ledger: 10, vision: 4 };
  const runs = []; let n = 0;
  for (const m of ['2026-09', '2026-10', '2026-11']) {
    for (const a of IDS) {
      const k = Math.max(1, Math.round(VOLUME[a] * (0.8 + 0.4 * R.next())));
      for (let i = 0; i < k; i++) {
        n++;
        const day = 1 + Math.floor(R.next() * 27);
        const roll = R.next();
        let status = roll < 0.06 ? 'error' : roll < 0.16 ? 'needs_approval' : 'done';
        if (m === '2026-11' && day > 26) status = R.next() < 0.5 ? 'running' : 'pending';
        const tokens = Math.round(2000 + 9000 * R.next());
        const cost = status === 'pending' ? 0 : r2(UNIT[a] * (0.6 + 0.8 * R.next()));
        runs.push({ id: `RUN-${String(n).padStart(4, '0')}`, agent: a, mission: MISSIONS[a], month: m, date: `${m}-${String(day).padStart(2, '0')}`, status, duration_s: status === 'pending' ? null : Math.round(20 + 260 * R.next()), tokens: status === 'pending' ? 0 : tokens, cost_eur: cost, outputs: status === 'done' || status === 'needs_approval' ? 1 + Math.floor(R.next() * 6) : 0, validated: status === 'done' ? R.next() > 0.04 : false, error: status === 'error' ? (R.next() < 0.5 ? 'validator_rejected_unsupported_number' : 'source_data_missing') : null, synthetic: true });
      }
    }
  }
  out.agentRuns = runs;

  // ── Cost ledger (single source of costs) ──
  const L = [];
  const add = (row) => { L.push({ currency: 'EUR', status: 'simulated', fixed_or_variable: 'variable', allocation: { [row.cost_center === 'sales' ? 'sales' : 'marketing']: 1 }, allocation_method: 'direct', country: null, campaign_id: null, channel: null, agent: null, workflow: null, tool_id: null, program: null, ...row, total_eur: r2(row.total_eur) }); };
  const toolFor = { google_search: 'TOOL-GADS', linkedin_ads: 'TOOL-LIADS', meta_ads: 'TOOL-META', review_sites: 'TOOL-REVIEWS', seo: null };
  for (const p of F.performance) {
    if (p.campaign_id === 'FR-OUT-MULTI-SL') continue;
    const seo = p.channel === 'seo';
    add({ id: `CL-${p.campaign_id}-${p.month}`, date: `${p.month}-28`, month: p.month, vendor: seo ? 'Content studio (synthetic)' : `${p.channel} platform`, category: seo ? 'content_production' : 'paid_media', quantity: seo ? 4 : p.clicks ?? null, unit: seo ? 'articles' : 'clicks', unit_cost: seo ? r2(p.spend_eur / 4) : p.clicks ? r2(p.spend_eur / p.clicks) : null, total_eur: p.spend_eur, country: p.country, campaign_id: p.campaign_id, channel: p.channel, cost_center: 'marketing', tool_id: seo ? 'TOOL-CMS' : toolFor[p.channel], workflow: null });
  }
  // FR outbound: exact split of the V1 campaign spend, quantities from the funnel
  for (const p of frOut) {
    const rows = outbound.filter((o) => o.month === p.month && o.country === 'FR');
    const S = (k) => rows.reduce((a, r) => a + r[k], 0);
    const emails = seqStats.filter((s) => s.month === p.month).reduce((a, s) => a + s.sent, 0);
    const mailboxes = Math.max(2, Math.ceil(emails / (MAILBOX.emailsPerDay * MAILBOX.workingDays)));
    const sending = tieredCost(emails, SENDING_TIERS), mbx = mailboxes * MAILBOX.price;
    const rest = p.spend_eur - sending - mbx;
    const parts = [['data_sourcing', 0.34, S('sourced'), 'accounts', 'TOOL-DATA-A', 'scout'], ['contact_enrichment', 0.36, S('contacts_identified'), 'contacts', 'TOOL-ENRICH', 'hunter'], ['email_verification', 0.12, S('contacts_identified'), 'checks', 'TOOL-VERIFY', 'hunter'], ['ai_tokens', 0.18, S('outreach_prepared'), 'drafts', 'TOOL-LLM', 'echo']];
    let acc = 0;
    parts.forEach(([cat, share, qty, unit, tool, agent], i) => {
      const amt = i === parts.length - 1 ? r2(rest - acc) : r2(rest * share); acc = r2(acc + amt);
      add({ id: `CL-OUT-FR-${cat}-${p.month}`, date: `${p.month}-28`, month: p.month, vendor: { data_sourcing: 'Data providers A/B (synthetic)', contact_enrichment: 'Enrichment service (synthetic)', email_verification: 'Verification service (synthetic)', ai_tokens: 'LLM provider (not connected in demo)' }[cat], category: cat, quantity: qty, unit, unit_cost: qty ? r2(amt / qty) : null, total_eur: amt, country: 'FR', campaign_id: 'FR-OUT-MULTI-SL', channel: 'outbound', cost_center: 'marketing', tool_id: tool, agent, workflow: 'RUBICON daily run', program: 'OUT-FR' });
    });
    add({ id: `CL-OUT-FR-email_sending-${p.month}`, date: `${p.month}-28`, month: p.month, vendor: 'Sending platform (synthetic)', category: 'email_sending', quantity: emails, unit: 'emails', unit_cost: emails ? Math.round((sending / emails) * 10000) / 10000 : null, total_eur: sending, country: 'FR', campaign_id: 'FR-OUT-MULTI-SL', channel: 'outbound', cost_center: 'marketing', tool_id: 'TOOL-SEND', agent: 'echo', program: 'OUT-FR', pricing: { model: 'tiered', tiers: SENDING_TIERS } });
    add({ id: `CL-OUT-FR-domains_mailboxes-${p.month}`, date: `${p.month}-28`, month: p.month, vendor: 'Mailbox & domain provider (synthetic)', category: 'domains_mailboxes', quantity: mailboxes, unit: 'mailboxes', unit_cost: MAILBOX.price, total_eur: mbx, country: 'FR', campaign_id: 'FR-OUT-MULTI-SL', channel: 'outbound', cost_center: 'marketing', tool_id: 'TOOL-MBX', fixed_or_variable: 'step', program: 'OUT-FR', pricing: { model: 'step', unitCapacity: `${MAILBOX.emailsPerDay} emails/day per mailbox` } });
  }
  // Outbound pilots (data costs only: nothing sent)
  for (const o of outbound.filter((x) => x.status !== 'live')) {
    add({ id: `CL-OUT-${o.country}-data_sourcing-2026-11`, date: '2026-11-25', month: '2026-11', vendor: 'Data providers A/B (synthetic)', category: 'data_sourcing', quantity: o.sourced, unit: 'accounts', unit_cost: 0.3, total_eur: o.sourced * 0.3, country: o.country, channel: 'outbound', cost_center: 'marketing', tool_id: o.provider === 'PROV-A' ? 'TOOL-DATA-A' : 'TOOL-DATA-B', agent: 'scout', program: `OUT-PILOT-${o.country}` });
    add({ id: `CL-OUT-${o.country}-contact_enrichment-2026-11`, date: '2026-11-26', month: '2026-11', vendor: 'Enrichment service (synthetic)', category: 'contact_enrichment', quantity: o.contacts_identified, unit: 'contacts', unit_cost: 0.42, total_eur: o.contacts_identified * 0.42, country: o.country, channel: 'outbound', cost_center: 'marketing', tool_id: 'TOOL-ENRICH', agent: 'hunter', program: `OUT-PILOT-${o.country}` });
    add({ id: `CL-OUT-${o.country}-email_verification-2026-11`, date: '2026-11-26', month: '2026-11', vendor: 'Verification service (synthetic)', category: 'email_verification', quantity: o.contacts_identified, unit: 'checks', unit_cost: 0.012, total_eur: o.contacts_identified * 0.012, country: o.country, channel: 'outbound', cost_center: 'marketing', tool_id: 'TOOL-VERIFY', agent: 'hunter', program: `OUT-PILOT-${o.country}` });
  }
  // Monthly fixed & shared costs
  MONTHS.forEach((m, i) => {
    const d = `${m}-01`;
    if (i <= 10) add({ id: `CL-FREELANCE-${m}`, date: d, month: m, vendor: 'Freelance marketer (contract ends 2026-11-30)', category: 'freelancers', quantity: 1, unit: 'retainer', unit_cost: 6500, total_eur: 6500, fixed_or_variable: 'fixed', cost_center: 'marketing' });
    add({ id: `CL-CRM-${m}`, date: d, month: m, vendor: 'CRM suite (synthetic)', category: 'crm_subscriptions', quantity: 14, unit: 'seats', unit_cost: 64, total_eur: 896, fixed_or_variable: 'fixed', cost_center: 'shared', allocation: { marketing: 0.4, sales: 0.6 }, allocation_method: 'seats (marketing 4/10 active usage share, demo assumption)', tool_id: 'TOOL-CRM' });
    add({ id: `CL-SAAS-${m}`, date: d, month: m, vendor: 'Design, PM & webinar tools (synthetic)', category: 'saas_licenses', quantity: 6, unit: 'seats', unit_cost: 38, total_eur: 228, fixed_or_variable: 'fixed', cost_center: 'marketing', tool_id: 'TOOL-SAAS' });
    add({ id: `CL-N8N-${m}`, date: d, month: m, vendor: 'n8n self-hosted (VPS)', category: 'n8n_orchestration', quantity: 1, unit: 'instance', unit_cost: 29, total_eur: 29, fixed_or_variable: 'fixed', cost_center: 'shared', allocation: { marketing: 0.7, sales: 0.3 }, allocation_method: 'workflow count share (demo assumption)', tool_id: 'TOOL-N8N' });
    add({ id: `CL-COMPUTE-${m}`, date: d, month: m, vendor: 'Cloud compute (synthetic)', category: 'compute', quantity: 1, unit: 'vm', unit_cost: 36, total_eur: 36, fixed_or_variable: 'fixed', cost_center: 'marketing', tool_id: 'TOOL-N8N' });
    add({ id: `CL-STORAGE-${m}`, date: d, month: m, vendor: 'Object storage (synthetic)', category: 'data_storage', quantity: 120, unit: 'GB', unit_cost: 0.1, total_eur: 12, fixed_or_variable: 'variable', cost_center: 'marketing', tool_id: 'TOOL-N8N' });
    add({ id: `CL-BACKUP-${m}`, date: d, month: m, vendor: 'Backup service (synthetic)', category: 'backups', quantity: 1, unit: 'plan', unit_cost: 9, total_eur: 9, fixed_or_variable: 'fixed', cost_center: 'marketing', tool_id: 'TOOL-N8N' });
    add({ id: `CL-API-${m}`, date: d, month: m, vendor: 'Platform APIs (synthetic)', category: 'api_consumption', quantity: 1, unit: 'bundle', unit_cost: 18, total_eur: 18, fixed_or_variable: 'variable', cost_center: 'marketing', tool_id: 'TOOL-N8N' });
    add({ id: `CL-HR-MKT-${m}`, date: d, month: m, vendor: 'Internal payroll', category: 'human_resources', quantity: 0.5, unit: 'FTE', unit_cost: 3800, total_eur: 1900, fixed_or_variable: 'fixed', cost_center: 'marketing', program: 'marketing_assistant' });
    const reps = F.countries.reduce((a, c) => a + c.sales_reps * (c.id === 'DE' && i < 6 ? 0 : c.id === 'ES' && i < 9 ? 0 : 1), 0);
    add({ id: `CL-HR-SALES-${m}`, date: d, month: m, vendor: 'Internal payroll', category: 'human_resources', quantity: reps, unit: 'FTE', unit_cost: 4800, total_eur: reps * 4800, fixed_or_variable: 'fixed', cost_center: 'sales', program: 'sales_team' });
    if (i >= 6) add({ id: `CL-TRANSL-${m}`, date: d, month: m, vendor: 'Translation agency (synthetic)', category: 'translation', quantity: i === 6 ? 18000 : 4000, unit: 'words', unit_cost: 0.08, total_eur: i === 6 ? 1440 : 320, country: i >= 9 && i % 2 ? 'ES' : 'DE', cost_center: 'marketing' });
    if (i >= 9) add({ id: `CL-PARTNER-${m}`, date: d, month: m, vendor: 'SME employers federation (fictional)', category: 'partnerships', quantity: 1, unit: 'membership', unit_cost: 500, total_eur: 500, fixed_or_variable: 'fixed', country: 'FR', channel: 'partnerships', cost_center: 'marketing' });
  });
  for (const e of F.events.filter((x) => x.status === 'completed')) add({ id: `CL-EVENT-${e.id}`, date: e.date, month: e.date.slice(0, 7), vendor: 'Event organiser (synthetic)', category: 'events', quantity: 1, unit: 'event', unit_cost: e.cost_eur, total_eur: e.cost_eur, country: e.country, channel: 'events', cost_center: 'marketing', program: e.id, fixed_or_variable: 'fixed' });
  // Agent executions = sum of runs (per agent, per month)
  const byAM = {};
  for (const r of runs) { const k = `${r.agent}|${r.month}`; byAM[k] = byAM[k] || { n: 0, c: 0 }; if (r.cost_eur > 0) { byAM[k].n++; byAM[k].c += r.cost_eur; } }
  for (const [k, v] of Object.entries(byAM)) { const [agent, m] = k.split('|'); add({ id: `CL-AGENT-${agent}-${m}`, date: `${m}-28`, month: m, vendor: 'Agent runtime (fixture: deterministic, no LLM billed)', category: 'ai_agent_executions', quantity: v.n, unit: 'missions', unit_cost: r2(v.c / v.n), total_eur: v.c, cost_center: 'marketing', agent, tool_id: 'TOOL-GOS' }); }
  out.costLedger = L.sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : a.id < b.id ? -1 : 1));

  // V1 marketingCosts DERIVED from the ledger (marketing share only) → V1 fully-loaded = FinOps fully-loaded marketing
  const perfIds = new Set(F.performance.map((p) => p.campaign_id));
  const v1cat = (c) => ({ paid_media: 'media', content_production: 'content', freelancers: 'freelance_fees', events: 'events' }[c] || (['data_sourcing', 'contact_enrichment', 'email_verification', 'email_sending', 'domains_mailboxes', 'ai_tokens'].includes(c) ? 'tools_and_enrichment' : c === 'human_resources' || c === 'translation' || c === 'partnerships' ? 'other' : 'martech'));
  const derived = [];
  for (const l of out.costLedger) {
    const share = l.allocation.marketing || 0; if (!share) continue;
    derived.push({ id: `MC-${l.id}`, month: l.month, category: v1cat(l.category), campaign_id: l.campaign_id && perfIds.has(l.campaign_id) ? l.campaign_id : null, country: l.country, business_unit: l.campaign_id ? (F.campaigns.find((c) => c.id === l.campaign_id) || {}).business_unit || null : null, funnel: l.campaign_id ? (F.campaigns.find((c) => c.id === l.campaign_id) || {}).funnel || null : null, amount_eur: r2(l.total_eur * share), vendor_type: l.category, ledger_id: l.id });
  }
  out.marketingCosts = derived;

  // ── Cost budget (plan) per month × category ──
  const cats = [...new Set(out.costLedger.map((l) => l.category))];
  const budgets = [];
  for (const m of MONTHS) for (const c of cats) {
    const actual = out.costLedger.filter((l) => l.month === m && l.category === c).reduce((a, l) => a + l.total_eur, 0);
    if (!actual && R.next() < 0.7) continue;
    budgets.push({ id: `CB-${m}-${c}`, month: m, category: c, planned_eur: r2(Math.round(actual * (0.85 + 0.3 * R.next()) / 10) * 10) });
  }
  out.costBudgets = budgets;

  // ── Growth stack registry ──
  const T = (id, name, fn, vendor, owner, users, deps, countries, status, usage, data, risks, alternatives) => ({ id, name, function: fn, vendor, owner, users, dependencies: deps, countries, status, usage_level: usage, data_processed: data, risks, alternatives });
  out.stackTools = [
    T('TOOL-CRM', 'CRM suite', 'crm', 'Vendor A (synthetic)', 'company', 14, [], ['FR', 'BE', 'NL', 'DE', 'ES'], 'active', 0.82, ['contacts', 'deals'], 'MQL definition not written down', 'Any mainstream CRM'),
    T('TOOL-GADS', 'Google Ads', 'paid_search', 'Google', 'company', 2, ['TOOL-GA4'], ['FR', 'BE', 'NL', 'DE', 'ES'], 'active', 0.9, ['campaign data'], null, null),
    T('TOOL-LIADS', 'LinkedIn Campaign Manager', 'paid_social', 'LinkedIn', 'company', 2, ['TOOL-GA4'], ['FR', 'BE', 'NL', 'DE'], 'active', 0.75, ['matched audiences'], 'Audience consent basis undocumented', null),
    T('TOOL-META', 'Meta Ads', 'paid_social', 'Meta', 'freelancer', 1, ['TOOL-GA4'], ['FR', 'BE', 'ES'], 'active', 0.55, ['custom audiences'], 'Ad account in freelancer portfolio', null),
    T('TOOL-REVIEWS', 'Review-site vendor profiles & PPC', 'review_sites', 'Review sites (synthetic)', 'company', 3, [], ['FR', 'BE', 'NL', 'DE'], 'active', 0.88, ['category listings', 'trial sign-ups'], null, null),
    T('TOOL-PRODUCT', 'Product analytics (trial activation)', 'product_analytics', 'Vendor D (synthetic)', 'company', 4, ['TOOL-CRM'], ['FR', 'BE', 'NL', 'DE', 'ES'], 'active', 0.7, ['product events'], 'PQL definition shared with Product, not yet with Sales', null),
    T('TOOL-GA4', 'GA4 + Tag Manager', 'analytics', 'Google', 'freelancer', 2, [], ['FR', 'BE', 'NL', 'DE', 'ES'], 'active', 0.7, ['web events'], 'GTM container owned by freelancer', null),
    T('TOOL-CMS', 'Website CMS & content hub', 'content', 'CMS (synthetic)', 'company', 3, [], ['FR'], 'active', 0.6, ['content'], null, null),
    T('TOOL-LP', 'No-code landing page builder', 'landing_pages', 'Vendor C (synthetic)', 'freelancer', 1, ['TOOL-CRM'], ['FR', 'BE', 'NL'], 'to_migrate', 0.4, ['form submissions'], 'Hosted in freelancer workspace', 'CMS landing templates (TOOL-CMS)'),
    T('TOOL-N8N', 'n8n self-hosted', 'orchestration', 'n8n (self-hosted)', 'company', 2, [], ['FR', 'BE', 'NL', 'DE', 'ES'], 'active', 0.65, ['workflow payloads'], null, null),
    T('TOOL-GOS', 'European Growth OS engine', 'decision_engine', 'Internal (this repository)', 'company', 2, ['TOOL-N8N'], ['FR', 'BE', 'NL', 'DE', 'ES', 'IT', 'PL'], 'active', 0.5, ['aggregates only'], null, null),
    T('TOOL-RUBICON', 'RUBICON GTM engine', 'outbound_engine', 'Internal (MIT, vendored)', 'company', 2, ['TOOL-N8N', 'TOOL-CRM'], ['FR'], 'active', 0.5, ['accounts', 'contacts'], null, null),
    T('TOOL-DATA-A', 'Data provider A', 'data_sourcing', 'Provider A (synthetic)', 'company', 1, [], ['FR', 'BE', 'NL', 'DE'], 'active', 0.8, ['company data'], null, 'Data provider B'),
    T('TOOL-DATA-B', 'Data provider B', 'data_sourcing', 'Provider B (synthetic)', 'company', 1, [], ['FR', 'DE'], 'active', 0.35, ['company data'], 'Overlaps provider A', 'Data provider A'),
    T('TOOL-ENRICH', 'Contact enrichment', 'contact_enrichment', 'Enrichment service (synthetic)', 'company', 1, ['TOOL-DATA-A'], ['FR', 'BE', 'NL', 'DE'], 'active', 0.7, ['contact data'], 'Personal data: DPA to confirm', null),
    T('TOOL-VERIFY', 'Email verification', 'email_verification', 'Verification service (synthetic)', 'company', 1, ['TOOL-ENRICH'], ['FR', 'BE', 'NL', 'DE'], 'active', 0.7, ['email addresses'], null, null),
    T('TOOL-SEND', 'Sequence sending platform', 'email_sending', 'Sending platform (synthetic)', 'company', 1, ['TOOL-MBX', 'TOOL-VERIFY'], ['FR'], 'active', 0.6, ['emails'], 'Simulation mode only in this demo', null),
    T('TOOL-MBX', 'Sending domains & mailboxes', 'domains_mailboxes', 'Mailbox provider (synthetic)', 'company', 1, [], ['FR'], 'active', 0.75, ['mailboxes'], 'Deliverability depends on warm-up', null),
    T('TOOL-LLM', 'LLM API', 'ai_generation', 'Not connected (fixture mode)', 'company', 0, ['TOOL-GOS'], ['FR'], 'planned', 0, ['prompts'], 'Must stay behind the agent validator', 'Deterministic agents (current)'),
    T('TOOL-SAAS', 'Design, PM & webinar tools', 'productivity', 'Various (synthetic)', 'company', 6, [], ['FR', 'BE', 'NL'], 'active', 0.45, ['internal docs'], null, null),
  ];

  // ── Content assets & keywords (FR client content hub; leads reconcile with V1 FR-SEO-ALL-SL) ──
  const seo = F.performance.filter((r) => r.campaign_id === 'FR-SEO-ALL-SL');
  const ASSETS = [
    ['CT-01', 'Guide: choosing HR software for a 50–500 employee company', 'guide', 'logiciel rh pme', 'commercial', '2025-12', 1.0],
    ['CT-02', 'Template: employee onboarding checklist', 'lead_magnet', 'checklist onboarding salarié', 'informational', '2026-01', 0.8],
    ['CT-03', 'Landing: HR software demo in 30 minutes', 'landing_page', 'démo logiciel rh', 'transactional', '2025-12', 1.3],
    ['CT-04', 'Article: absence management without spreadsheets', 'article', 'gestion des absences logiciel', 'informational', '2026-03', 0.6],
    ['CT-05', 'Landing: HR & payroll for multi-entity companies', 'landing_page', 'logiciel paie multi-sociétés', 'transactional', '2026-04', 0.9],
    ['CT-06', 'Webinar replay: payroll compliance 2026 for SMEs', 'webinar_replay', 'conformité paie 2026', 'informational', '2026-05', 0.5],
    ['CT-07', 'Calculator: time saved by automating HR admin', 'lead_magnet', 'temps gestion administrative rh', 'commercial', '2026-07', 0.7],
    ['CT-08', 'Article: HR software vs spreadsheets, a cost comparison', 'article', 'logiciel rh vs excel', 'informational', '2026-09', 0.4],
  ];
  out.contentAssets = ASSETS.map(([id, title, type, keyword, intent, month]) => ({ id, title, type, country: 'FR', language: 'fr', funnel: 'client', keyword, intent, status: 'published', published_month: month, owner: 'Pixel (briefs) · content studio (production)', production_cost_eur: null }))
    .concat([['CT-09', 'Landing: HR software for Belgian SMEs (NL)', 'landing_page', 'hr software kmo', 'transactional', 'BE', 'nl', 'production'], ['CT-10', 'Guide: Personalsoftware für den Mittelstand', 'guide', 'Personalsoftware Mittelstand', 'commercial', 'DE', 'de', 'backlog'], ['CT-11', 'Article: employee self-service in 5 steps', 'article', 'portail salarié', 'informational', 'FR', 'fr', 'backlog']].map(([id, title, type, keyword, intent, country, language, status]) => ({ id, title, type, country, language, funnel: 'client', keyword, intent, status, published_month: null, owner: 'Pixel (briefs) · content studio (production)', production_cost_eur: null })));
  const contentPerf = [];
  for (const p of seo) {
    const live = ASSETS.filter((a) => a[5] <= p.month);
    const age = (a) => Math.max(1, MONTHS.indexOf(p.month) - MONTHS.indexOf(a[5]) + 1);
    const w = live.map((a) => a[6] * Math.min(1, 0.35 + 0.13 * age(a)));
    const leads = distribute(p.leads, w), mqls = distribute(p.mqls, w, leads), sqls = distribute(p.sqls, w, mqls);
    const cost = distribute(Math.round(p.spend_eur), live.map((a) => (a[5] === p.month ? 3 : 1)));
    live.forEach((a, i) => { const sessions = Math.round(leads[i] / (0.008 + 0.01 * R.next()) + 200 * age(a)); contentPerf.push({ id: `CP-${a[0]}-${p.month}`, asset_id: a[0], month: p.month, sessions, leads: leads[i], qualified_leads: mqls[i], sqls: sqls[i], production_and_update_cost_eur: cost[i] }); });
  }
  out.contentPerformance = contentPerf;
  out.keywordOpportunities = [
    ['démo logiciel rh', 'FR', 'transactional', 'CT-03'], ['logiciel rh pme', 'FR', 'transactional', 'CT-01'], ['logiciel paie multi-sociétés', 'FR', 'commercial', 'CT-05'], ['hr software kmo', 'BE', 'transactional', 'CT-09'],
    ['HR Software KMU', 'DE', 'transactional', null], ['Personalsoftware Mittelstand', 'DE', 'commercial', 'CT-10'], ['modèle checklist onboarding', 'FR', 'informational', null], ['software rrhh pymes', 'ES', 'transactional', null],
  ].map(([keyword, country, intent, asset], i) => ({ id: `KW-${String(i + 1).padStart(2, '0')}`, keyword, country, intent, monthly_volume_index: Math.round(20 + 80 * R.next()), difficulty_index: Math.round(20 + 70 * R.next()), current_position: asset && R.next() < 0.6 ? Math.round(4 + 30 * R.next()) : null, target_asset_id: asset, synthetic: true }));

  // ── Channel assumptions (only where the data cannot be observed) ──
  out.channelAssumptions = [
    { id: 'CA-CALL-FR', channel_family: 'outbound_calling', country: 'FR', fixed_cost_month: 0, variable_cost_per_unit: 4.2, unit: 'connected call', current_units_month: 150, capacity_units_month: 240, unit_to_customer_rate: 0.004, lag_days: 60, tam_units: 9000, human_hours_per_unit: 0.12, human_hours_available_month: 30, data_quality: 0.78, source: 'assumed', uncertainty: 'high', note: 'Call tasks are steps of the FR sequences; outcomes not tracked separately yet.' },
    { id: 'CA-REACT-ALL', channel_family: 'crm_reactivation', country: 'ALL', fixed_cost_month: 150, variable_cost_per_unit: 2.5, unit: 'churned account worked', current_units_month: 0, capacity_units_month: 60, unit_to_customer_rate: 0.08, lag_days: 30, tam_units: null, human_hours_per_unit: 0.5, human_hours_available_month: 20, data_quality: 0.9, source: 'assumed', uncertainty: 'medium', note: 'TAM = churned customers observed in CRM (computed by the engine).' },
    { id: 'CA-PART-FR', channel_family: 'partnerships', country: 'FR', fixed_cost_month: 500, variable_cost_per_unit: 0, unit: 'introduction', current_units_month: 3, capacity_units_month: 6, unit_to_customer_rate: 0.12, lag_days: 75, tam_units: 40, human_hours_per_unit: 3, human_hours_available_month: 20, data_quality: 0.6, source: 'assumed', uncertainty: 'high', note: 'Started 2026-09; no customer observed yet.' },
  ];

  // ── Objectives (demo targets, set for illustration) ──
  out.objectives = [
    ['FR', 120, 3000, 6500000, 1100], ['BE', 30, 3200, 1400000, 400], ['NL', 32, 3200, 1600000, 320], ['DE', 15, 4500, 900000, 120], ['ES', 3, 3000, 150000, 40],
  ].map(([country, clients, cacCap, pipeline, placements]) => ({ id: `OBJ-${country}`, period: '2025-12/2026-11', country, new_clients_target: clients, pipeline_target_eur: pipeline, placements_target: placements, cac_cap_eur: cacCap, source: 'demo target (illustrative)' }));

  // ── Playbooks (results are NOT stored: the engine computes them from linked data) ──
  const PB = (id, name, stage, o) => ({ id, name, lifecycle_stage: stage, version: o.version || '1.0', owner: o.owner || 'Head of Marketing Europe', ...o });
  out.playbooks = [
    PB('PB-01', 'High-intent search · HR software demo requests', 'scale', { objective: 'New B2B customers at CAC below target', icp: 'SMEs searching for HR software (search intent)', persona: 'HR or office manager', offer: 'HR Core suite', channel: 'google_search', countries: ['FR', 'BE', 'NL'], hypothesis: 'Search intent converts at CAC ≤ target in every mature market.', workflow: 'Module 4 · Acquisition / n8n 04', agents: ['atlas', 'nova'], stack: ['TOOL-GADS', 'TOOL-GA4', 'TOOL-CRM'], human_resources: '0.2 FTE marketing + local account executive', protocol: 'Country launch at min test budget, 8-week read, then response-curve check before scaling.', limits: 'Saturates once marginal CAC exceeds 1.25× target.', success_criteria: [{ metric: 'cac', operator: '<=', threshold: 'business-unit target' }], replication_conditions: ['Native-language keywords', 'Sales capacity ≥ projected SQLs', 'Local landing page'], linked_campaigns: ['FR-GS-CORE-SL', 'BE-GS-CORE-SL', 'NL-GS-CORE-SL'], linked_experiments: ['EXP-01', 'EXP-04'], version: '2.1' }),
    PB('PB-02', 'Outbound · multi-site SMEs (RUBICON lane)', 'stack', { objective: 'Meetings with HR and finance decision makers', icp: 'Multi-site / multi-entity SMEs', persona: 'HR director', offer: 'HR Core suite', channel: 'outbound', countries: ['FR'], hypothesis: 'Qualified account lists + offer matching produce meetings at a cost per opportunity below paid social.', workflow: 'RUBICON daily run + Outbound Operations', agents: ['scout', 'hunter', 'echo', 'pulse'], stack: ['TOOL-RUBICON', 'TOOL-DATA-A', 'TOOL-ENRICH', 'TOOL-VERIFY', 'TOOL-SEND', 'TOOL-MBX', 'TOOL-CRM'], human_resources: '0.3 FTE marketing + 1 account executive for demos', protocol: 'Two sequences A/B, 4 steps, weekly reply classification review.', limits: 'Deliverability and mailbox capacity; FR only so far.', success_criteria: [{ metric: 'cost_per_opportunity', operator: '<=', threshold: '€400' }], replication_conditions: ['Native copy written by a native speaker', 'Data provider coverage ≥ 70% in the target country', 'Local legal review of B2B prospecting rules'], linked_campaigns: ['FR-OUT-MULTI-SL'], linked_experiments: [], version: '1.3' }),
    PB('PB-03', 'Review sites → free trial (self-serve)', 'scale', { objective: 'Paid subscriptions at self-serve CAC below target', icp: 'Small businesses comparing HR software', persona: 'Founder or office manager', offer: 'HR Core suite · Starter plan', channel: 'review_sites', countries: ['FR', 'BE', 'NL', 'DE'], hypothesis: 'Transparent pricing on the trial page lowers cost per paid subscription.', workflow: 'Module 4 · Acquisition (self-serve funnel)', agents: ['nova'], stack: ['TOOL-REVIEWS', 'TOOL-PRODUCT', 'TOOL-CRM'], human_resources: 'Growth marketer + lifecycle emails', protocol: 'Weekly bid and listing refresh; pricing shown on sign-up page (EXP-03 winner).', limits: 'Self-serve funnel only: never mixed with sales-led CAC.', success_criteria: [{ metric: 'cost_per_placement', operator: '<=', threshold: 'business-unit target' }], replication_conditions: ['Local review-site coverage', 'Localised pricing page and product onboarding'], linked_campaigns: ['FR-RV-CORE-SS', 'BE-RV-CORE-SS', 'NL-RV-CORE-SS', 'DE-RV-CORE-SS'], linked_experiments: ['EXP-03'], version: '1.4' }),
    PB('PB-04', 'LinkedIn HR directors · HR Core suite', 'monitor', { objective: 'Reach HR decision makers', icp: 'HR directors, SMEs 50–500 employees', persona: 'HR director', offer: 'HR Core suite', channel: 'linkedin_ads', countries: ['FR', 'BE'], hypothesis: 'Paid social reaches buyers that search does not.', workflow: 'Module 4', agents: ['nova'], stack: ['TOOL-LIADS', 'TOOL-CRM'], human_resources: '0.1 FTE', protocol: 'Lead-form vs landing page test (EXP-02).', limits: 'FR line saturated: marginal CAC well above average.', success_criteria: [{ metric: 'marginal_cac', operator: '<=', threshold: '1.25× target' }], replication_conditions: ['Audience consent documented'], linked_campaigns: ['FR-LI-CORE-SL', 'BE-LI-CORE-SL'], linked_experiments: ['EXP-02'], version: '1.2' }),
    PB('PB-05', 'Meta · SME owners (demo requests)', 'retire', { objective: 'SME customer acquisition', icp: 'SME owners', persona: 'Owner-manager', offer: 'HR Core suite', channel: 'meta_ads', countries: ['FR'], hypothesis: 'Interest targeting reaches SME owners cheaply.', workflow: 'Module 4', agents: [], stack: ['TOOL-META'], human_resources: '0.05 FTE', protocol: 'Video vs static (EXP-05, underpowered).', limits: 'CAC far above target.', success_criteria: [{ metric: 'cac', operator: '<=', threshold: 'business-unit target' }], replication_conditions: [], linked_campaigns: ['FR-META-CORE-SL'], linked_experiments: ['EXP-05'], version: '1.0' }),
    PB('PB-06', 'Payroll compliance webinar → nurture', 'test', { objective: 'Qualified inbound leads from education content', icp: 'HR managers', persona: 'HR manager', offer: 'Payroll module', channel: 'events', countries: ['FR'], hypothesis: 'Webinar attendees nurtured for 30 days convert to SQL at ≥ 10%.', workflow: 'Module 9 · Events + CRM nurture', agents: ['pixel', 'pulse'], stack: ['TOOL-SAAS', 'TOOL-CRM'], human_resources: '0.1 FTE + speaker', protocol: 'Two webinars, 30-day nurture, SQL rate read-out.', limits: 'Attendance data incomplete for EV-06.', success_criteria: [{ metric: 'sql_rate', operator: '>=', threshold: '10%' }], replication_conditions: ['Local payroll expert speaker'], linked_campaigns: [], linked_experiments: [], linked_events: ['EV-03', 'EV-06'], version: '0.3' }),
    PB('PB-07', 'Churned customer win-back', 'hypothesis', { objective: 'Win back churned customers', icp: 'Former customers', persona: 'Previous buyer', offer: 'HR Core suite', channel: 'crm_reactivation', countries: ['FR', 'BE', 'NL'], hypothesis: 'A reason-to-return offer reactivates ≥ 8% of churned accounts within 60 days.', workflow: 'CRM segment + Pulse', agents: ['pulse'], stack: ['TOOL-CRM'], human_resources: 'Customer success managers', protocol: 'Holdout 30% of churned accounts.', limits: 'Churn reasons not recorded.', success_criteria: [{ metric: 'reactivation_rate', operator: '>=', threshold: '8%' }], replication_conditions: ['Churn reason captured'], linked_campaigns: [], linked_experiments: [], version: '0.1' }),
    PB('PB-08', 'Partnership · SME employers federation', 'build', { objective: 'Warm introductions to SME employers', icp: 'Fast-growing SMEs', persona: 'CFO / finance director', offer: 'Payroll module', channel: 'partnerships', countries: ['FR'], hypothesis: 'Federation introductions convert ≥ 3× better than cold outreach.', workflow: 'Partnership tracker', agents: ['orbit'], stack: ['TOOL-CRM'], human_resources: '0.1 FTE', protocol: 'Track introductions with a dedicated CRM source.', limits: 'No customer observed yet.', success_criteria: [{ metric: 'intro_to_opportunity', operator: '>=', threshold: '25%' }], replication_conditions: ['Equivalent federation per country'], linked_campaigns: [], linked_experiments: [], version: '0.2' }),
  ];
  return out;
}

module.exports = { buildV2, distribute, tieredCost, SENDING_TIERS, MAILBOX, STAGES };
