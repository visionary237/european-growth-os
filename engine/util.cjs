/* Shared helpers — pure, no I/O, n8n-sandbox compatible. */
'use strict';

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const round = (x, d = 2) => (isNum(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
const sum = (arr, f = (x) => x) => arr.reduce((n, x) => { const v = f(x); return isNum(v) ? n + v : n; }, 0);
const mean = (arr) => (arr.length ? sum(arr) / arr.length : null);
const groupBy = (arr, f) => arr.reduce((m, x) => { const k = typeof f === 'function' ? f(x) : x[f]; (m[k] = m[k] || []).push(x); return m; }, {});
const uniq = (arr) => [...new Set(arr)];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const byId = (arr) => Object.fromEntries((arr || []).map((x) => [x.id, x]));
const clone = (x) => JSON.parse(JSON.stringify(x)); // structuredClone is unavailable in the n8n sandbox

/**
 * KPI result envelope. Every KPI is either a finite number with its formula and
 * inputs, or null with a machine-readable code and a human explanation.
 */
function kpi(id, label, unit, formula, value, inputs, extra = {}) {
  return { id, label, unit, formula, value: isNum(value) ? value : null, status: isNum(value) ? (extra.coverage !== undefined && extra.coverage < 1 ? 'partial' : 'ok') : 'null', inputs, ...extra };
}
function nullKpi(id, label, unit, formula, code, explanation, inputs = {}) {
  return { id, label, unit, formula, value: null, status: 'null', reason: { code, explanation }, inputs };
}
/** Safe ratio: null + reason when the denominator is 0/absent or the numerator is absent. */
function ratio(id, label, unit, formula, num, den, opts = {}) {
  const scale = opts.scale ?? 1, digits = opts.digits ?? 2;
  const inputs = { numerator: num, denominator: den, ...(opts.inputs || {}) };
  if (!isNum(num)) return nullKpi(id, label, unit, formula, 'missing_numerator', opts.missingNumerator || 'Numerator data is absent.', inputs);
  if (!isNum(den)) return nullKpi(id, label, unit, formula, 'missing_denominator', opts.missingDenominator || 'Denominator data is absent.', inputs);
  if (den === 0) return nullKpi(id, label, unit, formula, 'division_by_zero', opts.zeroDenominator || 'Denominator is zero: the ratio is undefined.', inputs);
  const out = kpi(id, label, unit, formula, round((num / den) * scale, digits), inputs, opts.extra || {});
  if (opts.warning) out.warning = opts.warning;
  return out;
}

module.exports = { isNum, round, sum, mean, groupBy, uniq, clamp, byId, clone, kpi, nullKpi, ratio };
