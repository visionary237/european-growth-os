/* French UI layer. The engine, API, reports and tests stay in English; every text node,
 * title and aria-label rendered by the UI goes through tr(). Variable parts (numbers,
 * IDs, dates) are extracted as tokens, the sentence template is translated, then the
 * tokens are put back — numbers converted to French formatting (1 234,5 €, 12,4 %). */
(function () {
  'use strict';
  const NB = ' '; // narrow no-break space (French thousands separator)
  const TOK = /(?:v\d+(?:\.\d+)+)|(?:\b[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b)|(?:\b\d{4}-\d{2}(?:-\d{2})?\b)|(?:[−-]?€?\d(?:[\d  ,.]*\d)?(?: ?%| ?k€| ?M€| ?€|×|k\b|M\b)?)/g;
  const isId = (t) => /^v\d/.test(t) || /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/.test(t) || /^\d{4}-\d{2}(-\d{2})?$/.test(t);
  const group = (intStr) => intStr.replace(/\B(?=(\d{3})+(?!\d))/g, NB);

  function frNum(tok) {
    if (isId(tok)) return tok;
    let t = tok, sign = '';
    if (/^[−-]/.test(t)) { sign = '−'; t = t.slice(1); }
    let euro = false, suffix = '';
    if (t.startsWith('€')) { euro = true; t = t.slice(1); }
    const m = t.match(/^([\d  ,.]+)(.*)$/); if (!m) return tok;
    let body = m[1]; suffix = m[2];
    if (/[  ]/.test(body) || (!body.includes('.') && /,\d{1,2}$/.test(body))) return tok; // already French
    let int, dec = null;
    if (body.includes('.')) { const [a, b] = body.replace(/,/g, '').split('.'); int = a; dec = b; }
    else if (/^\d{1,3}(,\d{3})+$/.test(body)) int = body.replace(/,/g, '');
    else if (/^\d+$/.test(body)) int = body;
    else return tok;
    let out = group(int) + (dec ? ',' + dec : '');
    if (euro) { if (suffix === 'M' || suffix === 'k') { out += `${NB}${suffix}€`; suffix = ''; } else out += `${NB}€`; }
    if (suffix === '%') suffix = `${NB}%`;
    return sign + out + suffix;
  }

  const DICT = window.GOS_FR || {};
  const record = /i18n-record/.test(location.search) ? new Map() : null;
  const cache = new Map();

  const TECH = /^[A-Za-z0-9_.\-\[\]=/@]+$/;
  const fill = (fr, tokens) => fr.replace(/\{(\d+)\}/g, (_, i) => frNum(tokens[Number(i)] ?? ''));
  const fallback = (str) => str.replace(TOK, (m) => (isId(m) ? m : frNum(m)));

  function lookup(str) {
    const tokens = [];
    const tpl = str.replace(TOK, (m) => { tokens.push(m); return `{${tokens.length - 1}}`; });
    const fr = DICT[tpl];
    return fr === undefined ? { tpl, hit: false } : { hit: true, out: fill(fr, tokens) };
  }

  /** Exact template first; otherwise decompose (" · " lists, sentences, "Label: text"), then fall back to English. */
  function trCore(str, depth) {
    if (!/[A-Za-z]/.test(str)) return str;
    if (TECH.test(str) && /[._\-\[/]/.test(str)) return str; // ids, file names, evidence paths
    const lead = str.match(/^\s*/)[0], trail = str.match(/\s*$/)[0];
    const core = str.trim();
    const r = lookup(core);
    if (r.hit) return lead + r.out + trail;
    if (depth < 4) {
      if (core.includes(' · ')) return lead + core.split(' · ').map((x) => trCore(x, depth + 1)).join(' · ') + trail;
      const sentences = core.split(/(?<=[.!?])\s+(?=[A-Z\[(])/);
      if (sentences.length > 1) return lead + sentences.map((x) => trCore(x, depth + 1)).join(' ') + trail;
      const c = core.match(/^([^:]{1,70}):\s+(.+)$/);
      if (c && !/^https?$/.test(c[1])) return lead + trCore(c[1].replace(/\s+$/, ''), depth + 1) + '\u00a0: ' + trCore(c[2], depth + 1) + trail;
      const arrow = core.split(' → ');
      if (arrow.length > 1) return lead + arrow.map((x) => trCore(x, depth + 1)).join(' → ') + trail;
    }
    if (record && !record.has(r.tpl)) record.set(r.tpl, core);
    return lead + fallback(core) + trail;
  }

  // Business labels for campaign codes (FR-GS-CORE-SL → « Search · RH Core · FR (démos) »). Display only.
  const CH = { google_search: 'Search', linkedin_ads: 'LinkedIn', meta_ads: 'Meta', seo: 'SEO', outbound: 'Outbound', review_sites: 'Sites d’avis' };
  const BU = { core: 'RH Core', pay: 'Paie', multi: 'Multi' };
  let LABELS = null;
  const CAMP = /\b(?:FR|BE|NL|DE|ES|IT|PL)-(?:GS|LI|META|SEO|OUT|RV)-[A-Z]+-S[LS]\b/g;
  function relabel(str) {
    if (!LABELS) {
      const F = window.GOS_FIXTURE; if (!F) return str;
      LABELS = Object.fromEntries((F.campaigns || []).map((c) => [c.id, `${CH[c.channel] || c.channel} · ${BU[c.business_unit] || c.business_unit} · ${c.country}${c.funnel === 'client' ? '' : ' · essais'}`]));
    }
    return str.replace(CAMP, (m) => LABELS[m] || m);
  }

  function tr(str) {
    if (typeof str !== 'string' || !/[A-Za-z]/.test(str)) return str;
    if (cache.has(str)) return cache.get(str);
    let out = trCore(str, 0);
    if (!(TECH.test(str) && /[._\[/]/.test(str))) out = relabel(out);
    cache.set(str, out);
    return out;
  }

  window.GOS_I18N = { lang: 'fr', tr, frNum, record, missing: () => (record ? Object.fromEntries(record) : {}) };
})();
