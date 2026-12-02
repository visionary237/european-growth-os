/* European Growth OS — demo UI (vanilla JS, no dependency). All data is SIMULATED. */
(function () {
  'use strict';
  const R = window.GOS_REPORT, D0 = window.GOS_FIXTURE, GOS = window.GOS;
  const M = R.modules, AG = R.agents;
  const main = document.getElementById('main');
  const tip = document.getElementById('tooltip');

  // ── DOM helpers (text via textContent only) ──
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
    return el;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, ...kids) { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v); for (const c of kids.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c))); return el; }
  const isNum = (x) => typeof x === 'number' && isFinite(x);
  const eur = (v, d = 0) => (isNum(v) ? (v < 0 ? '−€' + (-v).toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }) : '€' + v.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d })) : '—');
  const eurK = (v) => (!isNum(v) ? '—' : v < 0 ? '−' + eurK(-v) : Math.abs(v) >= 1e6 ? '€' + (v / 1e6).toFixed(2) + 'M' : Math.abs(v) >= 1e4 ? '€' + (v / 1e3).toFixed(0) + 'k' : eur(v));
  const num = (v, d = 0) => (isNum(v) ? v.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—');
  const pct = (v, d = 1) => (isNum(v) ? (v * 100).toFixed(d) + '%' : '—');
  const fmtKpi = (k) => { if (!k || k.value === null) return '—'; return k.unit === 'EUR' ? eur(k.value, Math.abs(k.value) < 100 ? 2 : 0) : k.unit === 'ratio' ? (k.value < 2 && /rate|mql|sql|customer|ctr|consumption|vs|roi|_to_/.test(k.id) ? pct(k.value) : num(k.value, 2) + '×') : k.unit === 'months' ? num(k.value, 1) + ' mo' : num(k.value); };
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  // ── tooltip ──
  function showTip(evt, title, rows) {
    tip.replaceChildren(h('div', { class: 't-title' }, title), ...rows.map(([label, value, color]) => h('div', { class: 't-row' }, h('span', { class: 'k' }, color ? h('i', { style: `--c:${color}` }) : null, label), h('strong', {}, value))));
    tip.hidden = false;
    const x = Math.min(window.innerWidth - tip.offsetWidth - 12, evt.clientX + 14), y = Math.min(window.innerHeight - tip.offsetHeight - 12, evt.clientY + 14);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const hideTip = () => { tip.hidden = true; };

  // ── components ──
  const card = (title, right, ...body) => h('section', { class: 'card' }, title ? h('div', { class: 'card-head' }, h('h2', {}, title), right || null) : null, ...body);
  const badge = (cls, text) => h('span', { class: `badge ${cls}` }, text);
  const decisionBadge = (d) => badge(`d-${d}`, d);
  function stat(label, k, foot) {
    const isNull = !k || k.value === null;
    const why = k && k.reason ? `${k.reason.code}: ${k.reason.explanation}` : k && k.warning ? k.warning : k && k.formula ? `Formula: ${k.formula}` : '';
    return h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, label, why ? h('span', { class: 'info', title: why, tabindex: '0', 'aria-label': why }, 'i') : null),
      h('div', { class: 'value' + (isNull ? ' null' : '') }, isNull ? 'n/a' : fmtKpi(k)),
      h('div', { class: 'foot' }, isNull && k && k.reason ? k.reason.code.replace(/_/g, ' ') : foot || (k && k.formula) || ''));
  }
  function table(cols, rows, opts = {}) {
    return h('div', { class: 'table-wrap', style: opts.maxHeight ? `max-height:${opts.maxHeight}px` : '' }, h('table', {}, h('thead', {}, h('tr', {}, cols.map((c) => h('th', { class: c.num ? 'num' : '' }, c.label)))),
      h('tbody', {}, rows.map((r) => h('tr', {}, cols.map((c) => h('td', { class: c.num ? 'num' : '' }, c.render ? c.render(r) : r[c.key])))))));
  }
  const legend = (items) => h('div', { class: 'legend' }, items.map(([label, color, kind]) => h('span', {}, h('i', { class: kind || '', style: `--c:${color}` }), label)));
  const tableToggle = (cols, rows) => h('details', { style: 'margin-top:8px' }, h('summary', {}, 'Show data table'), table(cols, rows, { maxHeight: 260 }));

  // ── charts (single axis, thin marks, hover by default) ──
  function niceMax(v) { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1); }
  function lineChart({ labels, series, yFmt = num, height = 200 }) {
    const W = 640, H = height, L = 52, Rr = 12, T = 10, B = 24;
    const max = niceMax(Math.max(...series.flatMap((sr) => sr.values.filter(isNum))));
    const x = (i) => L + (i * (W - L - Rr)) / Math.max(1, labels.length - 1), y = (v) => T + (H - T - B) * (1 - v / max);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': series.map((sr) => sr.name).join(', ') });
    for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; svg.append(s('line', { x1: L, x2: W - Rr, y1: y(v), y2: y(v), class: i ? 'gridline' : 'baseline' }), s('text', { x: L - 6, y: y(v) + 3.5, 'text-anchor': 'end' }, yFmt(v))); }
    labels.forEach((lb, i) => { if (labels.length <= 12 || i % 2 === 0) svg.append(s('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, lb.slice(2))); });
    for (const sr of series) {
      const d = sr.values.map((v, i) => (isNum(v) ? `${i && isNum(sr.values[i - 1]) ? 'L' : 'M'}${x(i)},${y(v)}` : '')).join('');
      svg.append(s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-dasharray': sr.dash ? '5 4' : null }));
    }
    const cross = s('line', { y1: T, y2: H - B, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' });
    const dots = series.map((sr) => s('circle', { r: 4, fill: sr.color, stroke: 'var(--surface-1)', 'stroke-width': 2, visibility: 'hidden' }));
    svg.append(cross, ...dots);
    const hit = s('rect', { x: L, y: T, width: W - L - Rr, height: H - T - B, fill: 'transparent' });
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(labels.length - 1, Math.round(((px - L) / (W - L - Rr)) * (labels.length - 1))));
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      series.forEach((sr, k) => { const v = sr.values[i]; if (isNum(v)) { dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', y(v)); dots[k].setAttribute('visibility', 'visible'); } });
      showTip(e, labels[i], series.map((sr) => [sr.name, yFmt(sr.values[i]), sr.color]));
    });
    hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); hideTip(); });
    svg.append(hit);
    return h('div', {}, svg, series.length > 1 ? legend(series.map((sr) => [sr.name, sr.color, sr.dash ? 'dash' : ''])) : null);
  }
  function hBars({ rows, fmt = num, color = 'var(--series-1)', labelW = 150, max, W = 640 }) {
    const rowH = 22, H = rows.length * rowH + 6, L = labelW, Rr = 70;
    const mx = max || niceMax(Math.max(...rows.map((r) => r.value).filter(isNum)));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
    svg.append(s('line', { x1: L, x2: L, y1: 0, y2: H, class: 'baseline' }));
    rows.forEach((r, i) => {
      const w = isNum(r.value) ? Math.max(2, ((W - L - Rr) * Math.min(r.value, mx)) / mx) : 0; const yy = i * rowH + 3;
      svg.append(s('text', { x: L - 8, y: yy + 12, 'text-anchor': 'end' }, r.label.length > 24 ? r.label.slice(0, 23) + '…' : r.label));
      const bar = s('path', { d: `M${L},${yy}h${w - 4}a4,4 0 0 1 4,4v${rowH - 12}a4,4 0 0 1 -4,4h${-(w - 4)}z`, fill: r.color || color });
      svg.append(bar, s('text', { x: L + w + 6, y: yy + 12 }, fmt(r.value)));
      const hit = s('rect', { x: 0, y: yy - 2, width: W, height: rowH, fill: 'transparent' });
      hit.addEventListener('pointermove', (e) => showTip(e, r.label, [[r.metric || 'Value', fmt(r.value), r.color || color], ...(r.extra || [])]));
      hit.addEventListener('pointerleave', hideTip);
      svg.append(hit);
    });
    return svg;
  }
  /** Average vs marginal cost per campaign, with the target tick. Capped at 4× target (exact value in tooltip). */
  function costDots(rows) {
    const W = 500, rowH = 20, L = 150, Rr = 20, H = rows.length * rowH + 28;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Average vs marginal cost by campaign' });
    const x = (ratio) => L + ((W - L - Rr) * Math.min(ratio, 4)) / 4;
    [0, 1, 2, 3, 4].forEach((t) => svg.append(s('line', { x1: x(t), x2: x(t), y1: 0, y2: H - 18, class: t === 1 ? 'baseline' : 'gridline', 'stroke-dasharray': t === 1 ? '4 3' : null }), s('text', { x: x(t), y: H - 4, 'text-anchor': 'middle' }, t === 1 ? 'target' : t === 4 ? '≥4× target' : `${t}×`)));
    rows.forEach((r, i) => {
      const yy = i * rowH + 10;
      svg.append(s('text', { x: L - 8, y: yy + 3.5, 'text-anchor': 'end' }, r.campaign_id));
      const a = r.average / r.target, m = isNum(r.marginal) ? r.marginal / r.target : null;
      if (isNum(m)) svg.append(s('line', { x1: x(a), x2: x(m), y1: yy, y2: yy, stroke: 'var(--axis)', 'stroke-width': 1.5 }));
      svg.append(s('circle', { cx: x(a), cy: yy, r: 4.5, fill: 'var(--series-1)', stroke: 'var(--surface-1)', 'stroke-width': 2 }));
      if (isNum(m)) svg.append(s('circle', { cx: x(m), cy: yy, r: 4.5, fill: 'var(--series-2)', stroke: 'var(--surface-1)', 'stroke-width': 2 }));
      const hit = s('rect', { x: 0, y: yy - rowH / 2, width: W, height: rowH, fill: 'transparent' });
      hit.addEventListener('pointermove', (e) => showTip(e, r.campaign_id, [['Average cost', eur(r.average), css('--series-1')], ['Marginal cost', isNum(r.marginal) ? eur(r.marginal) : 'n/a (no curve)', css('--series-2')], ['Target', eur(r.target)], ['Elasticity', isNum(r.elasticity) ? String(r.elasticity) : 'n/a']]));
      hit.addEventListener('pointerleave', hideTip);
      svg.append(hit);
    });
    return h('div', {}, svg, legend([['Average cost', 'var(--series-1)', 'dot'], ['Marginal cost at current spend', 'var(--series-2)', 'dot']]));
  }

  // ── agent panel (deterministic, validated) ──
  function agentPanel(agentId) {
    const a = AG[agentId]; if (!a) return null;
    return card(`AI agent · ${agentId}`, h('span', { class: 'flex' }, badge(a.validation.valid ? 'r-low' : 'r-critical', a.validation.valid ? 'validated' : 'invalid'), h('span', { class: 'pill' }, a.provider)),
      h('div', { class: 'grid g3' },
        h('div', {}, h('h3', {}, 'Findings'), h('ul', { class: 'list' }, a.findings.map((f) => h('li', {}, f.statement, h('div', { class: 'muted small' }, 'evidence: ', f.evidence.map((e) => e.ref).join(' · ')))))),
        h('div', {}, h('h3', {}, 'Recommendations (approval required)'), a.recommendations.length ? h('ul', { class: 'list' }, a.recommendations.map((r) => h('li', {}, r.decision ? [decisionBadge(r.decision), ' '] : null, r.action, h('div', { class: 'muted small' }, r.rationale)))) : h('div', { class: 'muted' }, 'None.')),
        h('div', {}, h('h3', {}, 'Testable hypotheses'), a.hypotheses.length ? h('ul', { class: 'list' }, a.hypotheses.map((x) => h('li', {}, x.statement, h('div', { class: 'muted small' }, `${x.metric} · ${x.threshold} · ${x.horizonDays} days`)))) : h('div', { class: 'muted' }, 'None.'),
          a.dataGaps.length ? [h('h3', { style: 'margin-top:12px' }, 'Data gaps'), h('ul', { class: 'list' }, a.dataGaps.slice(0, 6).map((g) => h('li', { class: 'muted small' }, g)))] : null)),
      h('div', { class: 'note' }, 'Fixture mode: deterministic agent, no LLM call. Every claim cites an evidence path; numbers not present in the evidence would invalidate the output.'));
  }
  const head = (title, sub, right) => h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, title), sub ? h('div', { class: 'sub' }, sub) : null), right || null);
  function seg(options, current, onChange) { return h('div', { class: 'seg', role: 'group' }, options.map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String(v === current), onclick: () => onChange(v) }, label))); }

  // ── views ──
  const state = { funnel: 'client', country: 'ALL', decision: 'ALL', mapCountry: 'FR' };
  const monthly = M.audit.monthly, months = monthly.map((m) => m.month);

  function overview() {
    const c = M.audit.company.client, k = M.audit.company.candidate, Rp = M.reporting;
    const dc = M.budget.decisionCounts;
    return [head('Executive Overview', `${R.meta.company.name} · ${R.meta.company.sector} · data window ${months[0]} → ${months.at(-1)} · as of ${R.meta.asOf}`),
      h('div', { class: 'grid g6' }, stat('New clients', c.customers, 'lead-month cohorts'), stat('CAC · media', c.cac), stat('CAC · fully loaded', c.cac_fully_loaded), stat('Marginal CAC', c.marginal_cac, 'at current spend'), stat('Payback', c.payback_months), stat('LTV / CAC', c.ltv_cac)),
      h('div', { class: 'grid g6', style: 'margin-top:12px' }, stat('Media & campaign spend', c.spend, 'client funnel'), stat('Pipeline generated', c.pipeline_generated), stat('ROAS (observed)', c.roas), stat('Placements', k.customers, 'candidate funnel'), stat('Cost per placement', k.cost_per_placement), stat('Budget consumption', c.budget_consumption)),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        h('div', { class: 'span2' }, card('Monthly spend by funnel', h('span', { class: 'muted small' }, 'EUR'), lineChart({ labels: months, series: [{ name: 'Client acquisition', color: 'var(--series-1)', values: monthly.map((m) => m.clientSpend) }, { name: 'Candidate acquisition', color: 'var(--series-2)', values: monthly.map((m) => m.candidateSpend) }, { name: 'Overhead (fees, martech)', color: 'var(--series-7)', values: monthly.map((m) => m.overhead), dash: true }], yFmt: eurK }),
          tableToggle([{ label: 'Month', key: 'month' }, { label: 'Client spend', num: true, render: (r) => eur(r.clientSpend) }, { label: 'Candidate spend', num: true, render: (r) => eur(r.candidateSpend) }, { label: 'Overhead', num: true, render: (r) => eur(r.overhead) }, { label: 'New clients', num: true, render: (r) => r.clientCustomers }, { label: 'Placements', num: true, render: (r) => r.placements }], monthly))),
        card('Decisions this cycle', null, h('div', {}, Object.entries(dc).map(([d, n]) => h('div', { class: 'funnel-row', style: 'grid-template-columns:90px 1fr 28px' }, decisionBadge(d), h('div', { class: 'funnel-bar', style: `height:8px;border-radius:0 4px 4px 0;width:${(100 * n) / Math.max(...Object.values(dc))}%;background:var(--axis)` }), h('div', { style: 'text-align:right;font-weight:600' }, n)))),
          h('div', { class: 'note' }, 'Proposals only — no budget is changed automatically.'),
          h('h3', { style: 'margin-top:14px' }, 'Handover'), h('dl', { class: 'kv' }, h('dt', {}, 'Critical risks'), h('dd', {}, M.handover.riskCounts.critical), h('dt', {}, 'Readiness'), h('dd', {}, pct(M.handover.readiness, 0)), h('dt', {}, 'Paid support left'), h('dd', {}, `${M.handover.supportDaysLeft} days`)))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('New clients per month', null, lineChart({ labels: months, series: [{ name: 'New clients', color: 'var(--series-1)', values: monthly.map((m) => m.clientCustomers) }], height: 170 }), h('div', { class: 'note' }, 'Lead-month cohorts: the last two months are still maturing.')),
        card('Headlines', h('span', { class: 'muted small' }, 'each cites its evidence'), h('ul', { class: 'list' }, Rp.headlines.map((x) => h('li', {}, x.text, h('div', { class: 'muted small' }, x.evidence.join(' · '))))))),
      h('div', { style: 'margin-top:12px' }, agentPanel('executive-reporting-agent'))];
  }

  function handoverView() {
    const H = M.handover;
    return [head('Marketing Handover', `Internalising a function run by a freelancer until ${H.contract.freelance_contract_end}. Paid support until ${H.contract.paid_support_until} (${H.supportDaysLeft} days left).`),
      h('div', { class: 'grid g4' }, ['critical', 'high', 'medium', 'low'].map((l) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, badge(`r-${l}`, l)), h('div', { class: 'value' }, H.riskCounts[l]), h('div', { class: 'foot' }, 'assets')))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Rupture risks — what breaks when access is lost', null, h('ul', { class: 'list' }, H.ruptureRisks.map((r) => h('li', {}, h('b', {}, r.asset), h('div', { class: 'muted' }, r.what_breaks))))),
        card('Securing checklist', h('span', { class: 'muted small' }, 'ordered by risk'), table([{ label: '#', key: 'order' }, { label: 'Asset', key: 'asset' }, { label: 'Risk', render: (r) => badge(`r-${r.risk}`, r.risk) }, { label: 'Action', render: (r) => r.actions.join(' ') }, { label: 'Due', key: 'due' }], H.checklist, { maxHeight: 360 }))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Coverage of the 13 handover categories', null, table([{ label: 'Category', key: 'label' }, { label: 'Assets', key: 'assets', num: true }, { label: 'Status', render: (r) => r.status.replace(/_/g, ' ') }, { label: 'Worst risk', render: (r) => badge(`r-${r.worstRisk}`, r.worstRisk) }], H.coverage)),
        card('Data gaps found in the history', null, h('ul', { class: 'list' }, H.dataGaps.map((g) => h('li', {}, g.text, h('div', { class: 'muted small' }, 'Impact: ', g.impact)))))),
      h('div', { style: 'margin-top:12px' }, card('Asset inventory', null, table([{ label: 'ID', key: 'id' }, { label: 'Asset', key: 'name' }, { label: 'Category', key: 'category' }, { label: 'Owner', key: 'owner_type' }, { label: 'Company admin', render: (r) => (r.admin_access_company ? 'yes' : 'no') }, { label: 'Documented', render: (r) => (r.documented ? 'yes' : 'no') }, { label: 'Status', key: 'status' }, { label: 'Risk', render: (r) => badge(`r-${r.risk}`, r.risk) }, { label: 'Notes', render: (r) => r.notes || '' }], H.assets, { maxHeight: 420 }))),
      h('div', { style: 'margin-top:12px' }, agentPanel('handover-agent'))];
  }

  function marketView() {
    const C = M.market.countries, pos = { NL: [3, 1], BE: [3, 2], DE: [4, 2], PL: [5, 2], FR: [3, 3], ES: [2, 4], IT: [4, 4] };
    const seq = ['--seq-2', '--seq-3', '--seq-4', '--seq-5', '--seq-6', '--seq-7'];
    const mn = Math.min(...C.map((c) => c.attractiveness)), mx = Math.max(...C.map((c) => c.attractiveness));
    const step = (v) => Math.min(seq.length - 1, Math.floor(((v - mn) / (mx - mn || 1)) * seq.length));
    const sel = C.find((c) => c.id === state.mapCountry) || C[0];
    const transfers = M.international.transfers.filter((t) => t.targetCountry === sel.id);
    const ready = M.international.readiness.find((r) => r.country === sel.id);
    const map = h('div', { class: 'map', role: 'group', 'aria-label': 'Tile map of European markets' }, C.map((c) => {
      const st = step(c.attractiveness); const [col, row] = pos[c.id];
      return h('button', { type: 'button', class: 'tile' + (st <= 1 ? ' light-ink' : ''), style: `grid-column:${col};grid-row:${row};background:var(${seq[st]})`, 'aria-pressed': String(c.id === sel.id), onclick: () => { state.mapCountry = c.id; render(); },
        onpointermove: (e) => showTip(e, c.name, [['Attractiveness', String(c.attractiveness)], ['Status', c.entry_status], ['Sales capacity', c.capacity.status.replace(/_/g, ' ')]]), onpointerleave: hideTip },
      h('div', { class: 'code' }, c.id), h('div', { class: 'score' }, `${c.attractiveness} · ${c.entry_status}`));
    }));
    return [head('European Market Map', 'Attractiveness from a transparent weighted formula. Fixture indices are synthetic — replace with sourced market data before any entry decision.'),
      h('div', { class: 'grid g2' },
        card('Markets (tile map, approximate geography)', null, map, h('div', { class: 'legend' }, h('span', {}, 'Lower'), seq.map((v) => h('i', { class: 'dot', style: `--c:var(${v});width:16px;height:10px;border-radius:2px` })), h('span', {}, 'Higher attractiveness')), h('div', { class: 'note' }, M.market.method)),
        card(`${sel.name} (${sel.id})`, h('span', { class: 'pill' }, sel.entry_status),
          h('dl', { class: 'kv' }, h('dt', {}, 'Attractiveness'), h('dd', {}, sel.attractiveness), h('dt', {}, 'Currency'), h('dd', {}, sel.currency), h('dt', {}, 'Languages'), h('dd', {}, sel.languages.join(', ')),
            h('dt', {}, 'Sales capacity'), h('dd', {}, `${sel.capacity.status.replace(/_/g, ' ')} · ${num(sel.capacity.sqlLoadPerMonth, 1)} / ${num(sel.capacity.sqlCapacityPerMonth)} SQL per month`),
            sel.performance ? [h('dt', {}, 'Client CAC (media)'), h('dd', {}, eur(sel.performance.clientCac)), h('dt', {}, 'New clients'), h('dd', {}, num(sel.performance.clientCustomers)), h('dt', {}, 'Placements'), h('dd', {}, num(sel.performance.placements))] : null),
          h('h3', { style: 'margin-top:12px' }, 'Score breakdown'), hBars({ rows: sel.attractivenessParts.map((p) => ({ label: `${p.factor.replace(/_/g, ' ')} (×${p.weight})`, value: p.value, metric: 'Index (0–100)' })), max: 100, labelW: 170, W: 480 }),
          ready ? h('div', { class: 'callout', style: 'margin-top:8px' }, ready.recommendation) : null,
          transfers.length ? [h('h3', { style: 'margin-top:12px' }, 'Transferable campaigns'), table([{ label: 'Source', key: 'source_campaign_id' }, { label: 'Score', key: 'score', num: true }, { label: 'Level', render: (r) => badge(`l-${r.level}`, r.level) }, { label: 'Adaptations / blockers', render: (r) => [...r.blockers, ...r.adaptations].join(' ') }], transfers, { maxHeight: 240 })] : null)),
      h('div', { style: 'margin-top:12px' }, card('All markets', null, table([{ label: 'Market', render: (r) => `${r.name} (${r.id})` }, { label: 'Status', key: 'entry_status' }, { label: 'Attractiveness', key: 'attractiveness', num: true }, ...['demand', 'low_competition', 'media_cost_advantage', 'digital_maturity', 'regulatory_ease'].map((f) => ({ label: f.replace(/_/g, ' '), num: true, render: (r) => r.attractivenessParts.find((p) => p.factor === f).value })), { label: 'Client CAC', num: true, render: (r) => (r.performance ? eur(r.performance.clientCac) : '—') }, { label: 'Capacity', render: (r) => r.capacity.status.replace(/_/g, ' ') }], C))),
      h('div', { style: 'margin-top:12px' }, agentPanel('market-agent'))];
  }

  function acquisitionView() {
    const decisions = Object.fromEntries(M.budget.decisions.map((d) => [d.campaign_id, d]));
    const countries = ['ALL', ...new Set(M.acquisition.campaigns.map((c) => c.country))];
    const rows = M.acquisition.campaigns.filter((c) => c.funnel === state.funnel && (state.country === 'ALL' || c.country === state.country));
    const costId = state.funnel === 'client' ? 'cac' : 'cost_per_placement';
    const mix = M.acquisition.channelMix[state.funnel];
    const chName = Object.fromEntries(R.meta ? (D0.channels || []).map((c) => [c.id, c.name]) : []);
    const attr = M.audit.attribution;
    const ob = M.acquisition.outboundLane;
    return [head('Acquisition Performance', 'Every KPI is computed deterministically; a dash means null with a recorded reason (hover the cell for it).', h('div', { class: 'flex' }, seg([['client', 'Client funnel'], ['candidate', 'Candidate funnel']], state.funnel, (v) => { state.funnel = v; render(); }), h('select', { 'aria-label': 'Country', onchange: (e) => { state.country = e.target.value; render(); } }, countries.map((c) => h('option', { value: c, selected: c === state.country }, c === 'ALL' ? 'All countries' : c))))),
      card(`Campaigns · ${state.funnel === 'client' ? 'client acquisition' : 'candidate acquisition'}`, h('span', { class: 'muted small' }, `${rows.length} campaigns · 12 months`), table([
        { label: 'Campaign', render: (r) => h('div', {}, h('b', {}, r.id), h('div', { class: 'muted small' }, r.name)) }, { label: 'Spend', num: true, render: (r) => eur(r.kpis.spend.value) },
        { label: state.funnel === 'client' ? 'Leads' : 'Applicants', num: true, render: (r) => num(r.kpis.leads.value) }, { label: state.funnel === 'client' ? 'Clients' : 'Placements', num: true, render: (r) => num(r.kpis.customers.value) },
        ...['cpm', 'ctr', 'cpc', 'cpl', 'cpql', costId].map((id) => ({ label: id === costId ? (state.funnel === 'client' ? 'CAC' : 'Cost/placement') : id.toUpperCase(), num: true, render: (r) => { const k = r.kpis[id]; return h('span', { title: k && k.reason ? k.reason.explanation : k && k.warning ? k.warning : '' }, fmtKpi(k), k && k.status === 'partial' ? ' *' : ''); } })),
        { label: 'Elasticity', num: true, render: (r) => (isNum(r.curve.elasticity) ? r.curve.elasticity.toFixed(2) : h('span', { title: r.curve.reason ? r.curve.reason.explanation : '' }, '—')) },
        { label: 'Decision', render: (r) => decisionBadge(decisions[r.id].decision) }], rows, { maxHeight: 440 }), h('div', { class: 'note' }, '* partial coverage: computed on complete rows only (e.g. impressions missing for some months).')),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Spend by channel (12 months)', null, hBars({ rows: mix.map((m) => ({ label: chName[m.channel] || m.channel, value: m.spend, metric: 'Spend', extra: [['Share', pct(m.share)], [state.funnel === 'client' ? 'New clients' : 'Placements', num(m.results)]] })), fmt: eurK })),
        state.funnel === 'client' ? card('Revenue attribution by channel', h('span', { class: 'muted small' }, 'observed revenue, 3 models'), table([{ label: 'Channel', render: (r) => chName[r.channel] || r.channel }, { label: 'Last touch', num: true, render: (r) => eurK(r.last_touch) }, { label: 'First touch', num: true, render: (r) => eurK(r.first_touch) }, { label: 'Linear', num: true, render: (r) => eurK(r.linear) }], attr.byChannel), h('div', { class: 'note' }, attr.note))
          : card('Candidate funnel economics', null, h('div', { class: 'callout' }, 'Revenue is earned on client contracts: ROAS and CAC are not applicable to candidate campaigns. The engine judges them on cost per placement against each business unit’s target.'))),
      h('div', { style: 'margin-top:12px' }, card('Outbound lane · powered by RUBICON', h('span', { class: 'pill' }, `${ob.source.repo}@${ob.source.commit}`), ob.error ? h('div', {}, ob.error) : h('div', { class: 'grid g4' },
        h('div', { class: 'stat' }, h('div', { class: 'label' }, 'Accounts imported'), h('div', { class: 'value' }, ob.qualification.imported), h('div', { class: 'foot' }, `${ob.qualification.duplicates} duplicate · ${ob.qualification.validationQueue} to human review`)),
        h('div', { class: 'stat' }, h('div', { class: 'label' }, 'ICP fit rate'), h('div', { class: 'value' }, pct(ob.qualification.icpFitRate.value, 0)), h('div', { class: 'foot' }, ob.qualification.icpFitRate.denominator)),
        h('div', { class: 'stat' }, h('div', { class: 'label' }, 'Actions planned today'), h('div', { class: 'value' }, ob.actions.planned), h('div', { class: 'foot' }, `${ob.actions.promisedFollowUpsPlaced} promised follow-ups · ${ob.actions.escalated} escalated`)),
        h('div', { class: 'stat' }, h('div', { class: 'label' }, 'Enrichment spend'), h('div', { class: 'value' }, eur(ob.enrichment.actualSpendCents / 100)), h('div', { class: 'foot' }, `${ob.enrichment.pendingQuotes} quotes awaiting approval`))),
        h('div', { class: 'note' }, ob.note))),
      h('div', { style: 'margin-top:12px' }, agentPanel('acquisition-agent'))];
  }

  function conversionView() {
    const C = M.conversion, f = C[state.funnel];
    const countries = ['ALL', ...Object.keys(f.byCountry)];
    const stages = state.country === 'ALL' ? f.total : f.byCountry[state.country] || f.total;
    const ramp = ['--seq-3', '--seq-4', '--seq-5', '--seq-6'];
    const max = stages[0].count;
    return [head('Conversion Funnel', 'Lead-month cohorts. Leaks = stages converting below 80% of the company rate with at least 30 entries.', h('div', { class: 'flex' }, seg([['client', 'Client funnel'], ['candidate', 'Candidate funnel']], state.funnel, (v) => { state.funnel = v; state.country = 'ALL'; render(); }), h('select', { 'aria-label': 'Country', onchange: (e) => { state.country = e.target.value; render(); } }, countries.map((c) => h('option', { value: c, selected: c === state.country }, c === 'ALL' ? 'All countries' : c))))),
      h('div', { class: 'grid g3' },
        h('div', { class: 'span2' }, card(`${state.funnel === 'client' ? 'Client' : 'Candidate'} funnel · ${state.country === 'ALL' ? 'all countries' : state.country}`, null,
          stages.map((st, i) => h('div', { class: 'funnel-row' }, h('div', {}, st.stage), h('div', {}, h('div', { class: 'funnel-bar', style: `width:${Math.max(1, (100 * st.count) / max)}%;background:var(${ramp[i]})`, onpointermove: (e) => showTip(e, st.stage, [['Count', num(st.count)], ['From previous', pct(st.rateFromPrevious)], ['Company rate', pct(f.total[i].rateFromPrevious)]]), onpointerleave: hideTip })), h('div', { class: 'num', style: 'text-align:right' }, num(st.count)), h('div', { class: 'muted', style: 'text-align:right' }, i ? pct(st.rateFromPrevious) : ''))),
          tableToggle([{ label: 'Stage', key: 'stage' }, { label: 'Count', num: true, render: (r) => num(r.count) }, { label: 'From previous', num: true, render: (r) => pct(r.rateFromPrevious) }], stages))),
        card('Pipeline & retention', null, h('dl', { class: 'kv' }, h('dt', {}, 'Open opportunities'), h('dd', {}, `${C.pipeline.open} · ${eurK(C.pipeline.openAmount)}`), h('dt', {}, 'Won / lost'), h('dd', {}, `${C.pipeline.won} / ${C.pipeline.lost}`), h('dt', {}, 'Win rate'), h('dd', {}, pct(C.pipeline.winRate)), h('dt', {}, 'Clients acquired'), h('dd', {}, C.retention.customers), h('dt', {}, 'Churned'), h('dd', {}, C.retention.churned), h('dt', {}, 'Active'), h('dd', {}, C.retention.active)),
          h('h3', { style: 'margin-top:12px' }, 'CRM hygiene · RUBICON post-call sync'), C.crmHygiene.summary ? h('dl', { class: 'kv' }, h('dt', {}, 'Notes processed'), h('dd', {}, C.crmHygiene.summary.notes), h('dt', {}, 'Patches proposed'), h('dd', {}, C.crmHygiene.summary.patched), h('dt', {}, 'Contradictions'), h('dd', {}, C.crmHygiene.contradictions), h('dt', {}, 'Writes performed'), h('dd', {}, C.crmHygiene.writesPerformed)) : null)),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Funnel leaks', null, C.leaks.length ? table([{ label: 'Funnel', key: 'funnel' }, { label: 'Country', key: 'country' }, { label: 'Stage', key: 'stage' }, { label: 'Rate', num: true, render: (r) => pct(r.rate) }, { label: 'Company', num: true, render: (r) => pct(r.companyRate) }, { label: 'Gap', num: true, render: (r) => h('span', { class: 'delta-down' }, pct(r.gap)) }], C.leaks) : h('div', { class: 'muted' }, 'No leak detected.')),
        card('Lifecycle definition gaps', null, h('ul', { class: 'list' }, C.lifecycleGaps.map((g) => h('li', {}, g.gap))))),
      h('div', { style: 'margin-top:12px' }, agentPanel('conversion-agent'))];
  }

  // Budget simulator: re-runs the real engine in the browser on the fixture dataset.
  const sim = { client: null, candidate: null, exploration: 10, maxIncrease: 30, reps: { FR: 0, BE: 0, NL: 0, DE: 0 } };
  const basePools = { client: M.budget.allocation.client.budget, candidate: M.budget.allocation.candidate.budget };
  function runSim() {
    const extraReps = Object.fromEntries(Object.entries(sim.reps).filter(([, v]) => v > 0));
    return GOS.modules.budget(D0, {}, { clientBudget: sim.client ?? basePools.client, candidateBudget: sim.candidate ?? basePools.candidate, scale: { explorationShare: sim.exploration / 100, maxIncrease: sim.maxIncrease / 100, extraReps } });
  }
  function budgetView() {
    const t0 = performance.now(); const B = runSim(); const ms = Math.round(performance.now() - t0);
    const slider = (label, value, min, max, stepV, fmt, set) => h('div', { class: 'control' }, h('label', {}, label, h('b', {}, fmt(value))), h('input', { type: 'range', min, max, step: stepV, value, oninput: (e) => { set(Number(e.target.value)); clearTimeout(sim.t); sim.t = setTimeout(render, 120); } }));
    const A = B.allocation[state.funnel];
    const totals = (f) => { const x = B.allocation[f]; return h('div', { class: 'card tight' }, h('h3', {}, f === 'client' ? 'Client acquisition' : 'Candidate acquisition'), h('dl', { class: 'kv' },
      h('dt', {}, 'Monthly budget'), h('dd', {}, eur(x.budget)), h('dt', {}, 'Current spend'), h('dd', {}, eur(x.totals.currentSpend)), h('dt', {}, 'Proposed spend'), h('dd', {}, eur(x.totals.proposedSpend)), h('dt', {}, 'Unallocated'), h('dd', {}, eur(x.unallocated)),
      h('dt', {}, f === 'client' ? 'New clients / month' : 'Placements / month'), h('dd', {}, `${num(x.totals.currentResults, 1)} → ${num(x.totals.proposedResults, 1)}`), h('dt', {}, 'Cost per result'), h('dd', {}, eur(x.totals.projectedCostPerResult)))); };
    const rows = A.rows.slice().sort((a, b) => b.currentMonthly - a.currentMonthly);
    const W = 640, rowH = 26, L = 150, H = rows.length * rowH + 8;
    const mx = niceMax(Math.max(...rows.flatMap((r) => [r.currentMonthly, r.proposedMonthly])));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Current vs proposed monthly budget by campaign' });
    svg.append(s('line', { x1: L, x2: L, y1: 0, y2: H, class: 'baseline' }));
    rows.forEach((r, i) => {
      const yy = i * rowH + 4, sc = (v) => ((W - L - 60) * v) / mx;
      svg.append(s('text', { x: L - 8, y: yy + 13, 'text-anchor': 'end' }, r.campaign_id));
      svg.append(s('rect', { x: L, y: yy, width: Math.max(0, sc(r.currentMonthly)), height: 9, rx: 2, fill: 'var(--axis)' }));
      svg.append(s('rect', { x: L, y: yy + 11, width: Math.max(0, sc(r.proposedMonthly)), height: 9, rx: 2, fill: 'var(--series-1)' }));
      svg.append(s('text', { x: L + Math.max(sc(r.currentMonthly), sc(r.proposedMonthly)) + 6, y: yy + 14 }, `${r.delta >= 0 ? '+' : ''}${eurK(r.delta)}`));
      const hit = s('rect', { x: 0, y: yy - 2, width: W, height: rowH, fill: 'transparent' });
      hit.addEventListener('pointermove', (e) => showTip(e, `${r.campaign_id} · ${r.decision}`, [['Current', eur(r.currentMonthly), css('--axis')], ['Proposed', eur(r.proposedMonthly), css('--series-1')], ['Bounds', `${eur(r.bounds[0])} – ${eur(r.bounds[1])}`], ['Projected results', `${num(r.projectedCurrent.results, 2)} → ${num(r.projectedProposed.results, 2)}`]]));
      hit.addEventListener('pointerleave', hideTip); svg.append(hit);
    });
    const sc = B.scenarios[state.funnel];
    return [head('Budget Simulator', `Re-runs the Scale engine in your browser (${ms} ms). Proposals only — the engine never changes a real budget.`, seg([['client', 'Client funnel'], ['candidate', 'Candidate funnel']], state.funnel, (v) => { state.funnel = v; render(); })),
      card('Assumptions', h('button', { class: 'btn', type: 'button', onclick: () => { Object.assign(sim, { client: null, candidate: null, exploration: 10, maxIncrease: 30, reps: { FR: 0, BE: 0, NL: 0, DE: 0 } }); render(); } }, 'Reset'),
        h('div', { class: 'controls' },
          slider('Client budget / month', sim.client ?? basePools.client, Math.round(basePools.client * 0.5), Math.round(basePools.client * 1.6), 500, eur, (v) => { sim.client = v; }),
          slider('Candidate budget / month', sim.candidate ?? basePools.candidate, Math.round(basePools.candidate * 0.5), Math.round(basePools.candidate * 1.6), 250, eur, (v) => { sim.candidate = v; }),
          slider('Exploration reserve', sim.exploration, 0, 25, 1, (v) => v + '%', (v) => { sim.exploration = v; }),
          slider('Max increase per line', sim.maxIncrease, 0, 100, 5, (v) => '+' + v + '%', (v) => { sim.maxIncrease = v; }),
          ...Object.keys(sim.reps).map((c) => slider(`Extra sales reps · ${c}`, sim.reps[c], 0, 3, 0.5, (v) => v, (v) => { sim.reps[c] = v; })))),
      h('div', { class: 'grid g3', style: 'margin-top:12px' }, totals('client'), totals('candidate'),
        card('Sales capacity after allocation', null, B.allocation.client.capacityAfter ? table([{ label: 'Country', key: 'country' }, { label: 'SQL / month', num: true, render: (r) => num(r.projectedSqlPerMonth, 1) }, { label: 'Capacity', num: true, render: (r) => num(r.capacity) }, { label: 'Utilisation', num: true, render: (r) => (isNum(r.utilization) ? h('span', { class: r.utilization > 0.9 ? 'delta-down' : '' }, pct(r.utilization, 0)) : '—') }], B.allocation.client.capacityAfter) : null)),
      h('div', { class: 'grid g3', style: 'margin-top:12px' },
        h('div', { class: 'span2' }, card('Current vs proposed monthly budget', null, svg, legend([['Current (avg last 3 months)', 'var(--axis)'], ['Proposed', 'var(--series-1)']]), A.notes.map((n) => h('div', { class: 'callout warn', style: 'margin-top:8px' }, n)))),
        card('Scenarios', h('span', { class: 'muted small' }, 'same engine, fixed presets'), table([{ label: 'Scenario', render: (r) => h('div', {}, h('b', {}, r.scenario.replace(/_/g, ' ')), h('div', { class: 'muted small' }, r.label)) }, { label: 'Budget', num: true, render: (r) => eurK(r.monthlyBudget) }, { label: 'Placed', num: true, render: (r) => eurK(r.allocatedSpend) }, { label: 'Results', num: true, render: (r) => num(r.projectedResults, 1) }, { label: '€/result', num: true, render: (r) => eur(r.projectedCostPerResult) }], sc), h('div', { class: 'note' }, A.assumption))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Budget pacing: planned vs actual', null, lineChart({ labels: B.pacing.map((p) => p.month), series: [{ name: 'Planned', color: 'var(--series-7)', values: B.pacing.map((p) => p.planned), dash: true }, { name: 'Actual', color: 'var(--series-1)', values: B.pacing.map((p) => p.actual) }], yFmt: eurK, height: 180 })),
        card('Marketing economics', null, h('dl', { class: 'kv' }, h('dt', {}, 'Media & campaign cost (12 mo)'), h('dd', {}, eur(B.economics.mediaAndCampaignCost)), h('dt', {}, 'Overhead (fees, martech)'), h('dd', {}, eur(B.economics.overhead)), h('dt', {}, 'Overhead share'), h('dd', {}, pct(B.economics.overheadShare))), h('div', { class: 'note' }, B.economics.note), h('div', { class: 'callout', style: 'margin-top:8px' }, B.guarantee))),
      h('div', { style: 'margin-top:12px' }, agentPanel('budget-agent'))];
  }

  function experimentsView() {
    const X = M.experimentation;
    return [head('Experimentation Board', X.method),
      h('div', { class: 'grid g6' }, [['Winners', X.summary.winners, 'v-winner'], ['Running', X.summary.running, 'v-running'], ['Underpowered', X.summary.underpowered, 'v-inconclusive_underpowered'], ['No effect', X.summary.noEffect, 'v-no_effect_detected'], ['Data missing', X.summary.dataMissing, 'v-data_missing'], ['Backlog', X.backlog.length, 'v-not_started']].map(([l, n, c]) => h('div', { class: 'card tight stat' }, h('div', { class: 'label' }, badge(c, l)), h('div', { class: 'value' }, n)))),
      h('div', { style: 'margin-top:12px' }, card('Experiment read-outs', null, table([{ label: 'ID', key: 'id' }, { label: 'Experiment', render: (r) => h('div', {}, h('b', {}, r.name), h('div', { class: 'muted small' }, r.hypothesis)) }, { label: 'Verdict', render: (r) => badge(`v-${r.verdict}`, r.verdict.replace(/_/g, ' ')) },
        { label: 'Control', num: true, render: (r) => (r.test ? pct(r.test.p1, 2) : '—') }, { label: 'Variant', num: true, render: (r) => (r.test ? pct(r.test.p2, 2) : '—') }, { label: 'Rel. lift', num: true, render: (r) => (r.test && isNum(r.test.relativeLift) ? h('span', { class: r.test.relativeLift > 0 ? 'delta-up' : 'delta-down' }, pct(r.test.relativeLift)) : '—') },
        { label: 'p-value', num: true, render: (r) => (r.test ? r.test.pValue.toFixed(4) : '—') }, { label: 'n / required', num: true, render: (r) => (r.test ? `${num(r.test.observedPerArm)} / ${num(r.test.requiredPerArm)}` : '—') }, { label: 'Next step', render: (r) => r.decision || r.explanation }], X.readouts))),
      h('div', { style: 'margin-top:12px' }, card('Hypothesis backlog (from Scale decisions & transfer pilots)', h('span', { class: 'muted small' }, 'ICE = impact × confidence × ease'), table([{ label: 'ID', key: 'id' }, { label: 'Hypothesis', key: 'hypothesis' }, { label: 'Type', render: (r) => r.type.replace(/_/g, ' ') }, { label: 'Success', render: (r) => `${r.metric} ${r.successThreshold}` }, { label: 'Days', key: 'horizonDays', num: true }, { label: 'ICE', key: 'iceScore', num: true }], X.backlog, { maxHeight: 360 }))),
      h('div', { style: 'margin-top:12px' }, agentPanel('experimentation-agent'))];
  }

  function scaleView() {
    const B = M.budget, I = M.international;
    const list = B.decisions.filter((d) => state.decision === 'ALL' || d.decision === state.decision);
    const av = B.averageVsMarginal.filter((r) => r.funnel === state.funnel).sort((a, b) => a.average / a.target - b.average / b.target);
    return [head('Scale Recommendations', 'SCALE · OPTIMIZE · TEST · HOLD · STOP — rule-based, explained, and always subject to approval.', seg([['ALL', 'All'], ...['SCALE', 'OPTIMIZE', 'TEST', 'HOLD', 'STOP'].map((d) => [d, `${d} (${B.decisionCounts[d]})`])], state.decision, (v) => { state.decision = v; render(); })),
      card('Decisions', h('span', { class: 'muted small' }, 'media cost basis; fixed overhead judged at portfolio level'), table([{ label: 'Campaign', render: (r) => h('div', {}, h('b', {}, r.campaign_id), h('div', { class: 'muted small' }, r.name)) }, { label: 'Decision', render: (r) => decisionBadge(r.decision) }, { label: 'Confidence', key: 'confidence' },
        { label: 'Avg cost', num: true, render: (r) => eur(r.evidence.avgCost) }, { label: 'Marginal', num: true, render: (r) => eur(r.evidence.marginalCost) }, { label: 'Target', num: true, render: (r) => eur(r.evidence.target) }, { label: 'Results', num: true, render: (r) => num(r.evidence.customers) },
        { label: 'Why', render: (r) => h('ul', { class: 'list' }, r.reasons.map((x) => h('li', { class: 'small' }, x.text))) }], list, { maxHeight: 520 })),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Average vs marginal cost (relative to target)', seg([['client', 'Client'], ['candidate', 'Candidate']], state.funnel, (v) => { state.funnel = v; render(); }), costDots(av), h('div', { class: 'note' }, 'The gap between the dots is the cost of the next euro versus the average one. Campaigns without a fitted response curve show the average only.')),
        card('Sales capacity (binding constraint for client scaling)', null, table([{ label: 'Country', key: 'country' }, { label: 'Reps', num: true, key: 'salesReps' }, { label: 'SQL load / mo', num: true, render: (r) => num(r.sqlLoadPerMonth, 1) }, { label: 'Capacity / mo', num: true, render: (r) => num(r.sqlCapacityPerMonth) }, { label: 'Utilisation', num: true, render: (r) => pct(r.utilization, 0) }, { label: 'Status', render: (r) => badge(r.status === 'available' ? 'r-low' : r.status === 'constrained' ? 'r-high' : 'r-critical', r.status.replace(/_/g, ' ')) }], B.capacity))),
      h('div', { style: 'margin-top:12px' }, card('International transferability', h('span', { class: 'muted small' }, I.method), table([{ label: 'Source campaign', key: 'source_campaign_id' }, { label: 'Target', key: 'targetCountry' }, { label: 'Score', num: true, key: 'score' }, { label: 'Level', render: (r) => badge(`l-${r.level}`, r.level.replace(/_/g, ' ')) }, { label: 'Required local adaptations', render: (r) => h('ul', { class: 'list' }, [...r.blockers.map((b) => h('li', { class: 'small delta-down' }, b)), ...r.adaptations.map((a) => h('li', { class: 'small' }, a))]) }], I.transfers, { maxHeight: 460 }))),
      h('div', { style: 'margin-top:12px' }, agentPanel('international-agent'))];
  }

  function roadmapView() {
    const rm = M.reporting.roadmap;
    const col = (hz, title) => h('div', {}, h('h2', {}, title), rm.filter((r) => r.horizon === hz).map((r) => h('div', { class: 'rm-item' }, h('div', { class: 't' }, r.title), h('div', { class: 'w' }, r.why), h('div', { class: 'm' }, `Owner: ${r.owner} · KPI: ${r.kpi}`))));
    const ev = M.commsEvents;
    return [head('30/60/90-Day Roadmap', 'Generated from the handover risks, Scale decisions, experiment backlog and transfer pilots. Every STOP/SCALE is a proposal for management approval.'),
      card(null, null, h('div', { class: 'roadmap' }, col('D30', 'Days 1–30 · Secure & stabilise'), col('D60', 'Days 31–60 · Reallocate & test'), col('D90', 'Days 61–90 · Scale & expand'))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' },
        card('Communication & events calendar', null, table([{ label: 'Date', key: 'date' }, { label: 'Type', key: 'type' }, { label: 'Item', key: 'title' }, { label: 'Country', key: 'country' }, { label: 'Preparation', render: (r) => r.prep.join(' · ') }], ev.calendar)),
        card('Completed events · return', null, table([{ label: 'Event', key: 'name' }, { label: 'Cost', num: true, render: (r) => eur(r.cost_eur) }, { label: 'Leads', num: true, render: (r) => num(r.leads) }, { label: '€/lead', num: true, render: (r) => eur(r.costPerLead) }, { label: 'Pipeline / €', num: true, render: (r) => (isNum(r.pipelinePerEuro) ? num(r.pipelinePerEuro, 1) + '×' : '—') }], ev.events.filter((e) => e.status === 'completed')))),
      h('div', { style: 'margin-top:12px' }, agentPanel('comms-events-agent'))];
  }

  const VIEWS = [['overview', 'Executive Overview', overview], ['handover', 'Marketing Handover', handoverView], ['market', 'European Market Map', marketView], ['acquisition', 'Acquisition Performance', acquisitionView], ['conversion', 'Conversion Funnel', conversionView], ['budget', 'Budget Simulator', budgetView], ['experiments', 'Experimentation Board', experimentsView], ['scale', 'Scale Recommendations', scaleView], ['roadmap', '30/60/90-Day Roadmap', roadmapView]];
  const nav = document.getElementById('nav');
  function render() {
    const id = (location.hash || '#overview').slice(1);
    const v = VIEWS.find((x) => x[0] === id) || VIEWS[0];
    nav.replaceChildren(...VIEWS.map(([vid, label], i) => h('a', { href: `#${vid}`, 'aria-current': vid === v[0] ? 'page' : null }, h('span', { class: 'num' }, i + 1), label)));
    const y = window.scrollY;
    main.replaceChildren(...v[2]().flat());
    document.title = `${v[1]} · European Growth OS (simulated data)`;
    if (render.last === v[0]) window.scrollTo(0, y); else { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    render.last = v[0];
  }
  document.getElementById('engine-meta').textContent = `Engine ${R.engineVersion} · ${R.mode} mode · agents ${Object.values(AG).every((a) => a.validation.valid) ? 'validated' : 'INVALID'}`;
  const themeBtn = document.getElementById('theme-toggle');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = (() => { try { return localStorage.getItem('gos-theme'); } catch { return null; } })() || (prefersDark ? 'dark' : 'light');
  themeBtn.addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('gos-theme', t); } catch { /* storage unavailable */ } render(); });
  window.addEventListener('hashchange', render);
  render();
})();
