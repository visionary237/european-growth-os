/* Module 7 — Experimentation Engine: read-outs with explicit statistics + a backlog derived from the Scale engine. */
'use strict';
const { round } = require('./util.cjs');
const { twoProportionTest, sampleSizePerArm } = require('./stats.cjs');

const ALPHA = 0.05;

function readout(e) {
  const base = { id: e.id, name: e.name, hypothesis: e.hypothesis, campaign_id: e.campaign_id, country: e.country, funnel: e.funnel, metric: e.metric, status: e.status, start: e.start, end: e.end, owner: e.owner };
  if (e.status === 'proposed') return { ...base, verdict: 'not_started', explanation: 'Proposed, not running.' };
  const t = twoProportionTest(e.control_conversions, e.control_n, e.variant_conversions, e.variant_n);
  if (!t.ok) return { ...base, verdict: 'data_missing', explanation: t.explanation, decision: 'Recover the data or re-run.', test: null };
  const required = sampleSizePerArm(t.p1, e.mde_relative);
  const n = Math.min(e.control_n, e.variant_n);
  const powered = required !== null && n >= required;
  let verdict, explanation;
  if (t.pValue < ALPHA) {
    verdict = t.absoluteLift > 0 ? 'winner' : 'loser';
    explanation = `Variant ${t.absoluteLift > 0 ? 'beats' : 'underperforms'} control: ${round(t.p2 * 100, 2)}% vs ${round(t.p1 * 100, 2)}% (p = ${t.pValue}).`;
  } else if (e.status === 'running') { verdict = 'running'; explanation = `Running: ${n}/${required} observations per arm for a ${e.mde_relative * 100}% relative MDE.`; }
  else if (!powered) { verdict = 'inconclusive_underpowered'; explanation = `No significant difference, but only ${n} of ${required} observations per arm were collected: the test could not detect a ${e.mde_relative * 100}% lift.`; }
  else { verdict = 'no_effect_detected'; explanation = `Adequately powered (${n} ≥ ${required} per arm) and no significant difference (p = ${t.pValue}).`; }
  const decision = verdict === 'winner' ? 'Roll out variant, then monitor 4 weeks.' : verdict === 'loser' ? 'Keep control; document the learning.' : verdict === 'running' ? 'Do not peek-and-stop; wait for the planned sample.' : verdict === 'inconclusive_underpowered' ? 'Re-run with the required sample or accept uncertainty.' : verdict === 'no_effect_detected' ? 'Keep the cheaper/simpler option.' : 'Recover the data or re-run.';
  return { ...base, verdict, explanation, decision, test: { ...t, requiredPerArm: required, observedPerArm: n, powered, alpha: ALPHA } };
}

/** Backlog: one testable hypothesis per OPTIMIZE/TEST decision and per transfer pilot. */
function backlog(decisions, transfers = []) {
  const out = [];
  for (const d of decisions) {
    if (d.decision === 'OPTIMIZE') out.push({ source: d.campaign_id, type: 'efficiency', hypothesis: d.reasons.some((r) => r.code.startsWith('marginal') || r.code.startsWith('saturated')) ? `Refreshing audience/creative on ${d.campaign_id} lowers marginal cost without reducing volume.` : `Improving landing conversion on ${d.campaign_id} brings average cost under target.`, metric: d.funnel === 'client' ? 'cac' : 'cost_per_placement', successThreshold: `≤ €${d.evidence.target}`, horizonDays: 42, impact: d.evidence.currentMonthlySpend > 5000 ? 3 : 2, confidence: d.confidence === 'high' ? 3 : 2, ease: 2 });
    if (d.decision === 'TEST') out.push({ source: d.campaign_id, type: d.reasons.some((r) => r.code === 'no_spend_variation') ? 'spend_step_test' : 'sample_completion', hypothesis: d.reasons.some((r) => r.code === 'no_spend_variation') ? `A controlled +20% spend step on ${d.campaign_id} reveals a marginal cost within target.` : `${d.campaign_id} reaches the minimum sample with average cost within target.`, metric: d.funnel === 'client' ? 'marginal_cac' : 'cost_per_placement', successThreshold: `≤ €${d.evidence.target}`, horizonDays: 60, impact: 2, confidence: 1, ease: 3 });
  }
  for (const t of transfers.filter((x) => x.level === 'pilot').slice(0, 3)) out.push({ source: t.source_campaign_id, type: 'market_transfer_pilot', hypothesis: `${t.source_campaign_id} transferred to ${t.targetCountry} (with listed adaptations) reaches CAC within target in 90 days.`, metric: 'cac', successThreshold: 'target CAC of the business unit', horizonDays: 90, impact: 3, confidence: 1, ease: 1 });
  return out.map((x, i) => ({ id: `HYP-${String(i + 1).padStart(2, '0')}`, ...x, iceScore: x.impact * x.confidence * x.ease, status: 'proposal_requires_approval' })).sort((a, b) => b.iceScore - a.iceScore);
}

function run(D, scaleOut) {
  const readouts = (D.experiments || []).map(readout);
  const count = (v) => readouts.filter((r) => r.verdict === v).length;
  return { readouts, backlog: backlog(scaleOut ? scaleOut.decisions : [], scaleOut ? scaleOut.transfers || [] : []), summary: { total: readouts.length, winners: count('winner'), losers: count('loser'), running: count('running'), underpowered: count('inconclusive_underpowered'), noEffect: count('no_effect_detected'), dataMissing: count('data_missing') }, method: 'Two-sided two-proportion z-test, α = 0.05, power 0.8 for the required sample.' };
}

module.exports = { run, readout, backlog, ALPHA };
