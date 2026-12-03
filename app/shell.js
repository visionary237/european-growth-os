/* European Growth OS V2 — application shell: RUN / BUILD / SCALE / GOVERN, recruiter home,
 * 90-second tour, AI Workforce, Outbound, FinOps, Playbooks, Multichannel scale, Executive layer.
 * Every number comes from the engine (report computed by runtime/cli.cjs, or GOS.* re-run in the
 * browser for filters and simulations). All data is SIMULATED. */
(function () {
  'use strict';
  const U = window.GOSUI;
  const { R, D0, GOS, M, AG, state, h, s, isNum, eur, eurK, num, pct, fmtKpi, card, badge, decisionBadge, stat, table, legend, tableToggle, lineChart, hBars, agentPanel, head, seg, showTip, hideTip } = U;
  const V2 = R.v2;
  const main = document.getElementById('main');
  const IDS = Object.fromEntries(V2.workforce.identities.map((i) => [i.id, i]));

  // ── local state ──
  Object.assign(state, { ob: { country: 'ALL', icp: 'ALL', persona: 'ALL', offer: 'ALL', provider: 'ALL', sequence_id: 'ALL', period: 'all' }, obStage: 'sequenced', seq: 'SEQ-FR-FM', agent: 'hunter', mission: null, pb: 'PB-02', pbTarget: null, pbDup: null, fin: { country: 'ALL', category: '' }, hurdle: 1.5, chBudget: null, sim: { mailboxes: 3, providerQuota: 4500, agentDraftsPerMonth: 1500, extraSalesReps: 0, replyRateMultiplier: 1 }, countryFocus: 'FR', navOpen: {} });
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
  const approvals = store.get('gos-approvals', {});

  const toast = (msg) => { const t = document.getElementById('toast'); t.textContent = window.GOS_I18N.tr(msg); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); };
  const go = (view, patch) => { if (patch) Object.assign(state, patch); if (location.hash === `#${view}`) render(); else location.hash = view; };
  const link = (view, label, patch) => h('button', { type: 'button', class: 'chip-link', onclick: () => go(view, patch) }, label);
  const months = R.modules.audit.months;
  const periodMonths = (p) => (p === 'all' ? null : p === 'last3' ? months.slice(-3) : p === 'last6' ? months.slice(-6) : [p]);
  const kpiTile = (k) => h('button', { type: 'button', class: 'kpi-tile', onclick: () => go(k.drill.view, k.drill.filter ? { countryFocus: k.drill.filter.country } : null), 'aria-label': `${k.label}: open details` }, h('div', { class: 'label' }, k.label), h('div', { class: 'value' }, k.unit === 'EUR' ? eurK(k.value) : k.unit === 'ratio' ? pct(k.value) : num(k.value)), h('div', { class: 'go' }, 'Drill down →'));
  const synthetic = (text) => h('span', { class: 'pill', title: 'Synthetic data' }, text || 'synthetic');

  // ── avatars: original geometric characters, one shape grammar ──
  function avatar(id, size = 44) {
    const i = IDS[id]; const c = `var(--agent-${i.color})`; const a = i.avatar;
    const g = s('svg', { viewBox: '0 0 48 48', width: size, height: size, class: 'avatar', role: 'img', 'aria-label': `${i.name} avatar` });
    g.append(s('rect', { x: 9, y: 34, width: 30, height: 12, rx: 6, fill: c, opacity: 0.35 }));
    if (a.head === 'round') g.append(s('circle', { cx: 24, cy: 22, r: 14, fill: c }));
    else if (a.head === 'square') g.append(s('rect', { x: 10, y: 8, width: 28, height: 28, rx: 8, fill: c }));
    else g.append(s('polygon', { points: '24,7 37,14.5 37,29.5 24,37 11,29.5 11,14.5', fill: c }));
    g.append(s('rect', { x: 15, y: 16, width: 18, height: 11, rx: 5.5, fill: '#fff', opacity: 0.92 }));
    if (a.eyes === 'dot') { g.append(s('circle', { cx: 20, cy: 21.5, r: 2.2, fill: '#141414' }), s('circle', { cx: 28, cy: 21.5, r: 2.2, fill: '#141414' })); }
    else if (a.eyes === 'visor') g.append(s('rect', { x: 17.5, y: 19.5, width: 13, height: 4, rx: 2, fill: '#141414' }));
    else g.append(s('path', { d: 'M17.5 23a2.6 2.6 0 0 1 5 0M25.5 23a2.6 2.6 0 0 1 5 0', stroke: '#141414', 'stroke-width': 1.8, fill: 'none', 'stroke-linecap': 'round' }));
    const acc = { globe: () => [s('circle', { cx: 39, cy: 9, r: 5, fill: 'none', stroke: c, 'stroke-width': 1.6 }), s('path', { d: 'M34 9h10M39 4c-2 3-2 7 0 10', stroke: c, 'stroke-width': 1.2, fill: 'none' })],
      antenna: () => [s('line', { x1: 24, y1: 8, x2: 24, y2: 2.5, stroke: c, 'stroke-width': 1.8 }), s('circle', { cx: 24, cy: 2.5, r: 2, fill: c })],
      scope: () => [s('circle', { cx: 40, cy: 10, r: 4.5, fill: 'none', stroke: c, 'stroke-width': 1.6 }), s('path', { d: 'M40 4v12M34 10h12', stroke: c, 'stroke-width': 1 })],
      wave: () => [s('path', { d: 'M38 8a6 6 0 0 1 0 9M41 5a10 10 0 0 1 0 15', stroke: c, 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' })],
      heart: () => [s('path', { d: 'M40 15l-4-4a2.4 2.4 0 0 1 4-2.6 2.4 2.4 0 0 1 4 2.6z', fill: c })],
      pen: () => [s('path', { d: 'M36 14l7-7 2 2-7 7-3 1z', fill: c })],
      flask: () => [s('path', { d: 'M38 3h4M39 3v5l-4 7h10l-4-7V3', stroke: c, 'stroke-width': 1.5, fill: 'none', 'stroke-linejoin': 'round' })],
      orbit: () => [s('ellipse', { cx: 24, cy: 22, rx: 21, ry: 6, fill: 'none', stroke: c, 'stroke-width': 1.3, transform: 'rotate(-18 24 22)', opacity: 0.8 })],
      coin: () => [s('circle', { cx: 40, cy: 9, r: 5, fill: c }), s('path', { d: 'M40 6v6M38.5 7.5h2.5a1 1 0 0 1 0 2h-2a1 1 0 0 0 0 2H42', stroke: '#fff', 'stroke-width': 1, fill: 'none' })],
      crown: () => [s('path', { d: 'M15 8l3 4 6-6 6 6 3-4v6H15z', fill: c })] };
    (acc[a.accessory] || (() => []))().forEach((el) => g.append(el));
    return g;
  }

  // ═════════════ GOVERN ═════════════
  function commandCenter() {
    const E = V2.executive;
    const st = (r) => badge(`s-${r.status}`, r.status.replace(/_/g, ' '));
    return [head('Executive Command Center', 'For general management: objectives, results, full costs, risks and the decisions to approve. Every tile drills down to the operational data.', h('div', { class: 'flex' }, link('govern-report', 'Executive report'), link('build-approvals', `Approvals (${V2.approvals.filter((a) => (approvals[a.id] || 'pending') === 'pending').length} pending)`))),
      h('div', { class: 'grid g6' }, E.kpis.slice(0, 12).map(kpiTile)),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Objectives vs results', synthetic('demo targets'), table([{ label: 'Country', key: 'country' }, ...['new_clients', 'pipeline_eur', 'paid_subscriptions', 'media_cac_eur'].map((m) => ({ label: m.replace(/_eur/, '').replace(/_/g, ' '), render: (o) => { const r = o.rows.find((x) => x.metric === m); return h('div', {}, st(r), h('div', { class: 'muted small' }, `${m.includes('eur') ? eurK(r.actual) : num(r.actual)} / ${m.includes('eur') ? eurK(r.target) : num(r.target)}`)); } }))], E.objectives), h('div', { class: 'note' }, 'Targets are illustrative demo targets, not commitments.')),
        card('Performance by country', null, table([{ label: 'Country', render: (r) => h('button', { type: 'button', class: 'chip-link', onclick: () => go('scale-countries', { countryFocus: r.country }) }, r.name) }, { label: 'Direct mkt cost', num: true, render: (r) => eurK(r.directMarketingCost) }, { label: 'Pipeline', num: true, render: (r) => eurK(r.pipeline) }, { label: 'Gross margin', num: true, render: (r) => eurK(r.grossMargin) }, { label: 'New clients', num: true, render: (r) => num(r.newClients) }, { label: 'Media CAC', num: true, render: (r) => eur(r.mediaCac) }, { label: 'Sales cap.', render: (r) => (isNum(r.capacityUtilization) ? pct(r.capacityUtilization, 0) : r.salesCapacity) }], E.countries), h('div', { class: 'note' }, 'Shared costs (fees, tools, HR) are not allocated to countries here; see FinOps.'))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        card('Top risks', link('govern-risks', 'All risks'), h('ul', { class: 'list' }, E.risks.slice(0, 5).map((r) => h('li', {}, badge(`sev-${r.severity}`, r.severity), ' ', h('b', {}, r.title), h('div', { class: 'muted small' }, r.detail), link(r.drill.view, 'Open'))))),
        card('Opportunities', null, h('ul', { class: 'list' }, E.opportunities.slice(0, 6).map((o) => h('li', {}, h('b', {}, o.title), h('div', { class: 'muted small' }, o.detail), link(o.drill.view, 'Open'))))),
        card('Forecast & allocation', synthetic('model projection'), table([{ label: 'Horizon', key: 'horizon' }, { label: 'New clients / mo', num: true, render: (r) => num(r.newClients, 1) }, { label: 'GM run-rate', num: true, render: (r) => eurK(r.gmRunRate) }], E.forecast),
          h('dl', { class: 'kv', style: 'margin-top:10px' }, h('dt', {}, 'Sales-led budget / month'), h('dd', {}, eur(E.allocation.client.budget)), h('dt', {}, 'Proposed'), h('dd', {}, eur(E.allocation.client.proposed)), h('dt', {}, 'Unallocated (no efficient use)'), h('dd', {}, eur(E.allocation.client.unallocated)), h('dt', {}, 'Multichannel unallocated'), h('dd', {}, eur(E.allocation.channels.unallocated))), h('div', { class: 'note' }, E.forecast[0].basis))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Decisions recommended', link('scale-marginal', 'Campaign decisions'), h('div', {}, Object.entries(E.decisions).map(([d, n]) => h('div', { class: 'funnel-row', style: 'grid-template-columns:90px 1fr 30px' }, decisionBadge(d), h('div', { class: 'funnel-bar', style: `height:8px;width:${(100 * n) / Math.max(...Object.values(E.decisions))}%;background:var(--axis)` }), h('b', {}, n)))), h('div', { class: 'note' }, 'Proposals only. Nothing is applied without approval.')),
        card('Action plan · next 30 days', link('govern-roadmap', '30/60/90'), h('ul', { class: 'list' }, E.actionPlan.slice(0, 7).map((a) => h('li', {}, h('b', {}, a.title), h('div', { class: 'muted small' }, a.why)))))),
    ];
  }

  function mdToNodes(md) {
    const out = []; let list = null;
    const inline = (txt) => { const parts = txt.split(/(\*\*[^*]+\*\*)/g); return parts.map((p) => (p.startsWith('**') ? h('b', {}, p.slice(2, -2)) : p.replace(/_/g, ''))); };
    for (const line of md.split('\n')) {
      if (line.startsWith('- ')) { if (!list) { list = h('ul', { class: 'list' }); out.push(list); } list.append(h('li', {}, inline(line.slice(2)))); continue; }
      list = null;
      if (line.startsWith('# ')) out.push(h('h1', { style: 'margin-bottom:8px' }, line.slice(2)));
      else if (line.startsWith('## ')) out.push(h('h2', { style: 'margin-top:16px' }, line.slice(3)));
      else if (line.startsWith('> ')) out.push(h('div', { class: 'callout warn' }, line.slice(2)));
      else if (line.trim()) out.push(h('p', { class: 'muted' }, inline(line)));
    }
    return out;
  }
  function reportView() {
    const copy = () => { const frReport = V2.executiveReport.split('\n').map((l) => { const m = l.match(/^(\s*(?:#+|-|>)\s*)(.*)$/); return m ? m[1] + window.GOS_I18N.tr(m[2].replace(/\*\*/g, '')) : window.GOS_I18N.tr(l); }).join('\n');
    const p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(frReport) : Promise.reject(); p.then(() => toast('Executive report copied as Markdown'), () => toast('Clipboard unavailable here: select the text instead')); };
    return [head('Executive Report', 'Generated from the engine outputs (same numbers as every view). Reproducible with npm run demo.', h('button', { class: 'btn primary', type: 'button', onclick: copy }, 'Copy as Markdown')), card(null, null, mdToNodes(V2.executiveReport))];
  }

  function risksView() {
    const crit = V2.stack.tools.filter((t) => t.critical);
    return [head('Risks & Dependencies', 'Risk register built from the handover, capacity, saturation, stack and reconciliation checks.'),
      card('Risk register', null, table([{ label: 'ID', key: 'id' }, { label: 'Severity', render: (r) => badge(`sev-${r.severity}`, r.severity) }, { label: 'Risk', render: (r) => h('div', {}, h('b', {}, r.title), h('div', { class: 'muted small' }, r.detail)) }, { label: 'Source', render: (r) => h('span', { class: 'mono' }, r.source) }, { label: '', render: (r) => link(r.drill.view, 'Open') }], V2.executive.risks)),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Critical dependencies (stack)', link('build-stack', 'Stack registry'), table([{ label: 'Tool', key: 'name' }, { label: 'Owner', key: 'owner' }, { label: 'Dependents', render: (t) => t.dependents.join(', ') || '—' }, { label: 'Playbooks', render: (t) => t.playbooks.join(', ') || '—' }], crit)),
        card('Cost reconciliation', link('run-finops', 'FinOps'), h('ul', { class: 'list' }, V2.finops.reconciliation.map((c) => h('li', {}, badge(c.ok ? 'r-low' : 'r-critical', c.ok ? 'pass' : 'fail'), ' ', c.label))))),
    ];
  }

  function coverageView() {
    return [head('Role coverage matrix', V2.coverage.source),
      card(null, null, table([{ label: 'Responsibility', render: (r) => h('b', {}, r.responsibility) }, { label: 'Where to see it', render: (r) => h('div', {}, r.views.map((v) => link(v, VIEW_LABEL[v] || v))) }, { label: 'Engine evidence', render: (r) => h('span', { class: 'mono' }, r.evidence) }, { label: 'Status', render: (r) => r.status }], V2.coverage.rows))];
  }

  // ═════════════ RUN ═════════════
  function obFilters(onChange) {
    const O = V2.outbound.options;
    const dim = (k, label, values, name = (v) => v) => h('select', { 'aria-label': label, onchange: (e) => { state.ob[k] = e.target.value; onChange(); } }, h('option', { value: 'ALL' }, `All ${label}`), values.map((v) => h('option', { value: v, selected: state.ob[k] === v }, name(v))));
    const dn = (list) => (v) => (list.find((x) => x.id === v) || {}).name || v;
    return h('div', { class: 'filters' }, dim('country', 'countries', O.country), dim('icp', 'ICPs', O.icp, dn(O.dims.icps)), dim('persona', 'personas', O.persona, dn(O.dims.personas)), dim('offer', 'offers', O.offer, dn(O.dims.offers)), dim('provider', 'providers', O.provider, dn(O.dims.providers)), dim('sequence_id', 'campaigns', O.sequence_id),
      h('select', { 'aria-label': 'Period', onchange: (e) => { state.ob.period = e.target.value; onChange(); } }, [['all', 'All months'], ['last3', 'Last 3 months'], ['last6', 'Last 6 months'], ...O.months.map((m) => [m, m])].map(([v, l]) => h('option', { value: v, selected: state.ob.period === v }, l))),
      h('button', { type: 'button', class: 'btn', onclick: () => { state.ob = { country: 'ALL', icp: 'ALL', persona: 'ALL', offer: 'ALL', provider: 'ALL', sequence_id: 'ALL', period: 'all' }; onChange(); } }, 'Reset'));
  }
  function outboundView() {
    const f = { ...state.ob, months: periodMonths(state.ob.period) }; delete f.period;
    const t0 = performance.now(); const F = GOS.outbound.funnel(D0, f); const ms = Math.round(performance.now() - t0);
    const ue = GOS.finops.unitEconomics(D0, { country: state.ob.country, months: f.months || undefined });
    const max = Math.max(...F.stages.filter((x) => !x.stock).map((x) => x.volume), 1);
    const sel = F.stages.find((x) => x.key === state.obStage) || F.stages[8];
    const rate = (x) => (x.passRate === null ? '—' : x.passRateKind === 'contacts_per_account' ? `${num(x.passRate, 2)}/acct` : x.passRateKind === 'monthly_market_coverage' ? `${pct(x.passRate, 1)}/mo` : pct(x.passRate, 1));
    const lane = R.modules.acquisition.outboundLane; const RL = V2.outbound.revenueLearning;
    return [head('Outbound Operations', `14-stage revenue funnel on the RUBICON lane. Filters re-run the engine in your browser (${ms} ms). Simulation & drafts only: nothing is ever sent from this demo.`, link('run-sequences', 'Sequences & drafts')),
      card(null, null, obFilters(render), F.costNote ? h('div', { class: 'note' }, F.costNote) : null),
      h('div', { class: 'grid g6', style: 'margin-top:12px' }, ['cost_per_sourced_account', 'cost_per_verified_contact', 'cost_per_positive_reply', 'cost_per_meeting', 'cost_per_opportunity'].map((k) => stat(ue[k].label, ue[k])), h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, 'Outbound cost (scope)'), h('div', { class: 'value' }, eur(F.totalCost)), h('div', { class: 'foot' }, `${F.months.length} month(s) · ${F.countries.join(', ') || '—'}`))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        h('div', { class: 'span2' }, card('Funnel · click a stage for details', h('span', { class: 'muted small' }, 'volume · pass rate · cost · capacity'),
          h('div', { class: 'stage-row', style: 'cursor:default;font-size:11px;color:var(--text-secondary)' }, h('span', {}, '#'), h('span', {}, 'Stage'), h('span', { class: 'hide-sm' }, ''), h('span', { class: 'num' }, 'Volume'), h('span', { class: 'num' }, 'Pass'), h('span', { class: 'num hide-md hide-sm' }, 'Cost'), h('span', { class: 'num hide-md hide-sm' }, 'Capacity')),
          F.stages.map((x) => h('div', { class: 'stage-row', role: 'button', tabindex: '0', 'aria-selected': String(x.key === sel.key), onclick: () => { state.obStage = x.key; render(); }, onkeydown: (e) => { if (e.key === 'Enter') { state.obStage = x.key; render(); } } },
            h('span', { class: 'n' }, x.n), h('span', {}, x.label, x.blockers.length ? h('div', { class: 'warn' }, `⚠ ${x.blockers.length} blocker(s)`) : null), h('span', { class: 'hide-sm' }, x.stock ? h('span', { class: 'muted small' }, 'stock (addressable market)') : h('div', { class: 'stage-bar', style: `width:${Math.max(1, (100 * x.volume) / max)}%` })), h('span', { class: 'num' }, num(x.volume)), h('span', { class: 'num' }, rate(x)), h('span', { class: 'num hide-md hide-sm' }, x.cost ? eur(x.cost) : '—'), h('span', { class: 'num hide-md hide-sm' }, isNum(x.utilization) ? pct(x.utilization, 0) : '—'))))),
        card(`Stage ${sel.n} · ${sel.label}`, null, h('dl', { class: 'kv' },
          h('dt', {}, 'Volume'), h('dd', {}, `${num(sel.volume)} ${sel.unit}`), h('dt', {}, 'Per month'), h('dd', {}, num(sel.perMonth, 1)), h('dt', {}, 'Pass rate'), h('dd', {}, rate(sel)),
          h('dt', {}, 'Cost'), h('dd', {}, sel.cost ? `${eur(sel.cost)} (${eur(sel.costPerUnit, 2)} / unit)` : 'no direct cost at this stage'), h('dt', {}, 'Cumulative cost'), h('dd', {}, eur(sel.cumulativeCost)),
          h('dt', {}, 'Processing time'), h('dd', {}, sel.processingDays === null ? '—' : `${sel.processingDays} day(s) · ${sel.processingNote}`), h('dt', {}, 'Data quality'), h('dd', {}, sel.quality ? `${pct(sel.quality.value, 1)} ${sel.quality.label}` : 'not measured at this stage'),
          h('dt', {}, 'Sources'), h('dd', {}, sel.sources.join(', ')), h('dt', {}, 'Agents'), h('dd', {}, h('span', { class: 'flex' }, sel.agents.map((a) => h('button', { type: 'button', class: 'chip-link', onclick: () => go('build-workforce', { agent: a }) }, IDS[a].name)))),
          h('dt', {}, 'Workflow'), h('dd', {}, sel.workflow), h('dt', {}, 'Max capacity'), h('dd', {}, sel.capacity ? `${num(sel.capacity.perMonth)} / month · ${sel.capacity.basis}` : 'not capacity-bound'), h('dt', {}, 'Blockers'), h('dd', {}, sel.blockers.length ? sel.blockers.join(' ') : 'none'), h('dt', {}, 'Next action'), h('dd', {}, h('b', {}, sel.nextAction))))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('RUBICON engine run · reference workspace', h('span', { class: 'pill' }, `${lane.source.repo}@${lane.source.commit}`), h('dl', { class: 'kv' }, h('dt', {}, 'Accounts imported'), h('dd', {}, lane.qualification.imported), h('dt', {}, 'Validation queue'), h('dd', {}, lane.qualification.validationQueue), h('dt', {}, 'Actions planned today'), h('dd', {}, lane.actions.planned), h('dt', {}, 'Enrichment spent'), h('dd', {}, eur(lane.enrichment.actualSpendCents / 100))), h('div', { class: 'note' }, lane.note)),
        card('Revenue learning (FR live)', null, h('dl', { class: 'kv' }, h('dt', {}, 'Customers'), h('dd', {}, RL.customers), h('dt', {}, 'Observed revenue'), h('dd', {}, eur(RL.revenue)), h('dt', {}, 'Gross margin'), h('dd', {}, eur(RL.grossMargin)), h('dt', {}, 'Won / lost / open'), h('dd', {}, `${RL.won} / ${RL.lost} / ${RL.open}`), h('dt', {}, 'Win rate'), h('dd', {}, pct(RL.winRate))), h('div', { class: 'callout', style: 'margin-top:8px' }, RL.learning))),
    ];
  }

  function sequencesView() {
    const list = GOS.outbound.sequences(D0, {});
    const sq = list.find((x) => x.id === state.seq) || list[0];
    const rc = GOS.outbound.replyClasses(D0, { sequence_id: sq.id });
    const m = sq.metrics;
    return [head('Email Sequences', 'Templates, steps, delays, segmentation, A/B tests and reply outcomes. Simulation mode and drafts only: there is no send action in this product demo.'),
      h('div', { class: 'grid g3' },
        card('Sequences', null, h('ul', { class: 'list' }, list.map((x) => h('li', {}, h('button', { type: 'button', class: 'pb-card', 'aria-pressed': String(x.id === sq.id), onclick: () => { state.seq = x.id; render(); } }, h('b', {}, x.name), h('div', { class: 'muted small' }, `${x.country} · ${x.language} · ${x.status.replace(/_/g, ' ')}`)))))),
        h('div', { class: 'span2' }, card(sq.name, badge(sq.status === 'live' ? 'r-low' : 'r-medium', sq.status === 'live' ? 'live · simulation' : 'draft · awaiting approval'),
          h('div', { class: 'grid g6' }, [['Sent', num(m.sent)], ['Deliverability', pct(m.deliverability)], ['Bounces', `${num(m.bounced)} · ${pct(m.bounceRate)}`], ['Replies', `${num(m.replies)} · ${pct(m.replyRate, 2)}`], ['Positive', `${num(m.positive)} · ${pct(m.positiveRate, 2)}`], ['Unsubscribes', `${num(m.unsubscribes)} · ${pct(m.unsubscribeRate, 2)}`]].map(([l, v]) => h('div', { class: 'stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value', style: 'font-size:16px' }, v)))),
          h('dl', { class: 'kv', style: 'margin-top:10px' }, h('dt', {}, 'Segmentation'), h('dd', {}, `${sq.icp} · ${sq.persona.replace(/_/g, ' ')} · offer ${sq.offer}`), h('dt', {}, 'Personalisation'), h('dd', {}, sq.personalization), h('dt', {}, 'Meetings / opportunities'), h('dd', {}, `${m.meetings} / ${m.opportunities}`), h('dt', {}, 'Owner'), h('dd', {}, sq.owner))))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        card('Steps & delays', null, table([{ label: 'Step', key: 'step' }, { label: 'Day', key: 'day', num: true }, { label: 'Channel', render: (r) => r.channel.replace('_', ' ') }, { label: 'Sent', num: true, render: (r) => num(r.sent) }, { label: 'Replies', num: true, render: (r) => num(r.replies) }, { label: 'Positive', num: true, render: (r) => num(r.positive) }], sq.steps)),
        card('A/B test (positive reply rate)', null, table([{ label: 'Variant', key: 'id' }, { label: 'Subject', key: 'subject' }, { label: 'Delivered', num: true, render: (r) => num(r.delivered) }, { label: 'Positive', num: true, render: (r) => pct(r.positiveRate, 2) }], sq.variants), h('div', { class: 'callout', style: 'margin-top:8px' }, sq.abTest.verdict, sq.abTest.pValue !== undefined ? ` (p = ${sq.abTest.pValue})` : sq.abTest.explanation ? ` — ${sq.abTest.explanation}` : '')),
        card('Reply classification', null, hBars({ rows: rc.map((r) => ({ label: r.label, value: r.count, metric: 'Replies', extra: [['Share', pct(r.share)]] })), labelW: 140, W: 480 }))),
      h('div', { style: 'margin-top:12px' }, card('Draft preview', h('span', { class: 'pill' }, 'Send disabled · simulation'), h('div', { class: 'muted small', style: 'margin-bottom:6px' }, `Subject: ${sq.draft.subject} · language ${sq.draft.language} · ${sq.draft.status}`), h('pre', { class: 'draft' }, sq.draft.body), h('div', { class: 'note' }, `Placeholders: ${sq.draft.placeholders.join(', ')}. Generic template text; personalisation would be drafted by Echo and approved by a human.`))),
    ];
  }

  function finopsView() {
    const f = { country: state.fin.country, category: state.fin.category || undefined };
    const reg = GOS.finops.registry(D0, f); const ue = V2.finops.unitEconomics; const bv = V2.finops.budgetVariance;
    const cats = [...new Set(D0.costLedger.map((l) => l.category))].sort(); const ctry = ['ALL', ...new Set(D0.costLedger.map((l) => l.country).filter(Boolean))];
    return [head('Marketing FinOps', 'One cost ledger (21 categories). Shared costs are stored once and allocated; KPI-engine costs are derived from it, so every view reconciles.', h('div', { class: 'filters' }, h('select', { 'aria-label': 'Country', onchange: (e) => { state.fin.country = e.target.value; render(); } }, ctry.map((c) => h('option', { value: c, selected: state.fin.country === c }, c === 'ALL' ? 'All countries (incl. shared)' : c))), h('select', { 'aria-label': 'Category', onchange: (e) => { state.fin.category = e.target.value; render(); } }, h('option', { value: '' }, 'All categories'), cats.map((c) => h('option', { value: c, selected: state.fin.category === c }, c.replace(/_/g, ' ')))))),
      h('div', { class: 'grid g6' }, ['media_cac', 'marketing_cac_fully_loaded', 'full_cac_incl_sales', 'marginal_cac', 'marketing_contribution', 'marketing_roi'].map((k) => stat(ue[k].label, ue[k]))),
      h('div', { class: 'grid g6', style: 'margin-top:12px' }, ['cost_per_sourced_account', 'cost_per_qualified_account', 'cost_per_verified_contact', 'cost_per_opportunity', 'cost_per_agent_mission', 'cost_per_validated_output'].map((k) => stat(ue[k].label, ue[k]))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        h('div', { class: 'span2' }, card(`Costs by category · ${eur(reg.total)} in scope`, h('span', { class: 'muted small' }, `marketing ${eurK(reg.marketing)} · sales ${eurK(reg.sales)}`), hBars({ rows: reg.byCategory.map((c) => ({ label: c.key.replace(/_/g, ' '), value: c.total, metric: 'Total', extra: [['Marketing share', eur(c.marketing)], ['Sales share', eur(c.sales)], ['Rows', String(c.rows)]] })), fmt: eurK, labelW: 160 }))),
        card('Reconciliation', null, h('ul', { class: 'list' }, V2.finops.reconciliation.map((c) => h('li', {}, badge(c.ok ? 'r-low' : 'r-critical', c.ok ? 'pass' : 'fail'), ' ', c.label))),
          h('h3', { style: 'margin-top:12px' }, 'Shared costs (stored once)'), table([{ label: 'Category', render: (r) => r.category.replace(/_/g, ' ') }, { label: 'Split', render: (r) => Object.entries(r.allocation).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(' / ') }], [...new Map(reg.shared.map((x) => [x.category, x])).values()]))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Monthly cost by cost center', null, lineChart({ labels: V2.finops.monthly.map((m) => m.month), series: [{ name: 'Marketing', color: 'var(--series-1)', values: V2.finops.monthly.map((m) => m.marketing) }, { name: 'Sales (allocated)', color: 'var(--series-2)', values: V2.finops.monthly.map((m) => m.sales) }], yFmt: eurK, height: 180 })),
        card('Budget variance by category', h('span', { class: 'muted small' }, `total ${eur(bv.total.variance)}`), table([{ label: 'Category', render: (r) => r.category.replace(/_/g, ' ') }, { label: 'Actual', num: true, render: (r) => eurK(r.actual) }, { label: 'Planned', num: true, render: (r) => (r.planned === null ? '—' : eurK(r.planned)) }, { label: 'Variance', num: true, render: (r) => (r.variance === null ? h('span', { title: r.reason }, 'n/a') : h('span', { class: r.variance > 0 ? 'delta-down' : 'delta-up' }, `${r.variance > 0 ? '+' : ''}${eurK(r.variance)}`)) }], bv.rows, { maxHeight: 300 }))),
      h('div', { style: 'margin-top:12px' }, card('Cost ledger', h('span', { class: 'muted small' }, `${reg.rows.length} rows · status: ${reg.statuses.join(', ')}`), table([{ label: 'ID', render: (r) => h('span', { class: 'mono' }, r.id) }, { label: 'Month', key: 'month' }, { label: 'Vendor', key: 'vendor' }, { label: 'Category', render: (r) => r.category.replace(/_/g, ' ') }, { label: 'Qty', num: true, render: (r) => (isNum(r.quantity) ? `${num(r.quantity, 1)} ${r.unit || ''}` : '—') }, { label: 'Unit cost', num: true, render: (r) => (isNum(r.unit_cost) ? eur(r.unit_cost, r.unit_cost < 1 ? 3 : 2) : '—') }, { label: 'Total', num: true, render: (r) => eur(r.total_eur, 2) }, { label: 'Center', key: 'cost_center' }, { label: 'Nature', key: 'fixed_or_variable' }, { label: 'Country', render: (r) => r.country || '—' }, { label: 'Agent', render: (r) => (r.agent && IDS[r.agent] ? IDS[r.agent].name : '—') }, { label: 'Status', key: 'status' }], reg.rows.slice().reverse(), { maxHeight: 420 }), h('div', { class: 'note' }, V2.finops.statusNote))),
    ];
  }

  function inboundView() {
    const C = V2.content;
    return [head('Inbound, Content & SEO', 'Content tracked as marketing assets whose performance evolves over time. Leads reconcile with the SEO campaign in the KPI engine; keyword indices are synthetic.'),
      h('div', { class: 'grid g4' }, [['Organic sessions (12 mo)', num(C.monthly.reduce((a, m) => a + m.sessions, 0))], ['Inbound leads', num(C.reconciliation.contentLeads)], ['Qualified inbound leads', num(C.monthly.reduce((a, m) => a + m.qualified, 0))], ['Content cost', eur(C.monthly.reduce((a, m) => a + m.cost, 0))]].map(([l, v]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value' }, v)))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Organic traffic & leads', null, lineChart({ labels: C.monthly.map((m) => m.month), series: [{ name: 'Sessions', color: 'var(--series-1)', values: C.monthly.map((m) => m.sessions) }], height: 170 }), lineChart({ labels: C.monthly.map((m) => m.month), series: [{ name: 'Qualified leads', color: 'var(--series-3)', values: C.monthly.map((m) => m.qualified) }], height: 140 })),
        card('Keyword opportunities', synthetic('synthetic indices'), table([{ label: 'Keyword', key: 'keyword' }, { label: 'Country', key: 'country' }, { label: 'Intent', key: 'intent' }, { label: 'Volume idx', key: 'monthly_volume_index', num: true }, { label: 'Difficulty', key: 'difficulty_index', num: true }, { label: 'Position', num: true, render: (r) => r.current_position ?? '—' }, { label: 'Asset', render: (r) => r.target_asset_id || h('span', { class: 'muted' }, 'gap') }], C.keywords))),
      h('div', { style: 'margin-top:12px' }, card('Content assets (backlog → production → published)', null, table([{ label: 'ID', key: 'id' }, { label: 'Asset', render: (r) => h('div', {}, h('b', {}, r.title), h('div', { class: 'muted small' }, `${r.type.replace(/_/g, ' ')} · ${r.intent} · “${r.keyword}”`)) }, { label: 'Country', render: (r) => `${r.country}/${r.language}` }, { label: 'Status', key: 'status' }, { label: 'Sessions', num: true, render: (r) => num(r.sessions) }, { label: 'Leads', num: true, render: (r) => num(r.leads) }, { label: 'Qualified', num: true, render: (r) => num(r.qualifiedLeads) }, { label: 'Cost', num: true, render: (r) => eur(r.cost) }, { label: '€ / qualified lead', num: true, render: (r) => (isNum(r.costPerQualifiedLead) ? eur(r.costPerQualifiedLead) : h('span', { title: r.costPerQualifiedLeadReason }, 'n/a')) }], C.assets), C.pipelineAttribution ? h('div', { class: 'note' }, `Pipeline attribution of the content hub (observed revenue): last touch ${eurK(C.pipelineAttribution.last_touch)} · first touch ${eurK(C.pipelineAttribution.first_touch)} · linear ${eurK(C.pipelineAttribution.linear)}.`) : null)),
      h('div', { style: 'margin-top:12px' }, agentPanel('comms-events-agent'))];
  }

  function crmView() {
    const base = U.v1.conversionView();
    const cust = D0.customers; const active = cust.filter((c) => !c.churned_month);
    const seg = ['FR', 'BE', 'NL', 'DE', 'ES'].map((c) => ({ country: c, active: active.filter((x) => x.country === c).length, dormant: cust.filter((x) => x.country === c && x.churned_month).length, temp: active.filter((x) => x.country === c && x.business_unit === 'core').length, perm: active.filter((x) => x.country === c && x.business_unit === 'pay').length, fs: active.filter((x) => x.country === c && x.business_unit === 'multi').length }));
    base.splice(1, 0, h('div', { class: 'grid g2', style: 'margin-bottom:12px' },
      card('Customer segmentation (sales-led funnel only)', null, table([{ label: 'Country', key: 'country' }, { label: 'Active', num: true, key: 'active' }, { label: 'HR Core', num: true, key: 'temp' }, { label: 'Payroll', num: true, key: 'perm' }, { label: 'Multi-entity', num: true, key: 'fs' }, { label: 'Dormant (churned)', num: true, key: 'dormant' }], seg), h('div', { class: 'note' }, 'Self-serve subscriptions are a separate funnel and are never mixed into sales-led segments.')),
      card('Lifecycle programmes', null, h('ul', { class: 'list' }, h('li', {}, h('b', {}, 'Dormant account reactivation'), h('div', { class: 'muted small' }, `${cust.length - active.length} churned clients observed → playbook PB-07 (hypothesis, holdout design).`), link('build-playbooks', 'Open PB-07', { pb: 'PB-07' })), h('li', {}, h('b', {}, 'Sales handoff'), h('div', { class: 'muted small' }, 'Positive replies and MQLs routed to the country sales lead; RUBICON post-call sync proposes CRM patches (no writes).')), h('li', {}, h('b', {}, 'Lead scoring, cross-sell & upsell, feedback'), h('div', { class: 'muted small' }, 'Not modelled in this release (planned P1): no data is shown rather than invented.'))))));
    return base;
  }

  function brandView() {
    const ev = M.commsEvents; const C = V2.content;
    const loc = D0.countries.map((c) => ({ ...c, notes: (GOS.scale.LOCAL_NOTES[c.id] || []).join(' ') || '—' }));
    const brandAsset = D0.marketingAssets.find((a) => a.id === 'AS-15');
    return [head('Brand, Communication & Events', 'Central brand with local adaptation: editorial calendar, events, localisation requirements and partnerships.'),
      h('div', { class: 'grid g2' },
        card('European editorial calendar', null, table([{ label: 'Item', render: (r) => r.title }, { label: 'Country', render: (r) => `${r.country}/${r.language}` }, { label: 'Type', render: (r) => r.type.replace(/_/g, ' ') }, { label: 'Status', key: 'status' }, { label: 'Month', render: (r) => r.published_month || 'to schedule' }], C.assets.slice().sort((a, b) => (a.status === b.status ? 0 : a.status === 'published' ? 1 : -1)))),
        card('Events & communication calendar', null, table([{ label: 'Date', key: 'date' }, { label: 'Type', key: 'type' }, { label: 'Item', key: 'title' }, { label: 'Country', key: 'country' }, { label: 'Preparation', render: (r) => r.prep.join(' · ') }], ev.calendar))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Events · budget, registrations, opportunities', null, table([{ label: 'Event', key: 'name' }, { label: 'Status', key: 'status' }, { label: 'Budget', num: true, render: (r) => eur(r.cost_eur) }, { label: 'Registr.', num: true, render: (r) => num(r.registrants) }, { label: 'Opps', num: true, render: (r) => num(r.opportunities) }, { label: 'Pipeline / €', num: true, render: (r) => (isNum(r.pipelinePerEuro) ? `${num(r.pipelinePerEuro, 1)}×` : '—') }], ev.events)),
        card('Localisation by country', null, table([{ label: 'Country', render: (r) => `${r.name} (${r.id})` }, { label: 'Languages', render: (r) => r.languages.join(', ') }, { label: 'Currency', key: 'currency' }, { label: 'Local requirements (verify with counsel)', key: 'notes' }], loc))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Brand guidelines', null, h('dl', { class: 'kv' }, h('dt', {}, 'Asset'), h('dd', {}, brandAsset.name), h('dt', {}, 'Owner'), h('dd', {}, brandAsset.owner_type), h('dt', {}, 'Documented'), h('dd', {}, brandAsset.documented ? 'yes' : 'no'), h('dt', {}, 'Last verified'), h('dd', {}, brandAsset.last_verified || '—')), h('div', { class: 'note' }, 'Social media planning and executive thought-leadership calendars are not modelled in this release (P1).')),
        card('Partnerships', null, h('ul', { class: 'list' }, h('li', {}, h('b', {}, 'SME employers federation (fictional)'), h('div', { class: 'muted small' }, `€500/month since 2026-09 · playbook PB-08 (build) · no customer observed yet.`), link('build-playbooks', 'Open PB-08', { pb: 'PB-08' }))))),
    ];
  }

  function tasksView() {
    const rm = M.reporting.roadmap.filter((r) => r.horizon === 'D30');
    const pending = V2.approvals.filter((a) => (approvals[a.id] || 'pending') === 'pending');
    const errors = V2.workforce.missionControl.columns.error;
    const wfs = [...new Set(V2.workforce.identities.flatMap((i) => i.workflows))];
    return [head('Tasks, Calendar & Infrastructure', 'What needs doing this month, and whether the machine underneath is healthy.'),
      h('div', { class: 'grid g3' },
        card('Priorities (D30)', null, h('ul', { class: 'list' }, rm.map((r) => h('li', {}, h('b', {}, r.title), h('div', { class: 'muted small' }, `${r.owner} · ${r.kpi}`))))),
        card('Waiting for your approval', link('build-approvals', 'Open'), h('ul', { class: 'list' }, pending.slice(0, 8).map((a) => h('li', {}, h('b', {}, a.title), h('div', { class: 'muted small' }, a.type.replace(/_/g, ' ')))))),
        card('Infrastructure monitoring', null, h('dl', { class: 'kv' }, h('dt', {}, 'Engine'), h('dd', {}, `V1 ${R.engineVersion} · V2 ${V2.version}`), h('dt', {}, 'Mode'), h('dd', {}, `${R.mode} (no external call)`), h('dt', {}, 'Agents validated'), h('dd', {}, `${Object.values(AG).filter((a) => a.validation.valid).length}/10`), h('dt', {}, 'Cost reconciliation'), h('dd', {}, V2.finops.reconciliation.every((c) => c.ok) ? 'all checks pass' : 'FAILED'), h('dt', {}, 'Agent errors (month)'), h('dd', {}, `${errors.length} · ${[...new Set(errors.map((e) => e.error))].join(', ')}`), h('dt', {}, 'Live connectors'), h('dd', {}, 'none implemented (refuses live mode)')),
          h('h3', { style: 'margin-top:10px' }, 'Workflows'), h('div', {}, wfs.map((w) => h('span', { class: 'pill', style: 'margin:0 4px 4px 0;display:inline-block' }, w))))),
    ];
  }

  // ═════════════ BUILD ═════════════
  function workforceView() {
    const ids = V2.workforce.identities; const st = Object.fromEntries(V2.workforce.stats.map((x) => [x.id, x]));
    const a = IDS[state.agent] || ids[0]; const sa = st[a.id];
    const runs = D0.agentRuns.filter((r) => r.agent === a.id).sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 8);
    const cost = D0.costLedger.filter((l) => l.agent === a.id).reduce((x, l) => x + l.total_eur, 0);
    const mission = state.mission && state.mission.identity === a.id ? state.mission : null;
    const runMission = () => { state.mission = GOS.workforce.runLocalMission(D0, a.id, () => performance.now()); render(); };
    return [head('AI Workforce', 'Ten interface roles mapped onto existing capabilities (V1 agents, RUBICON skills, engine functions). None is connected to an external model: provider = fixture-deterministic.', h('div', { class: 'flex' }, link('build-mission', 'Mission Control'), link('build-approvals', 'Approval Center'))),
      h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fill,minmax(210px,1fr))' }, ids.map((i) => h('button', { type: 'button', class: 'agent-card', 'aria-pressed': String(i.id === a.id), onclick: () => { state.agent = i.id; render(); } }, avatar(i.id, 42), h('div', {}, h('b', {}, i.name), h('div', { class: 'role' }, i.role), h('div', { class: 'muted small' }, `${i.department} · ${st[i.id].missions} missions`))))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        h('div', { class: 'span2' }, card(`${a.name} · ${a.role}`, h('span', { class: 'flex' }, badge('d-TEST', a.department), h('span', { class: 'pill' }, 'not connected · deterministic')),
          h('div', { class: 'flex', style: 'align-items:flex-start;gap:16px' }, avatar(a.id, 84), h('div', { style: 'flex:1;min-width:220px' }, h('p', { style: 'margin:0 0 8px' }, a.mission),
            h('dl', { class: 'kv' }, h('dt', {}, 'Skills'), h('dd', {}, a.skills.join(' · ')), h('dt', {}, 'Mapped to'), h('dd', {}, [...a.v1Agents.map((x) => `agent ${x}`), ...a.rubicon.map((x) => `RUBICON ${x}`)].join(' · ') || '—'), h('dt', {}, 'Engine functions'), h('dd', { class: 'mono' }, a.engine.join(', ')), h('dt', {}, 'Data sources'), h('dd', {}, a.dataSources.join(', ')), h('dt', {}, 'Allowed tools'), h('dd', {}, a.tools.map((t) => (V2.stack.tools.find((x) => x.id === t) || { name: t }).name).join(', ')), h('dt', {}, 'Workflows'), h('dd', { class: 'mono' }, a.workflows.join(', ')), h('dt', {}, 'Can do alone'), h('dd', {}, a.autonomy.join(' · ')), h('dt', {}, 'Needs human approval'), h('dd', {}, h('b', {}, a.approval.join(' · ')))))),
          h('div', { class: 'grid g4', style: 'margin-top:12px' }, [['Missions (3 mo)', num(sa.missions)], ['Validation rate', pct(sa.validationRate)], ['Avg duration', sa.avgDuration ? `${sa.avgDuration}s` : '—'], ['Costs it triggers (ledger)', eur(cost, 0)]].map(([l, v]) => h('div', { class: 'stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value', style: 'font-size:17px' }, v)))), h('div', { class: 'note' }, 'History and quality indicators are synthetic execution events (fixture).'))),
        card('Run a mission locally', null, h('p', { class: 'muted', style: 'margin-top:0' }, 'Runs the real engine in your browser: module(s), agent(s) and validator, plus RUBICON where mapped. No LLM, API or email call.'), h('button', { type: 'button', class: 'btn primary', onclick: runMission }, `▶ Run ${a.name}'s mission`),
          mission ? h('div', { style: 'margin-top:10px' }, h('ol', { class: 'steps' }, mission.steps.map((x) => h('li', { class: x.ok ? 'ok' : '' }, h('b', {}, x.label), h('div', { class: 'muted small' }, `${x.ms} ms · ${x.detail}`)))), h('div', { class: 'callout' }, `${mission.ok ? 'Completed' : 'Failed'} in ${mission.totalMs} ms · external calls: ${mission.externalCalls} · provider: ${mission.provider}`)) : null)),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Recent missions', synthetic(), table([{ label: 'Run', render: (r) => h('span', { class: 'mono' }, r.id) }, { label: 'Date', key: 'date' }, { label: 'Status', render: (r) => badge(r.status === 'done' ? 'r-low' : r.status === 'error' ? 'r-critical' : 'r-medium', r.status.replace('_', ' ')) }, { label: 'Outputs', num: true, key: 'outputs' }, { label: 'Cost', num: true, render: (r) => eur(r.cost_eur, 2) }, { label: 'Note', render: (r) => r.error || (r.validated ? 'validated' : '') }], runs)),
        card('Organisation: how the agents work with the Head of Marketing', null, orgChart())),
      a.v1Agents[0] ? h('div', { style: 'margin-top:12px' }, agentPanel(a.v1Agents[0])) : null];
  }

  function orgChart() {
    const W = 640, H = 300; const deps = ['RUN', 'BUILD', 'SCALE', 'GOVERN'];
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart orgchart', role: 'img', 'aria-label': 'Organisation chart of the AI workforce' });
    const box = (x, y, w, label, fill, ink) => { svg.append(s('rect', { x: x - w / 2, y, width: w, height: 26, rx: 6, fill, stroke: 'var(--border)' }), s('text', { x, y: y + 17, 'text-anchor': 'middle', style: `fill:${ink || 'var(--text-primary)'};font-size:11px;font-weight:600` }, label)); };
    box(W / 2, 6, 200, 'Head of Marketing Europe (human)', 'var(--surface-2)');
    svg.append(s('text', { x: W / 2 + 112, y: 22, style: 'font-size:10px' }, '→ reports to general management'));
    deps.forEach((d, k) => {
      const x = 80 + k * 160;
      svg.append(s('path', { d: `M${W / 2} 32 V48 H${x} V62`, fill: 'none', stroke: 'var(--axis)' }));
      box(x, 62, 120, d, `var(--space-${d})`, '#fff');
      const team = V2.workforce.identities.filter((i) => i.department === d);
      team.forEach((i, j) => {
        const y = 104 + j * 38;
        svg.append(s('path', { d: `M${x} 88 V${y + 13} H${x - 50}`, fill: 'none', stroke: 'var(--grid)' }));
        const g = avatar(i.id, 26); g.setAttribute('x', x - 62); g.setAttribute('y', y); svg.append(g);
        svg.append(s('text', { x: x - 32, y: y + 12, style: 'fill:var(--text-primary);font-size:11px;font-weight:600' }, i.name), s('text', { x: x - 32, y: y + 24, style: 'font-size:9.5px' }, i.role.length > 22 ? i.role.slice(0, 21) + '…' : i.role));
      });
    });
    svg.append(s('text', { x: 8, y: H - 6, style: 'font-size:10px' }, 'Every agent proposes; the Head of Marketing approves. Pulse hands positive replies to country sales leads.'));
    return svg;
  }

  function missionView() {
    const MC = V2.workforce.missionControl;
    const cols = [['pending', 'Pending'], ['running', 'Running'], ['needs_approval', 'Needs validation'], ['done', 'Done'], ['error', 'Errors']];
    return [head('Mission Control', `Agent missions for ${MC.month}. ${MC.note}`, link('build-workforce', 'AI Workforce')),
      h('div', { class: 'grid g6' }, [['Budget (AI)', eur(MC.budget.planned, 2)], ['Consumed', eur(MC.budget.consumed, 2)], ['Remaining', eur(MC.budget.remaining, 2)], ['Avg execution', `${MC.avgDurationS}s`], ['Outputs produced', num(MC.outputs)], ['Missions', num(Object.values(MC.counts).reduce((a, b) => a + b, 0))]].map(([l, v]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value' }, v)))),
      h('div', { class: 'kanban', style: 'margin-top:12px' }, cols.map(([k, label]) => h('div', { class: 'col' }, h('h3', {}, label, h('span', {}, MC.counts[k])), MC.columns[k].slice(0, 12).map((r) => h('div', { class: 'ticket' }, avatar(r.agent, 22), h('div', {}, h('b', {}, IDS[r.agent].name), ' · ', r.mission, h('div', { class: 'muted small' }, `${r.date}${r.duration_s ? ` · ${r.duration_s}s` : ''}${r.cost_eur ? ` · ${eur(r.cost_eur, 2)}` : ''}${r.error ? ` · ${r.error}` : ''}`))))))),
      h('div', { class: 'note' }, 'Synthetic execution events, clearly identified. To see a real execution, run a mission locally from the AI Workforce page.')];
  }

  function approvalsView() {
    const set = (id, v) => { approvals[id] = v; store.set('gos-approvals', approvals); render(); toast(`${v === 'approved' ? 'Approved' : v === 'rejected' ? 'Rejected' : 'Reset'} · recorded in this browser only, nothing executed`); };
    const list = V2.approvals.map((a) => ({ ...a, status: approvals[a.id] || 'pending' }));
    const c = (k) => list.filter((a) => a.status === k).length;
    return [head('Validation & Approval Center', 'Every agent recommendation, budget move, pilot and send passes here. Decisions are logged in your browser only: the demo never executes them.', h('button', { type: 'button', class: 'btn', onclick: () => { Object.keys(approvals).forEach((k) => delete approvals[k]); store.set('gos-approvals', approvals); render(); } }, 'Reset decisions')),
      h('div', { class: 'grid g4' }, [['Pending', c('pending'), 'ap-pending'], ['Approved', c('approved'), 'ap-approved'], ['Rejected', c('rejected'), 'ap-rejected'], ['Total', list.length, 'r-low']].map(([l, n, cl]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, badge(cl, l)), h('div', { class: 'value' }, n)))),
      card(null, null, table([{ label: 'ID', render: (r) => h('span', { class: 'mono' }, r.id) }, { label: 'Type', render: (r) => r.type.replace(/_/g, ' ') }, { label: 'Request', render: (r) => h('div', {}, h('b', {}, r.title), h('div', { class: 'muted small' }, r.rationale), r.impact ? h('div', { class: 'small' }, `Impact: ${r.impact}`) : null) }, { label: 'From', render: (r) => (IDS[r.requestedBy] ? h('span', { class: 'flex' }, avatar(r.requestedBy, 20), IDS[r.requestedBy].name) : r.requestedBy) }, { label: 'Status', render: (r) => badge(`ap-${r.status}`, r.status) }, { label: 'Decision', render: (r) => h('div', { class: 'flex' }, h('button', { type: 'button', class: 'btn', onclick: () => set(r.id, 'approved') }, 'Approve'), h('button', { type: 'button', class: 'btn', onclick: () => set(r.id, 'rejected') }, 'Reject'), link(r.drill.view, 'Evidence')) }], list, { maxHeight: 640 }))];
  }

  function backlogView() {
    const B = R.modules.experimentation.backlog;
    const ch = V2.channels.decisions.filter((d) => d.decision === 'TEST');
    const pb = V2.playbooks.playbooks.filter((p) => !['retire', 'scale', 'monitor'].includes(p.lifecycle_stage));
    return [head('Growth Opportunity Backlog', 'Hypotheses generated by the engines (campaign decisions, channel tests, playbooks), prioritised by ICE.'),
      card('Hypotheses from campaign decisions & transfer pilots', h('span', { class: 'muted small' }, 'ICE = impact × confidence × ease'), table([{ label: 'ID', key: 'id' }, { label: 'Hypothesis', key: 'hypothesis' }, { label: 'Type', render: (r) => r.type.replace(/_/g, ' ') }, { label: 'Success', render: (r) => `${String(r.metric).replace('marginal_cost_per_placement', 'marginal self-serve CAC').replace('cost_per_placement', 'self-serve CAC').replace(/_/g, ' ')} ${r.successThreshold}` }, { label: 'Days', num: true, key: 'horizonDays' }, { label: 'ICE', num: true, key: 'iceScore' }], B, { maxHeight: 320 })),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Channel families to test', link('scale-channels', 'Multichannel scale'), h('ul', { class: 'list' }, ch.map((d) => h('li', {}, h('b', {}, d.label), h('div', { class: 'muted small' }, d.reasons[0]))))),
        card('Playbooks in construction', link('build-playbooks', 'Playbook Factory'), h('ul', { class: 'list' }, pb.map((p) => h('li', {}, h('b', {}, `${p.id} · ${p.name}`), h('div', { class: 'muted small' }, `${p.lifecycle_stage} → next: ${p.nextStage || '—'} · ${p.hypothesis}`)))))),
    ];
  }

  function icpView() {
    const O = V2.outbound.options.dims;
    const conv = (f) => { const F = GOS.outbound.funnel(D0, { status: 'live', ...f }); const v = Object.fromEntries(F.stages.map((x) => [x.key, x.volume])); return { sequenced: v.sequenced, positive: v.positive_replies, rate: v.sequenced ? v.positive_replies / v.sequenced : null, opps: v.opportunities }; };
    return [head('ICP & Persona Builder', 'Ideal customer profiles and personas, with their observed conversion in the outbound lane (FR live) and the audiences used in paid channels.'),
      h('div', { class: 'grid g2' },
        card('ICPs', null, table([{ label: 'ICP', key: 'name' }, ...['FR', 'BE', 'NL', 'DE'].map((c) => ({ label: `TAM ${c}`, num: true, render: (r) => num(r.tam_accounts[c]) })), { label: 'Positive reply rate', num: true, render: (r) => pct(conv({ icp: r.id }).rate, 2) }, { label: 'Opps', num: true, render: (r) => conv({ icp: r.id }).opps }], O.icps), h('div', { class: 'note' }, 'TAM counts are synthetic.')),
        card('Personas', null, table([{ label: 'Persona', key: 'name' }, { label: 'RUBICON role', key: 'rubicon' }, { label: 'Contacted', num: true, render: (r) => num(conv({ persona: r.id }).sequenced) }, { label: 'Positive rate', num: true, render: (r) => pct(conv({ persona: r.id }).rate, 2) }, { label: 'Opps', num: true, render: (r) => conv({ persona: r.id }).opps }], O.personas))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Offers', null, table([{ label: 'Offer', key: 'name' }, { label: 'RUBICON offer id', render: (r) => h('span', { class: 'mono' }, r.rubiconOfferId) }, { label: 'Opps', num: true, render: (r) => conv({ offer: r.id }).opps }], O.offers), h('div', { class: 'note' }, O.note)),
        card('Paid-channel audiences', null, table([{ label: 'Audience', key: 'name' }, { label: 'Funnel', render: (r) => (r.funnel === 'candidate' ? 'self-serve' : r.funnel === 'client' ? 'sales-led' : r.funnel) }, { label: 'Owner', key: 'owner_type' }, { label: 'Documented', render: (r) => (r.documented ? 'yes' : 'no') }], D0.audiences, { maxHeight: 300 }))),
    ];
  }

  function playbooksView() {
    const P = V2.playbooks; const pb = P.playbooks.find((p) => p.id === state.pb) || P.playbooks[0];
    const targets = pb.transferTargets;
    const tgt = state.pbTarget && targets.some((t) => t.target === state.pbTarget) ? state.pbTarget : (targets.find((t) => t.level === 'pilot') || targets[0] || {}).target;
    const dup = state.pbDup && state.pbDup.draft && state.pbDup.draft.parent_id === pb.id ? state.pbDup : null;
    const doDup = () => { state.pbDup = GOS.playbooks.duplicate(D0, D0.playbooks.find((x) => x.id === pb.id), tgt); render(); };
    return [head('Growth Playbook Factory', 'Reusable growth processes with a lifecycle (Idea → Retire). Results are recomputed from linked campaigns and programmes by the engine, never typed in.'),
      card('Lifecycle board', null, h('div', { class: 'board' }, P.lifecycle.map((stg) => h('div', { class: 'col' }, h('h3', {}, stg, h('span', {}, P.playbooks.filter((p) => p.lifecycle_stage === stg).length)), P.playbooks.filter((p) => p.lifecycle_stage === stg).map((p) => h('button', { type: 'button', class: 'pb-card', 'aria-pressed': String(p.id === pb.id), onclick: () => { state.pb = p.id; state.pbTarget = null; render(); } }, h('b', {}, p.id), h('div', {}, p.name), p.readyToScale ? h('div', { class: 'small', style: 'color:var(--good-text)' }, '✓ criteria met') : null)))))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        h('div', { class: 'span2' }, card(`${pb.id} · ${pb.name}`, h('span', { class: 'flex' }, badge('d-TEST', pb.lifecycle_stage), h('span', { class: 'pill' }, `v${pb.version}`)),
          h('dl', { class: 'kv' }, ...[['Objective', pb.objective], ['ICP / persona', `${pb.icp} · ${pb.persona}`], ['Offer · channel', `${pb.offer} · ${pb.channel}`], ['Countries', pb.countries.join(', ')], ['Hypothesis', pb.hypothesis], ['Workflow', pb.workflow], ['Agents', (pb.agents || []).map((x) => IDS[x] ? IDS[x].name : x).join(', ') || '—'], ['Stack', (pb.stack || []).map((t) => (V2.stack.tools.find((x) => x.id === t) || { name: t }).name).join(', ') || '—'], ['Human resources', pb.human_resources], ['Protocol', pb.protocol], ['Limits', pb.limits], ['Replication conditions', (pb.replication_conditions || []).join(' · ') || '—'], ['Owner', pb.owner], ['Costs (ledger)', `${eur(pb.costs.total)} · ${pb.costs.byCategory.slice(0, 3).map((c) => `${c.category.replace(/_/g, ' ')} ${eurK(c.total)}`).join(', ')}`]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
          h('h3', { style: 'margin-top:12px' }, 'Results (recomputed)'), pb.results.source ? table([{ label: 'Metric', key: 'k' }, { label: 'Value', num: true, render: (r) => (r.value === null ? h('span', { title: r.reason || '' }, 'n/a') : r.unit === 'EUR' ? eur(r.value) : num(r.value)) }], Object.entries(pb.results.metrics).map(([k, v]) => ({ k: k.replace(/_/g, ' '), ...v }))) : h('div', { class: 'muted' }, pb.results.reason), pb.results.source ? h('div', { class: 'note' }, `Source: ${pb.results.source}`) : null,
          h('h3', { style: 'margin-top:12px' }, 'Success criteria'), table([{ label: 'Metric', key: 'metric' }, { label: 'Rule', render: (c) => `${c.operator} ${c.threshold}` }, { label: 'Value', num: true, render: (c) => (isNum(c.value) ? num(c.value, 1) : '—') }, { label: 'Status', render: (c) => badge(c.status === 'met' ? 'r-low' : c.status === 'not_met' ? 'r-critical' : 'r-medium', c.status.replace('_', ' ')) }], pb.criteria))),
        card('Duplicate to a new market', null, targets.length ? [h('label', { class: 'muted small', for: 'pb-target' }, 'Target market'), h('select', { id: 'pb-target', style: 'display:block;margin:4px 0 8px', onchange: (e) => { state.pbTarget = e.target.value; state.pbDup = null; render(); } }, targets.map((t) => h('option', { value: t.target, selected: t.target === tgt }, `${t.target} · score ${t.score} · ${t.level}`))),
          hBars({ rows: (targets.find((t) => t.target === tgt) || targets[0]).parts.map((p) => ({ label: `${p.factor.replace(/_/g, ' ')} ×${p.weight}`, value: Math.round(p.value * 100), metric: 'Score (0–100)' })), max: 100, labelW: 190, W: 480 }),
          h('button', { type: 'button', class: 'btn primary', style: 'margin-top:8px', onclick: doDup }, `Create draft for ${tgt}`),
          dup ? h('div', { style: 'margin-top:10px' }, dup.ok ? [h('div', { class: 'callout' }, `Draft ${dup.draft.id} · stage ${dup.draft.lifecycle_stage} · v${dup.draft.version} · ${dup.status.replace(/_/g, ' ')}`), dup.transfer.blockers.length ? h('div', { class: 'callout warn', style: 'margin-top:6px' }, dup.transfer.blockers.join(' ')) : null, h('h3', { style: 'margin-top:8px' }, 'Adaptations required'), h('ul', { class: 'list' }, dup.adaptations.map((x) => h('li', { class: 'small' }, x)))] : h('div', { class: 'callout warn' }, dup.reason)) : h('div', { class: 'note' }, 'Creates a draft in memory (not saved): lifecycle restarts at “hypothesis”.')] : h('div', { class: 'muted' }, 'Already in every market.'))),
    ];
  }

  function stackView() {
    const S = V2.stack;
    return [head('Growth Stack Registry', `Tools, owners, costs (${S.costBasis}), dependencies and links to playbooks and agents.`),
      h('div', { class: 'grid g4' }, [['Tools', S.tools.length], ['Monthly cost', eur(S.monthlyTotal)], ['Redundancies', S.redundancies.length], ['Unproven value', S.tools.filter((t) => t.unproven).length]].map(([l, v]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value' }, v)))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Redundancies', null, S.redundancies.length ? h('ul', { class: 'list' }, S.redundancies.map((r) => h('li', {}, h('b', {}, r.function.replace(/_/g, ' ')), ': ', r.tools.join(' + ')))) : h('div', { class: 'muted' }, 'None.')),
        card('Flags', null, h('ul', { class: 'list' }, ...S.tools.filter((t) => t.critical).map((t) => h('li', {}, badge('sev-high', 'critical dependency'), ' ', t.name, h('div', { class: 'muted small' }, `dependents: ${t.dependents.join(', ') || '—'} · owner ${t.owner}`))), ...S.tools.filter((t) => t.unproven).map((t) => h('li', {}, badge('sev-medium', 'value not demonstrated'), ' ', t.name, h('div', { class: 'muted small' }, `usage ${pct(t.usage_level, 0)} · ${eur(t.monthlyCost)}/month`)))))),
      h('div', { style: 'margin-top:12px' }, card('Registry', null, table([{ label: 'Tool', render: (t) => h('div', {}, h('b', {}, t.name), h('div', { class: 'muted small' }, t.vendor)) }, { label: 'Function', render: (t) => t.function.replace(/_/g, ' ') }, { label: 'Cost / mo', num: true, render: (t) => eur(t.monthlyCost) }, { label: 'Owner', key: 'owner' }, { label: 'Users', num: true, key: 'users' }, { label: 'Usage', num: true, render: (t) => pct(t.usage_level, 0) }, { label: 'Countries', render: (t) => t.countries.join(' ') }, { label: 'Status', key: 'status' }, { label: 'Depends on', render: (t) => (t.dependencies || []).join(', ') || '—' }, { label: 'Data', render: (t) => (t.data_processed || []).join(', ') }, { label: 'Playbooks · agents', render: (t) => [...t.playbooks, ...t.agents].join(', ') || '—' }, { label: 'Risk / alternative', render: (t) => [t.risks, t.alternatives && `alt: ${t.alternatives}`].filter(Boolean).join(' · ') || '—' }], S.tools, { maxHeight: 560 }))),
    ];
  }

  // ═════════════ SCALE ═════════════
  function countriesView() {
    const E = V2.executive; const c = E.countries.find((x) => x.country === state.countryFocus) || E.countries[0];
    const obj = E.objectives.find((o) => o.country === c.country);
    const pbs = V2.playbooks.playbooks.filter((p) => p.countries.includes(c.country));
    return [head('Country Performance', 'Each market with its objectives, budget, pipeline, margin, channels, team capacity, playbooks and opportunities.', seg(E.countries.map((x) => [x.country, x.country]), c.country, (v) => { state.countryFocus = v; render(); })),
      h('div', { class: 'grid g6' }, [['Direct marketing cost', eurK(c.directMarketingCost)], ['Pipeline', eurK(c.pipeline)], ['Revenue', eurK(c.revenue)], ['Gross margin', eurK(c.grossMargin)], ['New clients', num(c.newClients)], ['Media CAC', eur(c.mediaCac)]].map(([l, v]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value' }, v)))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        card('Objectives', synthetic('demo targets'), obj ? table([{ label: 'Metric', render: (r) => r.metric.replace(/_/g, ' ') }, { label: 'Actual', num: true, render: (r) => (r.metric.includes('eur') ? eurK(r.actual) : num(r.actual)) }, { label: 'Target', num: true, render: (r) => (r.metric.includes('eur') ? eurK(r.target) : num(r.target)) }, { label: 'Status', render: (r) => badge(`s-${r.status}`, r.status.replace('_', ' ')) }], obj.rows) : h('div', { class: 'muted' }, 'No objective set.')),
        card('Team & channels', null, h('dl', { class: 'kv' }, h('dt', {}, 'Sales capacity'), h('dd', {}, `${c.salesCapacity} · ${isNum(c.capacityUtilization) ? pct(c.capacityUtilization, 0) : '—'}`), h('dt', {}, 'Channels'), h('dd', {}, c.channels.join(', ')), h('dt', {}, 'Paid subscriptions'), h('dd', {}, num(c.placements)), h('dt', {}, 'Transfer opportunities'), h('dd', {}, c.opportunities.join(', ') || '—'))),
        card('Playbooks in this market', link('build-playbooks', 'Factory'), h('ul', { class: 'list' }, pbs.map((p) => h('li', {}, h('b', {}, p.id), ` · ${p.name}`, h('div', { class: 'muted small' }, p.lifecycle_stage)))))),
      h('div', { style: 'margin-top:12px' }, card('All markets', null, table([{ label: 'Country', render: (r) => r.name }, { label: 'Cost', num: true, render: (r) => eurK(r.directMarketingCost) }, { label: 'Pipeline', num: true, render: (r) => eurK(r.pipeline) }, { label: 'GM', num: true, render: (r) => eurK(r.grossMargin) }, { label: 'Clients', num: true, render: (r) => num(r.newClients) }, { label: 'CAC', num: true, render: (r) => eur(r.mediaCac) }, { label: 'Playbooks', render: (r) => r.activePlaybooks.join(', ') }], E.countries)))];
  }

  function channelsView() {
    const C = V2.channels; const cfg = { ...GOS.channels.DEFAULTS, hurdle: state.hurdle };
    const P = C.profiles; const decisions = P.map((p) => GOS.channels.decide(p, cfg));
    const base = P.reduce((a, p) => a + (p.monthlyCost || 0), 0); const budget = state.chBudget ?? base;
    const A = GOS.channels.allocateBudget(P, budget, cfg, decisions); const cos = GOS.channels.costOfScaling(P, cfg);
    const d = Object.fromEntries(decisions.map((x) => [x.family, x]));
    const sl = (label, val, min, max, step, fmt, set) => h('div', { class: 'control' }, h('label', {}, label, h('b', {}, fmt(val))), h('input', { type: 'range', min, max, step, value: val, oninput: (e) => { set(Number(e.target.value)); clearTimeout(state.t); state.t = setTimeout(render, 120); } }));
    return [head('Multichannel Scale Engine', C.method),
      card('Assumptions', h('button', { class: 'btn', type: 'button', onclick: () => { state.hurdle = 1.5; state.chBudget = null; render(); } }, 'Reset'), h('div', { class: 'controls', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' }, sl('Monthly budget (all families)', budget, Math.round(base * 0.6), Math.round(base * 1.6), 500, eur, (v) => { state.chBudget = v; }), sl('Hurdle: 12-month GM per marginal €', state.hurdle, 1, 4, 0.1, (v) => `€${v.toFixed(1)}`, (v) => { state.hurdle = v; }))),
      h('div', { class: 'grid g4', style: 'margin-top:12px' }, [['Allocated', eur(A.allocated)], ['Unallocated (kept)', eur(A.unallocated)], ['Projected new clients / mo', num(A.projectedCustomers, 1)], ['Cost of scaling (+25%)', cos.costPerIncrementalCustomer ? `${eur(cos.costPerIncrementalCustomer)} / extra client` : 'n/a']].map(([l, v]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value' }, v)))),
      A.note ? h('div', { class: 'callout warn', style: 'margin-top:8px' }, A.note) : null,
      h('div', { style: 'margin-top:12px' }, card('Channel families', null, table([{ label: 'Family', render: (p) => h('b', {}, p.label) }, { label: 'Decision', render: (p) => decisionBadge(d[p.family].decision) }, { label: 'Cost / mo', num: true, render: (p) => eur(p.monthlyCost) }, { label: 'Clients / mo', num: true, render: (p) => num(p.customersPerMonth, 2) }, { label: 'Avg € / client', num: true, render: (p) => eur(p.costPerCustomer) }, { label: 'Marginal € / client', num: true, render: (p) => eur(p.marginalCostPerCustomer) }, { label: 'GM per marginal €', num: true, render: (p) => (isNum(d[p.family].marginalGmPerEuro) ? `€${d[p.family].marginalGmPerEuro}` : '—') }, { label: 'Saturation', num: true, render: (p) => (isNum(p.saturation) ? pct(p.saturation, 0) : '—') }, { label: 'Binding constraint', render: (p) => { const b = (p.constraints || []).filter((x) => isNum(x.utilization)).sort((x, y) => y.utilization - x.utilization)[0]; return b ? `${b.name} ${pct(b.utilization, 0)}` : '—'; } }, { label: 'Lag', num: true, render: (p) => `${p.lagDays}d` }, { label: 'Data', render: (p) => h('span', { class: 'small', style: 'display:block;min-width:110px' }, `${p.source} · ${p.uncertainty} uncertainty`) }, { label: 'Why', render: (p) => h('span', { class: 'small', style: 'display:block;min-width:300px' }, d[p.family].reasons[0]) }], P))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Proposed allocation (proposal only)', null, table([{ label: 'Family', key: 'label' }, { label: 'Current', num: true, render: (r) => eur(r.current) }, { label: 'Proposed', num: true, render: (r) => eur(r.proposed) }, { label: 'Δ', num: true, render: (r) => h('span', { class: r.delta > 0 ? 'delta-up' : r.delta < 0 ? 'delta-down' : '' }, `${r.delta > 0 ? '+' : ''}${eurK(r.delta)}`) }, { label: 'Clients / mo', num: true, render: (r) => num(r.projectedCustomers, 2) }], A.rows)),
        card('Provenance of each profile', null, h('ul', { class: 'list' }, P.map((p) => h('li', {}, h('b', {}, p.label), h('div', { class: 'muted small' }, [p.customersBasis, p.elasticitySource && `elasticity ${p.elasticity} (${p.elasticitySource})`, p.saturationBasis, p.note].filter(Boolean).join(' · '))))))),
    ];
  }

  function outboundSimView() {
    const r = GOS.outbound.simulate(D0, state.sim);
    const sl = (label, key, min, max, step, fmt = num) => h('div', { class: 'control' }, h('label', {}, label, h('b', {}, fmt(state.sim[key]))), h('input', { type: 'range', min, max, step, value: state.sim[key], oninput: (e) => { state.sim[key] = Number(e.target.value); clearTimeout(state.t); state.t = setTimeout(render, 100); } }));
    return [head('Outbound Scale Simulator', r.basis, h('button', { class: 'btn', type: 'button', onclick: () => { state.sim = { mailboxes: 3, providerQuota: 4500, agentDraftsPerMonth: 1500, extraSalesReps: 0, replyRateMultiplier: 1 }; render(); } }, 'Reset')),
      card('Capacity levers (FR)', null, h('div', { class: 'controls' }, sl('Sending mailboxes', 'mailboxes', 1, 40, 1), sl('Data provider quota (accounts/mo)', 'providerQuota', 500, 20000, 500), sl('Agent drafting capacity (contacts/mo)', 'agentDraftsPerMonth', 200, 10000, 100), sl('Extra sales reps FR', 'extraSalesReps', 0, 4, 0.5), sl('Reply-rate multiplier (copy quality)', 'replyRateMultiplier', 0.5, 1.5, 0.05, (v) => `${v.toFixed(2)}×`))),
      h('div', { class: 'grid g6', style: 'margin-top:12px' }, [['Contacts / month', num(r.contacts)], ['Positive replies', num(r.positive, 1)], ['Meetings', num(r.meetings, 1)], ['Opportunities', num(r.opportunities, 1)], ['Monthly cost', eur(r.totalCost)], ['Cost / opportunity', eur(r.costPerOpportunity)]].map(([l, v]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, l), h('div', { class: 'value' }, v)))),
      h('div', { class: 'callout warn', style: 'margin-top:10px' }, `Binding constraint: ${r.binding}${r.salesBound ? ` (marketing could feed more: ${r.marketingBinding} would bind first otherwise; sales headroom ${num(r.salesHeadroom, 1)} SQL/month)` : ''}.`),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Capacity per stage (contacts / month)', null, hBars({ rows: [...r.limits.map((l) => ({ label: l.stage, value: l.contacts, metric: 'Contacts / month', color: l.stage === r.marketingBinding ? 'var(--series-2)' : 'var(--series-1)' }))], labelW: 190, W: 520 })),
        card('Cost breakdown (observed unit costs)', null, table([{ label: 'Item', key: 'k' }, { label: 'Monthly', num: true, render: (x) => eur(x.v) }], Object.entries(r.costs).map(([k, v]) => ({ k, v }))), h('div', { class: 'note' }, `Unit costs: ${Object.entries(r.unitCosts).map(([k, v]) => `${k} €${v}`).join(' · ')}. Sending is tiered; mailboxes are step costs.`))),
    ];
  }

  function transferView() {
    const base = U.v1.scaleView();
    const P = V2.playbooks.playbooks.filter((p) => ['scale', 'stack', 'monitor', 'validate'].includes(p.lifecycle_stage));
    return [head('Playbook Transferability & Localization', 'V2 transfer score adds commercial maturity, data availability and operational capacity to market, language and regulatory proximity.'),
      card('Playbooks × markets', null, table([{ label: 'Playbook', render: (p) => h('div', {}, h('b', {}, p.id), h('div', { class: 'muted small' }, p.name)) }, ...['FR', 'BE', 'NL', 'DE', 'ES', 'IT', 'PL'].map((c) => ({ label: c, render: (p) => { if (p.countries.includes(c)) return h('span', { class: 'muted small' }, 'running'); const t = p.transferTargets.find((x) => x.target === c); return t ? h('button', { type: 'button', class: 'chip-link', title: t.blockers.join(' ') || `score ${t.score}`, onclick: () => go('build-playbooks', { pb: p.id, pbTarget: c, pbDup: null }) }, badge(`l-${t.level}`, `${t.score}`)) : '—'; } }))], P), h('div', { class: 'note' }, 'Click a score to open the playbook and create a localized draft.')),
      ...base.slice(1)];
  }

  function expansionView() {
    const I = R.modules.international;
    const rm = M.reporting.roadmap.filter((r) => r.horizon === 'D90');
    return [head('Expansion Roadmap', 'Market readiness, the best transfer per market, and the sequenced plan. Market indices are synthetic.'),
      card('Readiness by market', null, table([{ label: 'Market', render: (r) => `${r.name} (${r.country})` }, { label: 'Status', key: 'entry_status' }, { label: 'Attractiveness', num: true, key: 'attractiveness' }, { label: 'Sales capacity', key: 'salesCapacity' }, { label: 'Best transfer', render: (r) => (r.bestTransfer ? `${r.bestTransfer.source_campaign_id} · ${r.bestTransfer.score} (${r.bestTransfer.level})` : '—') }, { label: 'Recommendation', key: 'recommendation' }], I.readiness)),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Sequenced plan (D90)', link('govern-roadmap', '30/60/90'), h('ul', { class: 'list' }, rm.map((r) => h('li', {}, h('b', {}, r.title), h('div', { class: 'muted small' }, r.why))))),
        card('Outbound pilots prepared (not sent)', link('run-sequences', 'Drafts'), table([{ label: 'Sequence', key: 'id' }, { label: 'Country', key: 'country' }, { label: 'Language', key: 'language' }, { label: 'Status', render: (r) => r.status.replace(/_/g, ' ') }], D0.sequences.filter((x) => x.status !== 'live')))),
    ];
  }

  // ═════════════ HOME & TOUR ═════════════
  function home() {
    const E = V2.executive; const k = Object.fromEntries(E.kpis.map((x) => [x.id, x]));
    const spaces = [['RUN', 'Marketing operations', 'Take over and run what exists: handover, outbound, paid, inbound, CRM, brand, FinOps.', 'run-overview'], ['BUILD', 'Growth engineering', 'Build the next engines: market intelligence, ICPs, experiments, playbooks, AI workforce.', 'build-workforce'], ['SCALE', 'European expansion', 'Industrialise and replicate: marginal economics, capacity, channels, transferability.', 'scale-channels'], ['GOVERN', 'Executive command', 'Show management results, full costs, risks and the decisions to approve.', 'govern-command']];
    return [h('section', { class: 'hero' },
        h('div', {}, h('div', { class: 'pill', style: 'display:inline-block;margin-bottom:10px' }, 'Portfolio case study · Head of Marketing Europe'), h('h1', {}, 'Internalise marketing, then scale what works across Europe — with an AI-augmented team.'),
          h('p', { class: 'lede' }, `${D0.meta.company.name.replace(' (fictional)', '')} is a fictional B2B SaaS company (HR & payroll software for SMEs) whose marketing was run by a freelancer until 30 November. This operating system shows how a Head of Marketing Europe would take it back, measure the full cost of growth, and replicate validated playbooks market by market.`),
          h('div', { class: 'flex' }, h('button', { type: 'button', class: 'btn primary', onclick: startTour }, '▶ Start the 90-second tour'), h('button', { type: 'button', class: 'btn', onclick: () => go('govern-command') }, 'Executive Command Center'), h('button', { type: 'button', class: 'btn', onclick: () => go('govern-coverage') }, 'Role coverage matrix'))),
        h('div', { class: 'hero-panel' }, h('h3', {}, 'Simulated results at a glance'), h('div', { class: 'grid g2' }, [['new_clients', 'New B2B clients (12 mo)'], ['marketing_investment', 'Marketing investment, fully loaded'], ['loaded_cac', 'Marketing CAC, fully loaded'], ['marginal_cac', 'Marginal CAC']].map(([id, l]) => h('button', { type: 'button', class: 'kpi-tile', onclick: () => go(k[id].drill.view) }, h('div', { class: 'label' }, l), h('div', { class: 'big-num' }, k[id].unit === 'EUR' ? eurK(k[id].value) : num(k[id].value))))),
          h('div', { class: 'callout' }, `The next euro costs ${(k.marginal_cac.value / k.media_cac.value).toFixed(1)}× the average one: the plan reallocates before it adds budget.`), h('div', { class: 'muted small' }, 'Synthetic data on a fictional company. Not commercial results; not the hiring company.'))),
      h('div', { class: 'grid g4' }, spaces.map(([sp, t, d, v]) => h('button', { type: 'button', class: 'space-card', style: `--g:var(--space-${sp})`, onclick: () => go(v) }, h('span', { class: 'k' }, sp), h('b', {}, t), h('span', { class: 'muted small' }, d)))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('The context', null, h('ul', { class: 'list' }, h('li', {}, h('b', {}, 'Internalisation: '), `${M.handover.riskCounts.critical} critical assets still owned by the freelancer, ${M.handover.supportDaysLeft} days of paid support left.`), h('li', {}, h('b', {}, 'European problem: '), '5 active markets, fragmented data, two funnels (sales-led demos and self-serve trials) that must never be mixed.'), h('li', {}, h('b', {}, 'Vision: '), 'one cost ledger, one KPI engine, playbooks that travel, and AI agents that propose while humans approve.'))),
        card('Strategic decisions proposed', link('govern-command', 'Command Center'), h('ul', { class: 'list' }, E.opportunities.slice(0, 2).map((o) => h('li', {}, h('b', {}, o.title), h('div', { class: 'muted small' }, o.detail))), E.risks.slice(0, 2).map((r) => h('li', {}, badge(`sev-${r.severity}`, r.severity), ' ', r.title))))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('The AI team', link('build-workforce', 'Meet the team'), h('div', { class: 'team-strip' }, V2.workforce.identities.map((i) => h('button', { type: 'button', class: 'mate', onclick: () => go('build-workforce', { agent: i.id }) }, avatar(i.id, 46), h('b', {}, i.name), h('span', { class: 'muted', style: 'font-size:10px;line-height:1.2' }, i.role)))), h('div', { class: 'note' }, 'Interface roles mapped onto the existing engine and agents. Not connected to an external model in this demo.')),
        card('First 90 days', link('govern-roadmap', 'Full roadmap'), h('ul', { class: 'list' }, ['D30', 'D60', 'D90'].map((hz) => { const items = M.reporting.roadmap.filter((r) => r.horizon === hz); return h('li', {}, h('b', {}, `${hz.replace('D', 'Days ')}: `), items.slice(0, 2).map((x) => x.title).join(' · '), items.length > 2 ? ` (+${items.length - 2})` : ''); })))),
    ];
  }

  const TOUR = [
    ['govern-command', 'Start where management starts', 'Objectives vs results, full marketing cost, contribution and the decisions to approve. Every tile drills down to its operational data.'],
    ['run-handover', 'Take back the function', 'Before optimising anything: who owns the ad accounts, tags, landing pages and automations, and what breaks when the freelancer leaves.'],
    ['run-outbound', 'Build a new acquisition engine', 'The RUBICON lane as a 14-stage funnel with volumes, costs, capacity and blockers. Filters re-run the engine live. Nothing is ever sent.'],
    ['build-workforce', 'Supervise an AI team', 'Ten roles mapped to existing agents and skills. Run a mission: the real engine executes in your browser, with zero external calls.'],
    ['scale-channels', 'Spend the next euro where it earns most', 'Eight channel families compared on marginal return, saturation and capacity. Money that clears no hurdle stays unallocated.'],
    ['run-finops', 'Know the full cost of growth', 'One ledger, shared costs counted once, CAC from media to fully loaded including sales. Every check reconciles.'],
  ];
  const tour = { i: -1, timer: null, t0: 0, dur: 15000 };
  function startTour() { tour.i = 0; showTourStep(); }
  function stopTour() { clearInterval(tour.timer); tour.i = -1; document.getElementById('tour').hidden = true; }
  function showTourStep() {
    clearInterval(tour.timer);
    if (tour.i >= TOUR.length) { const el = document.getElementById('tour'); el.replaceChildren(h('h3', {}, 'That was the 90-second tour'), h('p', { class: 'muted' }, 'Next: the role coverage matrix links each responsibility of the role to the screens and engine functions that support it.'), h('div', { class: 'flex' }, h('button', { type: 'button', class: 'btn primary', onclick: () => { stopTour(); go('govern-coverage'); } }, 'Open coverage matrix'), h('button', { type: 'button', class: 'btn', onclick: stopTour }, 'Close'))); return; }
    const [view, title, text] = TOUR[tour.i];
    go(view);
    const el = document.getElementById('tour'); el.hidden = false;
    const bar = h('i'); const playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.replaceChildren(h('div', { class: 'muted small' }, `Step ${tour.i + 1} of ${TOUR.length} · ${VIEW_LABEL[view]}`), h('h3', {}, title), h('p', { class: 'muted', style: 'margin:6px 0 0' }, text), h('div', { class: 'bar' }, bar),
      h('div', { class: 'flex' }, h('button', { type: 'button', class: 'btn', disabled: tour.i === 0 ? '' : null, onclick: () => { tour.i--; showTourStep(); } }, 'Back'), h('button', { type: 'button', class: 'btn primary', onclick: () => { tour.i++; showTourStep(); } }, tour.i === TOUR.length - 1 ? 'Finish' : 'Next'), h('button', { type: 'button', class: 'btn ghost right', onclick: stopTour }, 'Exit tour')));
    if (playing) { tour.t0 = Date.now(); tour.timer = setInterval(() => { const p = Math.min(1, (Date.now() - tour.t0) / tour.dur); bar.style.width = `${p * 100}%`; if (p >= 1) { tour.i++; showTourStep(); } }, 200); }
    const m = document.getElementById('main'); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash');
  }

  // ═════════════ PRESENTATION LAYER (recruiter & general management) ═════════════
  // Same engine outputs as the software views: only the presentation changes.
  const AUTHOR = 'Resnick Njeke';
  const KX = () => Object.fromEntries(V2.executive.kpis.map((x) => [x.id, x]));
  const tag = (kind) => h('span', { class: `ptag ptag-${kind}` }, { sim: 'Simulé · observé', model: 'Modèle · estimation', proj: 'Projection', op: 'Opérationnel dans la démo', part: 'Partiel', out: 'Hors de cette version' }[kind]);
  const big = (v) => h('div', { class: 'big-num' }, v);
  function presentNav(cur) {
    return h('nav', { class: 'pnav', 'aria-label': 'Parcours' }, [['home', 'Accueil'], ['vision', 'Ma vision · 90 s'], ['strategy', 'Stratégie · Direction générale']].map(([id, l]) => h('a', { href: `#${id}`, 'aria-current': cur === id ? 'page' : null }, l)), h('a', { href: '#app', class: 'btn primary small' }, 'Manipuler le logiciel →'));
  }
  function landing() {
    const k = KX();
    const paths = [
      ['vision', '01', 'Découvrir ma vision', '90 secondes', 'Le poste de Responsable Marketing Europe tel que je le conçois : marque, croissance, équipes locales, budget et gouvernance de l’IA, jusqu’au plan 30/60/90 jours.'],
      ['strategy', '02', 'Explorer la stratégie', 'Direction générale', 'Cinq indicateurs, trois décisions, les prochaines actions. Chaque chiffre est expliqué simplement et mène à son détail.'],
      ['app', '03', 'Manipuler le logiciel', 'Démonstration complète', 'Les 32 écrans du logiciel : passation, acquisition, FinOps, playbooks, agents IA, scaling européen. Les filtres relancent le moteur en direct.'],
    ];
    return [h('section', { class: 'landing' },
      h('div', { class: 'pill', style: 'display:inline-block' }, `Un projet de ${AUTHOR} · Candidature Responsable Marketing Europe`),
      h('h1', {}, 'Ma vision du poste de Responsable Marketing Europe, matérialisée sous forme de logiciel.'),
      h('p', { class: 'lede' }, 'European Growth OS montre comment je reprendrais en main le marketing d’une entreprise européenne, comment je piloterais sa marque et sa croissance dans cinq pays, et comment je rendrais compte à la direction du coût complet de chaque décision.'),
      h('div', { class: 'paths' }, paths.map(([v, n, t, sub, d]) => h('a', { href: `#${v}`, class: `path-card${v === 'vision' ? ' primary' : ''}` }, h('span', { class: 'n' }, n), h('b', {}, t), h('span', { class: 'sub' }, sub), h('span', { class: 'muted' }, d), h('span', { class: 'go' }, 'Commencer →')))),
      h('div', { class: 'landing-foot muted small' }, `Cas d’étude : ${D0.meta.company.name.replace(' (fictional)', '')}, éditeur SaaS B2B fictif (logiciel RH et paie pour PME). Toutes les données sont simulées : ce ne sont ni des résultats commerciaux, ni des données de l’entreprise qui recrute. Résultat clé simulé : ${num(k.new_clients.value)} nouveaux clients en 12 mois pour un coût complet de ${eur(k.full_cac.value)} par client, ventes incluses.`))];
  }

  // ── Vision: narrative in chapters ──
  function chapters() {
    const k = KX(); const cap = M.budget.capacity.find((c) => c.country === 'FR'); const al = M.budget.allocation.client; const dc = M.budget.decisionCounts;
    const ev = M.commsEvents.summary; const ratio = k.marginal_cac.value / k.media_cac.value; const pbs = V2.playbooks.playbooks;
    const contents = D0.contentAssets ? D0.contentAssets.length : null;
    return [
      { t: 'Ma vision du poste', k: 'Introduction', body: [
        h('p', { class: 'lede' }, 'Un Responsable Marketing Europe ne se contente pas d’acheter de la visibilité. Il porte une marque dans plusieurs pays, coordonne des équipes locales et des prestataires, arbitre chaque euro et rend des comptes à la direction.'),
        h('p', {}, `European Growth OS est ma proposition pour ce poste, sous forme de logiciel : un seul référentiel pour piloter la marque, la croissance et les équipes en Europe. Il est appliqué ici à un cas fictif, ${D0.meta.company.name.replace(' (fictional)', '')}, éditeur SaaS B2B dont le marketing était confié à un freelance jusqu’au 30 novembre.`),
        h('div', { class: 'grid g3' }, card(null, null, big('5'), h('div', { class: 'muted' }, 'marchés actifs (FR, BE, NL, DE, ES)')), card(null, null, big('2'), h('div', { class: 'muted' }, 'parcours d’achat à ne jamais mélanger : démo commerciale et essai gratuit')), card(null, null, big('1'), h('div', { class: 'muted' }, 'registre unique des coûts et des indicateurs')))] },
      { t: 'Reprendre la main', k: 'Internalisation', status: 'op', view: 'run-handover', body: [
        h('p', { class: 'lede' }, 'Avant d’optimiser quoi que ce soit, il faut savoir qui possède les comptes publicitaires, les tags, les landing pages et les automatisations, et ce qui casse quand le prestataire s’en va.'),
        h('div', { class: 'grid g2' }, card(null, null, big(String(M.handover.riskCounts.critical)), h('div', { class: 'muted' }, 'actifs critiques encore détenus par le freelance')), card(null, null, big(String(M.handover.supportDaysLeft)), h('div', { class: 'muted' }, 'jours de support payé restants pour tout récupérer')))] },
      { t: 'Une marque, cinq marchés', k: 'Stratégie de marque · notoriété · communication européenne', status: 'part', view: 'run-brand', body: [
        h('p', { class: 'lede' }, 'Une même promesse de marque, déclinée dans la langue et la culture de chaque pays : des contenus écrits localement plutôt que traduits, un calendrier éditorial européen commun et une charte de marque centralisée.'),
        h('ul', { class: 'list' }, h('li', {}, h('b', {}, 'Dans le logiciel : '), `calendrier éditorial européen, ${contents ?? 'les'} contenus suivis par pays et par intention de recherche, inventaire de la charte et des sources créatives.`), h('li', {}, h('b', {}, 'Pas encore modélisé : '), 'la mesure de la notoriété (part de voix, notoriété assistée, trafic de marque). Je la propose comme premier chantier de mesure après la prise de poste.'))] },
      { t: 'L’événementiel jugé sur sa contribution', k: 'Événementiel', status: 'op', view: 'run-brand', body: [
        h('p', { class: 'lede' }, 'Salons, petits-déjeuners dirigeants, webinaires : chaque événement est préparé (comptes cibles, landing page, relance sous 48 h) et jugé sur le pipeline qu’il génère par euro investi.'),
        h('div', { class: 'grid g3' }, card(null, null, big(`${ev.completed} + ${ev.planned}`), h('div', { class: 'muted' }, 'événements réalisés + planifiés')), card(null, null, big(eurK(ev.totalCost)), h('div', { class: 'muted' }, 'investis'), tag('sim')), card(null, null, big(eurK(ev.totalPipeline)), h('div', { class: 'muted' }, 'de pipeline commercial généré'), tag('sim')))] },
      { t: 'Coordonner les pays sans les uniformiser', k: 'Équipes locales · harmonisation des pratiques', status: 'op', view: 'build-playbooks', body: [
        h('p', { class: 'lede' }, 'Ce qui marche dans un pays devient un playbook : objectif, cible, canal, protocole, critères de succès. Il n’est dupliqué ailleurs qu’avec ses adaptations locales et si l’équipe commerciale du pays peut absorber les leads.'),
        h('ul', { class: 'list' }, h('li', {}, h('b', {}, `${pbs.length} playbooks `), 'suivis de l’idée au retrait, avec des résultats recalculés à partir des données.'), h('li', {}, h('b', {}, 'Mêmes définitions partout : '), 'lead, MQL, SQL, essai, PQL. Sans définitions communes, aucune comparaison entre pays n’est possible.'), h('li', {}, h('b', {}, 'Coordination : '), 'les rituels (comités pays, revue trimestrielle des décisions) sont prévus dans le plan 30/60/90 jours ; ce ne sont pas des modules du logiciel.'))] },
      { t: 'Où placer l’euro suivant', k: 'CAC marginal · saturation commerciale · arbitrages', status: 'op', view: 'scale-marginal', body: [
        h('div', { class: 'grid g3' },
          card('Le CAC marginal', null, h('p', {}, `Le coût moyen d’acquisition d’un client est de ${eur(k.media_cac.value)}. Le prochain client coûterait ${eur(k.marginal_cac.value)}, soit ${ratio.toFixed(1).replace('.', ',')} fois plus. Ajouter du budget au mix actuel achèterait donc des clients très chers.`), tag('model')),
          card('La saturation commerciale', null, h('p', {}, `En France, les commerciaux traitent déjà ${pct(cap.utilization, 0)} de ce qu’ils peuvent absorber. Plus de leads ne serait pas traité : la limite est commerciale, pas marketing.`), tag('sim')),
          card('L’arbitrage proposé', null, h('p', {}, `Arrêter ${dc.STOP} campagnes et en renforcer ${dc.SCALE} : la dépense mensuelle passerait de ${eur(al.totals.currentSpend)} à ${eur(al.totals.proposedSpend)} pour ${num(al.totals.proposedResults, 1)} nouveaux clients par mois au lieu de ${num(al.totals.currentResults, 1)}.`), tag('proj'))),
        h('p', { class: 'muted small' }, 'Les calculs ne sont pas simplifiés : courbes de réponse ajustées sur 12 mois, plafonds par ligne, capacité commerciale par pays. Seule leur présentation l’est.')] },
      { t: 'Le coût complet de la croissance', k: 'Rendre des comptes à la direction', status: 'op', view: 'run-finops', body: [
        h('p', { class: 'lede' }, 'Le coût média ne raconte qu’une partie de l’histoire. Je présente à la direction ce que coûte réellement un nouveau client, en comptant chaque coût une seule fois.'),
        h('div', { class: 'grid g3' }, card(null, null, h('div', { class: 'muted small' }, 'Coût média seul'), big(eur(k.media_cac.value)), tag('sim')), card(null, null, h('div', { class: 'muted small' }, '+ outils, prestataires, équipe marketing'), big(eur(k.loaded_cac.value)), tag('sim')), card(null, null, h('div', { class: 'muted small' }, '+ coûts commerciaux'), big(eur(k.full_cac.value)), tag('sim'))),
        h('p', { class: 'muted small' }, `Coût par nouveau client du parcours commercial (démo → contrat), sur ${num(k.new_clients.value)} clients signés en 12 mois.`)] },
      { t: 'Superviser les prestataires et les agents IA', k: 'Management', status: 'part', view: 'build-workforce', body: [
        h('p', { class: 'lede' }, 'Prestataires, outils et agents IA sont gérés comme une équipe : chacun a un rôle, un coût, un responsable et un périmètre.'),
        h('ul', { class: 'list' }, h('li', {}, h('b', {}, 'Prestataires et outils : '), 'registre de la stack avec propriétaires, coûts, dépendances critiques et redondances.'), h('li', {}, h('b', {}, `${V2.workforce.identities.length} agents IA `), 'qui proposent pendant que les humains valident : aucun budget modifié, aucun e-mail envoyé, aucune écriture CRM sans validation.'), h('li', {}, h('b', {}, 'Limite assumée : '), 'dans cette démonstration, les agents sont déterministes et ne sont connectés à aucun modèle d’IA externe.'))] },
      { t: 'Mon plan de prise de poste', k: '30 / 60 / 90 jours', end: true, body: [
        h('div', { class: 'grid g3' },
          card('30 jours · Sécuriser', null, h('ul', { class: 'list' }, h('li', {}, `Récupérer les ${M.handover.riskCounts.critical} actifs critiques avant la fin du support`), h('li', {}, 'Geler le plan de tracking et écrire les définitions communes avec les ventes'), h('li', {}, `Proposer l’arrêt de ${dc.STOP} campagnes inefficaces`))),
          card('60 jours · Réallouer', null, h('ul', { class: 'list' }, h('li', {}, `Renforcer les ${dc.SCALE} campagnes rentables, dans leurs plafonds`), h('li', {}, 'Lancer les trois tests prioritaires'), h('li', {}, 'Construire le dossier de capacité commerciale en France'))),
          card('90 jours · Répliquer', null, h('ul', { class: 'list' }, h('li', {}, 'Piloter le meilleur playbook en Belgique et en Allemagne, avec ses adaptations'), h('li', {}, 'Préparer le dossier d’entrée en Pologne'), h('li', {}, 'Première revue trimestrielle : décisions vs résultats')))),
        h('h3', { style: 'margin-top:16px' }, 'Ce que cette démarche peut apporter à l’organisation'),
        h('div', { class: 'grid g3' }, card('Contrôle', null, h('p', {}, 'Les actifs, les données et les budgets marketing appartiennent à l’entreprise.')), card('Lisibilité', null, h('p', {}, 'La direction voit le coût complet et la contribution de chaque euro marketing.')), card('Croissance maîtrisée', null, h('p', {}, 'Le budget est réalloué avant d’être augmenté ; ce qui marche est répliqué pays par pays.'))),
        h('div', { class: 'flex', style: 'margin-top:16px' }, h('a', { href: '#strategy', class: 'btn primary' }, 'Explorer la stratégie'), h('a', { href: '#app', class: 'btn' }, 'Manipuler le logiciel')),
        h('p', { class: 'muted small' }, `${AUTHOR} · Données simulées sur une entreprise fictive.`)] },
    ];
  }
  function vision() {
    const C = chapters(); const i = Math.max(0, Math.min(C.length - 1, state.vi || 0)); const c = C[i];
    const nav = (d) => { state.vi = i + d; render(); };
    vision.keys = (e) => { if (e.key === 'ArrowRight' && i < C.length - 1) nav(1); if (e.key === 'ArrowLeft' && i > 0) nav(-1); };
    return [h('section', { class: 'chapter' },
      h('div', { class: 'steps', role: 'tablist', 'aria-label': 'Chapitres' }, C.map((x, j) => h('button', { type: 'button', class: 'step-dot', 'aria-current': j === i ? 'step' : null, 'aria-label': `${j + 1}. ${x.t}`, onclick: () => { state.vi = j; render(); } }))),
      h('div', { class: 'muted small' }, `${i + 1} / ${C.length} · ${c.k}`),
      h('h1', {}, c.t), c.status ? h('div', {}, tag(c.status)) : null, ...c.body,
      h('div', { class: 'flex chapter-nav' }, h('button', { type: 'button', class: 'btn', disabled: i === 0 ? '' : null, onclick: () => nav(-1) }, '← Précédent'), c.view ? h('a', { href: `#${c.view}`, class: 'btn ghost' }, 'Voir dans le logiciel') : null, c.end ? null : h('button', { type: 'button', class: 'btn primary right', onclick: () => nav(1) }, 'Suivant →')))];
  }

  // ── Strategy: executive summary for general management ──
  function strategy() {
    const k = KX(); const cap = M.budget.capacity.find((c) => c.country === 'FR'); const al = M.budget.allocation.client; const dc = M.budget.decisionCounts;
    const ss = M.audit.company.candidate;
    const KP = [
      ['new_clients', num(k.new_clients.value), 'Nouveaux clients (12 mois)', 'Contrats signés via le parcours commercial (démo → contrat).', 'sim', 'run-paid'],
      ['arr', eurK(k.arr.value), 'Revenu récurrent annualisé (ARR)', 'Revenu du dernier mois × 12, clients du parcours commercial.', 'sim', 'scale-countries'],
      ['full_cac', eur(k.full_cac.value), 'Coût complet d’un nouveau client', 'Tous les coûts marketing du parcours commercial + les coûts commerciaux, divisés par les nouveaux clients.', 'sim', 'run-finops'],
      ['marginal_cac', eur(k.marginal_cac.value), 'Coût du prochain client', `Ce que coûterait un client de plus avec le mix actuel : ${(k.marginal_cac.value / k.media_cac.value).toFixed(1).replace('.', ',')} fois le coût moyen.`, 'model', 'scale-marginal'],
      ['contribution', eurK(k.contribution.value), 'Contribution du marketing', 'Marge brute des clients − tous les coûts marketing. Prudente : le revenu des abonnements en essai gratuit n’est pas encore attribué.', 'sim', 'run-finops'],
    ];
    const D30 = M.reporting.roadmap.filter((r) => r.horizon === 'D30');
    return [h('section', { class: 'exec' },
      h('div', { class: 'muted small' }, `Executive summary · ${D0.meta.company.name.replace(' (fictional)', '')} (fictif) · données simulées`),
      h('h1', {}, 'Ce que la direction doit retenir'),
      h('p', { class: 'lede' }, 'Le marketing produit des clients, mais l’euro supplémentaire coûte déjà cher et la France est limitée par sa capacité commerciale. La priorité est de sécuriser, puis de réallouer avant d’augmenter le budget.'),
      h('h2', {}, 'Cinq indicateurs stratégiques'),
      h('div', { class: 'grid g5' }, KP.map(([id, v, l, d, t, view]) => h('button', { type: 'button', class: 'kpi-tile exec-kpi', onclick: () => go(view) }, h('div', { class: 'label' }, l), big(v), h('div', { class: 'muted small' }, d), tag(t), h('span', { class: 'chip-link' }, 'Détail →')))),
      h('p', { class: 'muted small' }, `Parcours en essai gratuit, suivi à part : ${num(ss.customers.value)} abonnements payants à ${eur(ss.cost_per_placement.value)} par abonnement (objectif 150 €).`),
      h('h2', {}, 'Trois décisions majeures'),
      h('div', { class: 'grid g3' },
        card('1 · Sécuriser avant d’optimiser', link('run-handover', 'Détail'), h('p', {}, `${M.handover.riskCounts.critical} actifs critiques (comptes publicitaires, tags, landing pages, automatisations) sont encore détenus par le freelance, avec ${M.handover.supportDaysLeft} jours de support restants.`), h('p', { class: 'muted small' }, 'Échéance : avant la fin du support payé.')),
        card('2 · Réallouer avant d’augmenter', link('scale-budget', 'Détail'), h('p', {}, `Arrêter ${dc.STOP} campagnes, en renforcer ${dc.SCALE}. Dépense mensuelle : ${eur(al.totals.currentSpend)} → ${eur(al.totals.proposedSpend)}, pour ${num(al.totals.proposedResults, 1)} nouveaux clients projetés par mois au lieu de ${num(al.totals.currentResults, 1)}.`), tag('proj')),
        card('3 · Lever la limite commerciale', link('scale-marginal', 'Détail'), h('p', {}, `La France utilise ${pct(cap.utilization, 0)} de sa capacité commerciale : renforcer l’équipe de vente avant d’ajouter du budget marketing, et piloter la croissance en Belgique et en Allemagne.`), tag('sim'))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Prochaines actions · 30 jours', link('govern-roadmap', 'Plan complet'), h('ul', { class: 'list' }, D30.slice(0, 6).map((r) => h('li', {}, r.title)), D30.length > 6 ? h('li', { class: 'muted' }, `+ ${D30.length - 6} autres actions`) : null)),
        card('Projections du modèle', tag('proj'), table([{ label: 'Horizon', key: 'horizon' }, { label: 'Nouveaux clients / mois', num: true, render: (r) => num(r.newClients, 1) }, { label: 'Marge brute mensuelle', num: true, render: (r) => eurK(r.gmRunRate) }], V2.executive.forecast), h('p', { class: 'muted small' }, 'Projection à partir de l’allocation proposée et du churn observé. Ce n’est pas un engagement.'))),
      h('h2', {}, 'Comprendre en une minute'),
      h('div', { class: 'grid g4' },
        card('CAC marginal', null, h('p', {}, 'Le coût moyen dit combien a coûté un client. Le CAC marginal dit combien coûtera le suivant. Quand il dépasse nettement la moyenne, ajouter du budget détruit de la valeur.')),
        card('Coût complet de la croissance', null, h('p', {}, 'Média + outils + prestataires + équipe marketing + coûts commerciaux, chaque coût compté une seule fois. C’est le vrai prix d’un client.')),
        card('Saturation commerciale', null, h('p', {}, 'Si les commerciaux ne peuvent pas traiter plus de leads, en acheter davantage ne crée pas de clients. Il faut d’abord augmenter la capacité de vente.')),
        card('Arbitrage budgétaire', null, h('p', {}, 'Chaque euro va là où il rapporte le plus, dans les limites de chaque canal et de chaque pays. L’argent qui ne trouve pas d’usage rentable reste non alloué.'))),
      h('div', { class: 'flex', style: 'margin-top:16px' }, h('a', { href: '#govern-command', class: 'btn primary' }, 'Tous les détails · Executive Command Center'), h('a', { href: '#govern-report', class: 'btn' }, 'Rapport de direction'), h('a', { href: '#vision', class: 'btn ghost' }, 'Revoir ma vision')))];
  }

  // ═════════════ router ═════════════
  const SPACES = [
    ['RUN', 'Marketing operations', [['run-overview', 'Marketing overview', () => U.v1.overview()], ['run-handover', 'Handover center', () => U.v1.handoverView()], ['run-outbound', 'Outbound operations', outboundView], ['run-sequences', 'Email sequences', sequencesView], ['run-paid', 'Paid acquisition', () => U.v1.acquisitionView()], ['run-inbound', 'Inbound, content & SEO', inboundView], ['run-crm', 'CRM & lifecycle', crmView], ['run-brand', 'Brand, comms & events', brandView], ['run-finops', 'Marketing FinOps', finopsView], ['run-tasks', 'Tasks, calendar & infra', tasksView]]],
    ['BUILD', 'Growth engineering', [['build-backlog', 'Growth backlog', backlogView], ['build-market', 'Market intelligence', () => U.v1.marketView()], ['build-icp', 'ICP & personas', icpView], ['build-experiments', 'Experimentation lab', () => U.v1.experimentsView()], ['build-playbooks', 'Playbook factory', playbooksView], ['build-workforce', 'AI workforce', workforceView], ['build-mission', 'Mission control', missionView], ['build-approvals', 'Approval center', approvalsView], ['build-stack', 'Growth stack registry', stackView]]],
    ['SCALE', 'European expansion', [['scale-countries', 'Country performance', countriesView], ['scale-channels', 'Multichannel scale', channelsView], ['scale-outbound-sim', 'Outbound scale simulator', outboundSimView], ['scale-budget', 'Budget allocation', () => U.v1.budgetView()], ['scale-marginal', 'Marginal economics & capacity', () => U.v1.scaleView()], ['scale-transfer', 'Transferability & localization', transferView], ['scale-roadmap', 'Expansion roadmap', expansionView]]],
    ['GOVERN', 'Executive command', [['govern-command', 'Executive command center', commandCenter], ['govern-report', 'Executive report', reportView], ['govern-risks', 'Risks & dependencies', risksView], ['govern-roadmap', '30/60/90-day roadmap', () => U.v1.roadmapView()], ['govern-coverage', 'Role coverage matrix', coverageView]]],
  ];
  const PRESENT = { home: ['PRESENT', 'Accueil', landing], vision: ['PRESENT', 'Ma vision', vision], strategy: ['PRESENT', 'Stratégie', strategy] };
  const VIEWS = { ...PRESENT, app: ['HOME', 'Welcome', home] };
  for (const [sp, , items] of SPACES) for (const [id, label, fn] of items) VIEWS[id] = [sp, label, fn];
  const VIEW_LABEL = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, v[1]]));
  const LEGACY = { overview: 'run-overview', handover: 'run-handover', market: 'build-market', acquisition: 'run-paid', conversion: 'run-crm', budget: 'scale-budget', experiments: 'build-experiments', scale: 'scale-marginal', roadmap: 'govern-roadmap' };
  state.navOpen = Object.assign({ RUN: true, BUILD: true, SCALE: true, GOVERN: true }, store.get('gos-nav', {}));

  function renderNav(current) {
    const nav = document.getElementById('nav');
    nav.replaceChildren(h('a', { href: '#home', class: 'top' }, '← Parcours de présentation'), h('a', { href: '#app', class: 'top', 'aria-current': current === 'app' ? 'page' : null }, 'Welcome'),
      ...SPACES.map(([sp, sub, items]) => h('div', { class: 'group', 'data-open': String(!!state.navOpen[sp]) }, h('button', { type: 'button', class: 'group-head', style: `--g:var(--space-${sp})`, 'aria-expanded': String(!!state.navOpen[sp]), onclick: () => { state.navOpen[sp] = !state.navOpen[sp]; store.set('gos-nav', state.navOpen); renderNav(current); } }, h('span', { class: 'dot' }), sp, h('span', { class: 'sub' }, sub), h('span', { class: 'chev' }, '▾')),
        h('div', { class: 'items' }, items.map(([id, label]) => h('a', { href: `#${id}`, 'aria-current': id === current ? 'page' : null, onclick: () => document.body.classList.remove('nav-open') }, label))))));
  }
  function render() {
    let id = (location.hash || '#home').slice(1);
    if (LEGACY[id]) id = LEGACY[id];
    const v = VIEWS[id] || VIEWS.home; if (!VIEWS[id]) id = 'home';
    renderNav(id);
    const present = v[0] === 'PRESENT'; document.body.classList.toggle('present', present);
    if (present) { if (tour.i >= 0) stopTour(); document.getElementById('crumbs').replaceChildren(presentNav(id)); }
    else document.getElementById('crumbs').replaceChildren(...(v[0] === 'HOME' ? [h('b', {}, 'Welcome')] : [h('span', { class: 'space-tag', style: `background:color-mix(in srgb, var(--space-${v[0]}) 18%, transparent);color:var(--text-primary)` }, v[0]), h('b', {}, v[1])]), h('span', { class: 'pill' }, 'simulated data'));
    const y = window.scrollY;
    main.replaceChildren(...v[2]().flat(Infinity).filter(Boolean));
    document.title = window.GOS_I18N.tr(`${v[1]} · European Growth OS (simulated data)`);
    if (render.last === id) window.scrollTo(0, y); else { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    render.last = id;
  }
  U.render = render;

  document.getElementById('engine-meta').textContent = window.GOS_I18N.tr(`Engine V1 ${R.engineVersion} · V2 ${V2.version} · ${R.mode} mode · ${Object.values(AG).every((a) => a.validation.valid) ? 'agents validated' : 'AGENTS INVALID'} · ${V2.finops.reconciliation.every((c) => c.ok) ? 'costs reconciled' : 'RECONCILIATION FAILED'}`);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = store.get('gos-theme', null) || (prefersDark ? 'dark' : 'light');
  document.getElementById('theme-toggle').addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.set('gos-theme', t); render(); });
  document.getElementById('tour-start').addEventListener('click', startTour);
  const mt = document.getElementById('menu-toggle');
  mt.addEventListener('click', () => { const open = document.body.classList.toggle('nav-open'); mt.setAttribute('aria-expanded', String(open)); });
  document.addEventListener('keydown', (e) => { if (render.last === 'vision' && vision.keys && !e.target.closest('input,select,textarea')) vision.keys(e); if (e.key === 'Escape') { document.body.classList.remove('nav-open'); if (tour.i >= 0) stopTour(); } });
  window.addEventListener('hashchange', render);
  render();
})();
