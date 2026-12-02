/* Statistics — deterministic, dependency-free. */
'use strict';
const { isNum, round } = require('./util.cjs');

/**
 * Fit y = a · x^b by OLS on ln y = ln a + b ln x.
 * Returns { ok:true, a, b, r2, n } or { ok:false, code, explanation }.
 */
function fitPower(points, opts = {}) {
  const minPoints = opts.minPoints ?? 4;
  const pts = points.filter((p) => isNum(p.x) && isNum(p.y) && p.x > 0 && p.y > 0);
  if (pts.length < minPoints) return { ok: false, n: pts.length, code: 'insufficient_points', explanation: `Response curve needs at least ${minPoints} months with spend > 0 and volume > 0 (found ${pts.length}).` };
  const lx = pts.map((p) => Math.log(p.x)), ly = pts.map((p) => Math.log(p.y));
  const n = pts.length, mx = lx.reduce((a, b) => a + b, 0) / n, my = ly.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxx += (lx[i] - mx) ** 2; sxy += (lx[i] - mx) * (ly[i] - my); syy += (ly[i] - my) ** 2; }
  const spread = Math.sqrt(sxx / n);
  if (spread < (opts.minLogSpread ?? 0.08)) return { ok: false, n, code: 'no_spend_variation', explanation: 'Spend barely varied over the period, so the response to additional spend cannot be estimated (flat-budget channel).' };
  const b = sxy / sxx, a = Math.exp(my - b * mx);
  if (b <= 0) return { ok: false, n, b: round(b, 4), code: 'non_positive_elasticity', explanation: `Volume did not rise with spend over the period (fitted elasticity ${round(b, 3)}): the marginal cost of the next euro is unbounded. Treat as saturated.` };
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { ok: true, a, b: round(b, 4), r2: round(r2, 3), n };
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26, |error| < 1.5e-7). */
function normCdf(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Two-proportion z-test (pooled), two-sided. */
function twoProportionTest(c1, n1, c2, n2) {
  if (![c1, n1, c2, n2].every(isNum)) return { ok: false, code: 'missing_counts', explanation: 'Control or variant counts are missing; significance cannot be computed.' };
  if (n1 <= 0 || n2 <= 0) return { ok: false, code: 'empty_group', explanation: 'A test group has zero observations.' };
  if (c1 > n1 || c2 > n2) return { ok: false, code: 'invalid_counts', explanation: 'Conversions exceed observations.' };
  const p1 = c1 / n1, p2 = c2 / n2, p = (c1 + c2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (se === 0) return { ok: false, code: 'zero_variance', explanation: 'Both groups have identical 0% or 100% rates.' };
  const z = (p2 - p1) / se;
  const pValue = 2 * (1 - normCdf(Math.abs(z)));
  const seU = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  return { ok: true, p1: round(p1, 4), p2: round(p2, 4), absoluteLift: round(p2 - p1, 4), relativeLift: p1 > 0 ? round((p2 - p1) / p1, 4) : null, z: round(z, 3), pValue: round(pValue, 4), ci95: [round(p2 - p1 - 1.96 * seU, 4), round(p2 - p1 + 1.96 * seU, 4)] };
}

/** Sample size per arm for a two-proportion test (alpha 0.05 two-sided, power 0.8). */
function sampleSizePerArm(baseline, mdeRelative, zAlpha = 1.96, zBeta = 0.8416) {
  if (!isNum(baseline) || !isNum(mdeRelative) || baseline <= 0 || baseline >= 1 || mdeRelative <= 0) return null;
  const p1 = baseline, p2 = Math.min(0.9999, baseline * (1 + mdeRelative)), pBar = (p1 + p2) / 2;
  const num = (zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) + zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2;
  return Math.ceil(num / (p2 - p1) ** 2);
}

module.exports = { fitPower, normCdf, twoProportionTest, sampleSizePerArm };
