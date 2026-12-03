/*
 * Outbound & revenue acquisition — 14-stage funnel built on the RUBICON lane.
 *
 * Volumes come from `outboundFunnel` (FR live rows end exactly on the V1
 * FR-OUT-FS-CLI campaign; BE/NL/DE pilots are prepared but NOT sent). Costs come
 * from the ledger. Nothing here sends a message: sequences are simulation & drafts.
 */
'use strict';
const { round, sum, isNum, uniq, byId } = require('./util.cjs');
const { allocate } = require('./finops.cjs');
const { twoProportionTest } = require('./stats.cjs');
const scale = require('./scale.cjs');

const STAGES = [
  { n: 1, key: 'tam_accounts', label: 'Market intelligence', unit: 'addressable accounts', agents: ['atlas'], workflow: 'Module 3 · Market intelligence', rubicon: 'market-sourcing (skill)', days: null, stock: true },
  { n: 2, key: 'sourced', label: 'Account sourcing', unit: 'accounts', agents: ['scout'], workflow: 'RUBICON sourcing · data providers', rubicon: 'source-registry', days: 1, costCats: ['data_sourcing'] },
  { n: 3, key: 'deduplicated', label: 'Entity resolution & deduplication', unit: 'unique accounts', agents: ['scout'], workflow: 'RUBICON prepare() · domain/SIREN dedupe', rubicon: 'prepare', days: 0.2 },
  { n: 4, key: 'qualified', label: 'Account qualification', unit: 'ICP-fit accounts', agents: ['hunter'], workflow: 'RUBICON ICP gate', rubicon: 'qualifyAccount', days: 0.5 },
  { n: 5, key: 'contacts_identified', label: 'Contact identification', unit: 'contacts', agents: ['hunter'], workflow: 'RUBICON contact qualification', rubicon: 'qualifyContact', days: 1, costCats: ['contact_enrichment'] },
  { n: 6, key: 'contacts_verified', label: 'Contact enrichment & verification', unit: 'verified contacts', agents: ['hunter'], workflow: 'RUBICON enrichment cost gate + verification', rubicon: 'enrichmentQuote', days: 0.5, costCats: ['email_verification'] },
  { n: 7, key: 'offer_matched', label: 'Offer matching', unit: 'contacts with offer', agents: ['hunter', 'echo'], workflow: 'RUBICON offer matching', rubicon: 'matchOffers', days: 0.1 },
  { n: 8, key: 'outreach_prepared', label: 'Outreach preparation', unit: 'drafts', agents: ['echo'], workflow: 'Echo drafts (fixture: templates)', rubicon: 'nextBestAction', days: 0.5, costCats: ['ai_tokens'] },
  { n: 9, key: 'sequenced', label: 'Email sequences', unit: 'contacts enrolled', agents: ['echo'], workflow: 'Sequence platform (simulation in demo)', rubicon: 'daily roadmap', days: 12, costCats: ['email_sending', 'domains_mailboxes'] },
  { n: 10, key: 'replies', label: 'Reply classification', unit: 'replies', agents: ['pulse'], workflow: 'Reply classifier → CRM', rubicon: 'postCallSync', days: 1 },
  { n: 11, key: 'positive_replies', label: 'Positive replies', unit: 'positive replies', agents: ['pulse'], workflow: 'Reply classifier → sales handoff', rubicon: 'postCallSync', days: 1 },
  { n: 12, key: 'meetings', label: 'Meeting qualification', unit: 'qualified meetings', agents: ['pulse'], workflow: 'Sales calendar + qualification notes', rubicon: 'postCallSync', days: 7 },
  { n: 13, key: 'opportunities', label: 'Opportunity creation', unit: 'opportunities', agents: ['pulse'], workflow: 'CRM deal creation (proposal)', rubicon: 'postCallSync', days: 3 },
  { n: 14, key: 'customers', label: 'Customer acquisition', unit: 'customers', agents: ['vision'], workflow: 'CRM closed-won', rubicon: null, days: 45 },
];
const BENCH = { deduplicated: 0.8, qualified: 0.35, contacts_verified: 0.75, offer_matched: 0.85, replies: 0.04, positive_replies: 0.3, meetings: 0.55, opportunities: 0.4, customers: 0.15 }; // internal planning benchmarks (assumptions)

function filterRows(D, f = {}) {
  return (D.outboundFunnel || []).filter((o) => ['country', 'icp', 'persona', 'offer', 'provider', 'sequence_id', 'status'].every((k) => !f[k] || f[k] === 'ALL' || o[k] === f[k]) && (!f.months || f.months.includes(o.month)));
}

function options(D) {
  const ob = D.outboundFunnel || [];
  const u = (k) => uniq(ob.map((o) => o[k])).sort();
  return { country: u('country'), icp: u('icp'), persona: u('persona'), offer: u('offer'), provider: u('provider'), sequence_id: u('sequence_id'), months: u('month'), dims: D.outboundDims };
}

/** Stage costs: ledger outbound rows in scope; when the filter is narrower than country × month, costs are allocated pro rata to stage volume (stated). */
function stageCosts(D, rows, f) {
  const ledger = allocate((D.costLedger || []).filter((l) => l.channel === 'outbound'));
  const cells = uniq(rows.map((r) => `${r.country}|${r.month}`));
  const out = {}; let allocated = false;
  for (const st of STAGES.filter((s) => s.costCats)) {
    let c = 0;
    for (const cm of cells) {
      const [country, month] = cm.split('|');
      const cost = sum(ledger.filter((l) => l.country === country && l.month === month && st.costCats.includes(l.category)), (l) => l.marketing_eur);
      const all = filterRows(D, { country, months: [month] });
      const den = sum(all, (r) => r[st.key]), num = sum(rows.filter((r) => r.country === country && r.month === month), (r) => r[st.key]);
      if (num !== den) allocated = true;
      c += den > 0 ? cost * (num / den) : (num === den ? cost : 0);
    }
    out[st.key] = round(c, 2);
  }
  return { byStage: out, allocated, note: allocated ? 'Costs are booked per country × month; for narrower filters they are allocated pro rata to each stage\'s volume.' : null };
}

function funnel(D, f = {}) {
  const rows = filterRows(D, f);
  const months = uniq(rows.map((r) => r.month)).sort();
  const nMonths = Math.max(1, months.length);
  const stats = (D.sequenceStats || []).filter((s) => uniq(rows.map((r) => r.sequence_id)).includes(s.sequence_id) && months.includes(s.month));
  const sent = sum(stats, (s) => s.sent), delivered = sum(stats, (s) => s.delivered);
  const costs = stageCosts(D, rows, f);
  const providers = byId((D.outboundDims || {}).providers || []);
  const countries = uniq(rows.map((r) => r.country));
  const cap = scale.capacity(D);
  const mailboxes = sum(allocate((D.costLedger || []).filter((l) => l.category === 'domains_mailboxes' && countries.includes(l.country) && months.includes(l.month))), (l) => l.quantity || 0) / nMonths;
  const live = rows.some((r) => r.status === 'live'), pilots = rows.filter((r) => r.status !== 'live');
  const tam = sum(uniq(rows.map((r) => `${r.country}|${r.icp}`)).map((k) => { const [c, i] = k.split('|'); const icp = (D.outboundDims.icps || []).find((x) => x.id === i); return icp ? icp.tam_accounts[c] || 0 : 0; }), (x) => x);
  const vol = (k) => (k === 'tam_accounts' ? tam : sum(rows, (r) => r[k]));
  let cumulative = 0;
  const stages = STAGES.map((st, i) => {
    const v = vol(st.key), prev = i ? vol(STAGES[i - 1].key) : null;
    const passRate = i === 0 ? null : i === 1 ? (tam > 0 ? round(v / tam / nMonths, 4) : null) : prev > 0 ? round(v / prev, 4) : null;
    const cost = costs.byStage[st.key] ?? 0; cumulative += cost;
    const capacity = (() => {
      switch (st.key) {
        case 'sourced': { const q = sum(uniq(rows.map((r) => r.provider)), (p) => (providers[p] ? providers[p].monthlyQuota : 0)); return q ? { perMonth: q, basis: 'data provider quotas (synthetic)' } : null; }
        case 'sequenced': return live ? { perMonth: Math.round((mailboxes * 40 * 21) / 3), basis: `${round(mailboxes, 1)} mailboxes × 40 emails/day × 21 days ÷ 3 emails per contact` } : null;
        case 'meetings': case 'opportunities': { const c = sum(cap.filter((x) => countries.includes(x.country)), (x) => x.headroomSqlPerMonth); return { perMonth: round(c, 1), basis: 'sales SQL headroom (shared with all channels)' }; }
        default: return null;
      }
    })();
    const perMonth = st.stock ? v : v / nMonths;
    const utilization = capacity && capacity.perMonth > 0 ? round(perMonth / capacity.perMonth, 3) : null;
    const quality = (() => {
      switch (st.key) {
        case 'deduplicated': return prev ? { value: round(v / prev, 3), label: 'unique share after entity resolution' } : null;
        case 'contacts_verified': return prev ? { value: round(v / prev, 3), label: 'valid after verification' } : null;
        case 'sequenced': return sent ? { value: round(delivered / sent, 4), label: 'deliverability (delivered / sent)' } : null;
        case 'replies': { const cls = sum(stats, (s) => s.replies_positive + s.replies_neutral + s.replies_objection + s.replies_not_now + s.replies_unsubscribe + s.replies_out_of_office); const r = sum(stats, (s) => s.replies); return r ? { value: round(cls / r, 3), label: 'replies classified' } : null; }
        default: return null;
      }
    })();
    const blockers = [];
    if (utilization !== null && utilization > 0.9) blockers.push(`Capacity at ${Math.round(utilization * 100)}% (${capacity.basis}).`);
    if (BENCH[st.key] && isNum(passRate) && passRate < 0.7 * BENCH[st.key] && prev >= 30) blockers.push(`Pass rate ${round(passRate * 100, 1)}% vs ${BENCH[st.key] * 100}% planning benchmark.`);
    if (st.key === 'sequenced' && pilots.length) blockers.push(`${pilots.length} pilot list(s) (${uniq(pilots.map((p) => p.country)).join(', ')}) prepared and awaiting approval: nothing is sent.`);
    if (quality && st.key === 'sequenced' && quality.value < 0.97) blockers.push(`Deliverability ${round(quality.value * 100, 1)}% (< 97%).`);
    const next = blockers.length ? (st.key === 'sequenced' && pilots.length ? 'Review drafts and approve or reject each pilot in the Approval Center.' : `Resolve: ${blockers[0]}`) : passRate === null ? 'Refresh addressable market with sourced data in replay mode.' : 'No blocker: keep monitoring weekly.';
    return { ...st, passRateKind: st.key === 'contacts_identified' ? 'contacts_per_account' : i === 1 ? 'monthly_market_coverage' : 'conversion', volume: v, perMonth: round(perMonth, 1), passRate, cost: cost ? round(cost, 2) : 0, costPerUnit: cost && v ? round(cost / v, 2) : null, cumulativeCost: round(cumulative, 2), processingDays: st.days, processingNote: st.days === null ? 'stock, not a flow' : 'planning assumption (not measured)', quality, sources: st.key === 'sourced' ? uniq(rows.map((r) => (providers[r.provider] || {}).name || r.provider)) : st.rubicon ? [`RUBICON · ${st.rubicon}`] : ['CRM'], capacity, utilization, blockers, nextAction: next };
  });
  return { filter: f, months, rows: rows.length, countries, stages, costNote: costs.note, totalCost: round(cumulative, 2), simulationOnly: true, note: 'FR rows reconcile with campaign FR-OUT-FS-CLI. BE/NL/DE are prepared pilots: no message was or will be sent by this demo.' };
}

const TEMPLATES = {
  facility_manager: { subject: 'Night cleaning gaps across {{site_count}} sites', body: 'Hello {{first_name}},\n\nMulti-site teams like {{company}} often see cleaning quality vary between sites, especially on night shifts. We run professional facility care with one quality standard across every site.\n\nWould a 20-minute call to compare your current set-up make sense?\n\n{{sender_name}}' },
  operations_director: { subject: 'One standard for facility services across your sites', body: 'Hello {{first_name}},\n\nHarmonising facility services across {{site_count}} sites usually means several contracts and uneven SLAs. We help operations teams move to one provider and one reporting format.\n\nWorth a short exchange?\n\n{{sender_name}}' },
  site_manager: { subject: 'Cover for peak periods at {{company}}', body: 'Hello {{first_name}},\n\nWhen volumes peak, cleaning and support staff are the first gaps. We provide trained teams within 48 hours.\n\nShall I send two time slots?\n\n{{sender_name}}' },
};

function sequences(D, f = {}) {
  const S = D.sequenceStats || [];
  return (D.sequences || []).filter((s) => !f.country || f.country === 'ALL' || s.country === f.country).map((seq) => {
    const st = S.filter((x) => x.sequence_id === seq.id && (!f.months || f.months.includes(x.month)));
    const tot = (k, rows = st) => sum(rows, (x) => x[k]);
    const steps = seq.steps.map((s) => { const r = st.filter((x) => x.step === s.step); return { ...s, sent: tot('sent', r), delivered: tot('delivered', r), bounced: tot('bounced', r), calls: tot('calls_made', r), replies: tot('replies', r), positive: tot('replies_positive', r), meetings: tot('meetings', r) }; });
    const variants = seq.variants.map((v) => { const r = st.filter((x) => x.variant === v.id); return { ...v, delivered: tot('delivered', r), positive: tot('replies_positive', r), meetings: tot('meetings', r), positiveRate: tot('delivered', r) ? round(tot('replies_positive', r) / tot('delivered', r), 4) : null }; });
    const ab = variants.length === 2 ? twoProportionTest(variants[0].positive, variants[0].delivered, variants[1].positive, variants[1].delivered) : { ok: false, code: 'single_variant', explanation: 'Only one variant: no A/B test.' };
    const sent = tot('sent'), delivered = tot('delivered');
    const t = TEMPLATES[seq.persona] || TEMPLATES.facility_manager;
    return { ...seq, metrics: { sent, delivered, bounced: tot('bounced'), deliverability: sent ? round(delivered / sent, 4) : null, bounceRate: sent ? round(tot('bounced') / sent, 4) : null, replies: tot('replies'), positive: tot('replies_positive'), unsubscribes: tot('replies_unsubscribe'), unsubscribeRate: delivered ? round(tot('replies_unsubscribe') / delivered, 4) : null, meetings: tot('meetings'), opportunities: tot('opportunities'), replyRate: delivered ? round(tot('replies') / delivered, 4) : null, positiveRate: delivered ? round(tot('replies_positive') / delivered, 4) : null },
      steps, variants, abTest: ab.ok ? { ...ab, verdict: ab.pValue < 0.05 ? (ab.absoluteLift > 0 ? 'B wins' : 'A wins') : 'no significant difference yet' } : { verdict: 'not testable', explanation: ab.explanation },
      draft: { subject: t.subject, body: t.body, language: seq.language, placeholders: ['first_name', 'company', 'site_count', 'sender_name'], status: seq.status === 'live' ? 'template in use (simulation)' : 'draft — native-language rewrite required before approval', sendEnabled: false } };
  });
}

function replyClasses(D, f = {}) {
  const st = (D.sequenceStats || []).filter((s) => (!f.months || f.months.includes(s.month)) && (!f.sequence_id || f.sequence_id === 'ALL' || s.sequence_id === f.sequence_id));
  const keys = [['replies_positive', 'Positive'], ['replies_neutral', 'Neutral / info request'], ['replies_objection', 'Objection'], ['replies_not_now', 'Not now'], ['replies_out_of_office', 'Out of office'], ['replies_unsubscribe', 'Unsubscribe']];
  const total = sum(st, (s) => s.replies);
  return keys.map(([k, label]) => ({ class: k.replace('replies_', ''), label, count: sum(st, (s) => s[k]), share: total ? round(sum(st, (s) => s[k]) / total, 4) : null }));
}

function revenueLearning(D) {
  const ids = new Set(['FR-OUT-FS-CLI']);
  const cust = D.customers.filter((c) => ids.has(c.source_campaign_id));
  const rev = D.revenue.filter((r) => cust.some((c) => c.id === r.customer_id));
  const opps = D.opportunities.filter((o) => ids.has(o.campaign_id));
  const won = opps.filter((o) => o.stage === 'won').length, lost = opps.filter((o) => o.stage === 'lost').length;
  return { customers: cust.length, revenue: round(sum(rev, (r) => r.revenue_eur), 0), grossMargin: round(sum(rev, (r) => r.gross_margin_eur), 0), won, lost, open: opps.filter((o) => o.stage === 'open').length, winRate: won + lost ? round(won / (won + lost), 4) : null, learning: 'Win/loss reasons are not captured yet: add a mandatory reason field at close to feed ICP and offer matching (RUBICON learning loop).' };
}

/**
 * Outbound scale simulator: monthly capacity chain with observed conversion rates
 * (FR live history) and observed unit costs; tiered sending and step mailbox costs.
 * Returns the binding constraint — the stage that caps opportunities.
 */
function simulate(D, p = {}) {
  const live = (D.outboundFunnel || []).filter((o) => o.status === 'live');
  const S = (k) => sum(live, (o) => o[k]);
  const r = (a, b) => (S(b) > 0 ? S(a) / S(b) : 0);
  const rates = { dedupe: r('deduplicated', 'sourced'), qualify: r('qualified', 'deduplicated'), contactsPerAccount: r('contacts_identified', 'qualified'), verify: r('contacts_verified', 'contacts_identified'), offer: r('outreach_prepared', 'contacts_verified'), reply: r('replies', 'sequenced'), positive: r('positive_replies', 'replies'), meeting: r('meetings', 'positive_replies'), opportunity: r('opportunities', 'meetings') };
  const led = allocate((D.costLedger || []).filter((l) => l.channel === 'outbound' && l.country === 'FR'));
  const unit = (cat, k) => { const c = sum(led.filter((l) => l.category === cat), (l) => l.total_eur), q = sum(led.filter((l) => l.category === cat), (l) => l.quantity || 0); return q ? c / q : 0; };
  const u = { sourcing: unit('data_sourcing'), enrichment: unit('contact_enrichment'), verification: unit('email_verification'), drafting: unit('ai_tokens') };
  const P = { mailboxes: 3, providerQuota: 4500, agentDraftsPerMonth: 1500, emailsPerContact: 3, extraSalesReps: 0, replyRateMultiplier: 1, ...p };
  const capFR = scale.capacity(D).find((c) => c.country === 'FR');
  const salesHeadroom = Math.max(0, capFR.headroomSqlPerMonth + P.extraSalesReps * ((D.countries.find((c) => c.id === 'FR') || {}).sql_capacity_per_rep_month || 14));
  const limits = [];
  const sourced = P.providerQuota; limits.push({ stage: 'Data provider quota', contacts: Math.floor(sourced * rates.dedupe * rates.qualify * rates.contactsPerAccount * rates.verify * rates.offer) });
  limits.push({ stage: 'Mailbox sending capacity', contacts: Math.floor((P.mailboxes * 40 * 21) / P.emailsPerContact) });
  limits.push({ stage: 'Agent drafting capacity', contacts: P.agentDraftsPerMonth });
  const contacts = Math.min(...limits.map((l) => l.contacts));
  const binding = limits.find((l) => l.contacts === contacts).stage;
  const replies = contacts * rates.reply * P.replyRateMultiplier, positive = replies * rates.positive, meetings = positive * rates.meeting;
  let opportunities = meetings * rates.opportunity, salesBound = false;
  if (opportunities > salesHeadroom) { opportunities = salesHeadroom; salesBound = true; }
  const accountsNeeded = contacts / Math.max(1e-9, rates.dedupe * rates.qualify * rates.contactsPerAccount * rates.verify * rates.offer);
  const contactsIdentified = accountsNeeded * rates.dedupe * rates.qualify * rates.contactsPerAccount;
  const emails = contacts * P.emailsPerContact;
  const tiers = [{ upTo: 5000, unit: 0.004 }, { upTo: 20000, unit: 0.003 }, { upTo: null, unit: 0.002 }];
  const { tieredCost, stepCost } = require('./finops.cjs');
  const costs = { sourcing: accountsNeeded * u.sourcing, enrichment: contactsIdentified * u.enrichment, verification: contactsIdentified * u.verification, drafting: contacts * u.drafting, sending: tieredCost(emails, tiers), mailboxes: stepCost(emails / 21, 40, 12, P.mailboxes).cost };
  const total = sum(Object.values(costs), (x) => x);
  return { params: P, rates: Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, round(v, 4)])), unitCosts: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, round(v, 3)])), limits, binding: salesBound ? 'Sales capacity (FR)' : binding, marketingBinding: binding, salesBound, contacts, replies: round(replies, 1), positive: round(positive, 1), meetings: round(meetings, 1), opportunities: round(opportunities, 1), salesHeadroom: round(salesHeadroom, 1), costs: Object.fromEntries(Object.entries(costs).map(([k, v]) => [k, round(v, 0)])), totalCost: round(total, 0), costPerOpportunity: opportunities > 0 ? round(total / opportunities, 0) : null, costPerMeeting: meetings > 0 ? round(total / meetings, 0) : null, basis: 'Conversion rates and unit costs observed on FR live history; quotas and capacities are parameters. Simulation only: nothing is sent.' };
}

function run(D) { return { options: options(D), funnel: funnel(D), byCountry: options(D).country.map((c) => ({ country: c, funnel: funnel(D, { country: c }) })), sequences: sequences(D), replyClasses: replyClasses(D), revenueLearning: revenueLearning(D) }; }

module.exports = { run, funnel, sequences, replyClasses, revenueLearning, options, simulate, STAGES, TEMPLATES };
