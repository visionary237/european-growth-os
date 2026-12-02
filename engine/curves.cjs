/*
 * Response curves: average vs marginal economics.
 *
 * Model (stated assumption, not a validated result): monthly volume = a · spend^b,
 * fitted on the slice's own monthly history. b < 1 means diminishing returns.
 * Marginal cost per lead at spend x = 1 / (a · b · x^(b-1)).
 * Marginal CAC = marginal CPL / observed lead→customer rate (assumes funnel rates
 * stay constant at the margin — flagged in every output).
 */
'use strict';
const { isNum, round, sum } = require('./util.cjs');
const { fitPower } = require('./stats.cjs');

const ASSUMPTION = 'Power-law response fitted on monthly spend vs leads; marginal CAC assumes lead→customer conversion is unchanged at the margin.';

function responseCurve(rows, opts = {}) {
  const sorted = [...rows].sort((a, b) => (a.month < b.month ? -1 : 1));
  const fit = fitPower(sorted.map((r) => ({ x: r.spend_eur, y: r.leads })), opts);
  const recent = sorted.slice(-3);
  const currentSpend = recent.length ? sum(recent, (r) => r.spend_eur) / recent.length : null;
  const spend = sum(sorted, (r) => r.spend_eur), leads = sum(sorted, (r) => r.leads), customers = sum(sorted, (r) => r.customers);
  const leadToCustomer = leads > 0 ? customers / leads : null;
  const avgCpl = leads > 0 ? spend / leads : null;
  const avgCac = customers > 0 ? spend / customers : null;
  const base = { months: sorted.length, currentMonthlySpend: round(currentSpend, 0), averageCpl: round(avgCpl), averageCac: round(avgCac), leadToCustomer: round(leadToCustomer, 4), assumption: ASSUMPTION };
  const recentLeads = recent.length ? sum(recent, (r) => r.leads) / recent.length : null;
  base.recentMonthlyLeads = round(recentLeads, 1);
  if (!fit.ok) return { ...base, ok: false, reason: { code: fit.code, explanation: fit.explanation }, marginalCpl: null, marginalCac: null, elasticity: fit.b ?? null };
  const marginalCplAt = (x) => (x > 0 ? 1 / (fit.a * fit.b * Math.pow(x, fit.b - 1)) : null);
  const mCpl = marginalCplAt(currentSpend);
  let marginalCac = null, mcReason = null;
  if (!isNum(leadToCustomer) || leadToCustomer === 0) mcReason = { code: 'no_customers', explanation: 'No customer observed in this slice: marginal CAC cannot be derived from marginal CPL.' };
  else marginalCac = round(mCpl / leadToCustomer);
  return { ...base, ok: true, a: fit.a, elasticity: fit.b, r2: fit.r2, n: fit.n, marginalCpl: round(mCpl), marginalCac, ...(mcReason ? { reason: mcReason } : {}) };
}

/** Predicted monthly leads at a given spend (null if curve unavailable). */
function predictLeads(curve, spend) {
  if (spend === 0) return 0;
  if (!curve || !isNum(spend) || spend < 0) return null;
  if (curve.ok) return curve.a * Math.pow(spend, curve.elasticity);
  // No curve: only an unchanged budget can be projected, from the recent observed average.
  if (isNum(curve.currentMonthlySpend) && curve.currentMonthlySpend > 0 && isNum(curve.recentMonthlyLeads)) {
    if (Math.abs(spend - curve.currentMonthlySpend) < 1) return curve.recentMonthlyLeads;
    // Budget cut without a curve: conservative linear assumption (volume falls proportionally).
    if (spend < curve.currentMonthlySpend) return curve.recentMonthlyLeads * (spend / curve.currentMonthlySpend);
  }
  return null; // an increase cannot be projected without a response curve
}

module.exports = { responseCurve, predictLeads, ASSUMPTION };
