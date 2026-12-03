/*
 * Bridge to RUBICON (vendor/rubicon, MIT, pinned at rubicon-gtm-engine@fb96b0d).
 * Growth OS does not reimplement outbound qualification, rep allocation or
 * post-call sync: it calls RUBICON and maps the results into its own vocabulary.
 */
'use strict';
const RUBICON = require('../vendor/rubicon/rubicon.cjs');
const demoConfig = require('../vendor/rubicon/config.demo.json');
const demoData = require('../vendor/rubicon/data.demo-small.json');
const { clone } = require('./util.cjs');

const SOURCE = { repo: 'visionary237/rubicon-gtm-engine', commit: 'fb96b0d', engineVersion: RUBICON.ENGINE_VERSION, license: 'MIT' };

/** Outbound lane: RUBICON daily run (qualification → NBA → allocation → roadmap). */
function outboundLane(input) {
  const inp = input || { config: clone(demoConfig), data: clone(demoData) };
  const o = RUBICON.runDaily(inp);
  return {
    source: SOURCE, workspace: o.workspace, mode: o.mode, date: o.date,
    qualification: { imported: o.metrics.importedAccounts, duplicates: o.metrics.duplicateAccounts, icpFitRate: o.metrics.icpFitRate, validationQueue: o.metrics.validationQueue, contactCoverage: o.metrics.contactCoverage },
    actions: { planned: o.metrics.plannedActions, promisedFollowUpsPlaced: o.metrics.promisedFollowUpsPlaced, escalated: o.metrics.promisedFollowUpsEscalated, byRep: o.repLoad },
    enrichment: { pendingQuotes: o.quotes.length, pendingQuoteMaxCents: o.metrics.pendingQuoteMaxCents, actualSpendCents: o.metrics.actualSpendCents },
    guarantees: o.guarantees,
    note: 'Real RUBICON engine run on its own reference demo workspace ("Northbay", fictional, FR facility services) — kept as shipped by RUBICON, distinct from the QUORVELL case-study data. Process metrics only; no RUBICON conversion performance has been measured.',
  };
}

/** CRM lifecycle hygiene: RUBICON post-call sync (proposals only, zero writes). */
function postCallLane(input) {
  const inp = input || { config: clone(demoConfig), data: clone(demoData) };
  const p = RUBICON.postCallSync(inp);
  return { source: SOURCE, summary: p.summary, writesPerformed: p.writesPerformed, requiresAuthorization: p.requiresAuthorization, crmOperationsProposed: p.crmOps.length, validationQueue: p.validationQueue.length, contradictions: p.contradictions.length };
}

module.exports = { outboundLane, postCallLane, SOURCE };
