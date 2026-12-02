/*
 * Data model — single source of truth for the 15 business entities (+ the
 * monthly performance fact table). JSON Schemas (schemas/) and SQL DDL (sql/)
 * are generated from this file by scripts/build-schemas.cjs.
 *
 * Field spec: [type, required, extra]
 *   type: string | integer | number | boolean | month | date | string[] | object
 *   required: true → must be present AND non-null
 *   extra: { enum, min, max, ref }
 */
'use strict';

const FUNNEL = ['client', 'candidate'];
const DECISIONS = ['SCALE', 'OPTIMIZE', 'TEST', 'HOLD', 'STOP'];

const ENTITIES = {
  countries: { table: 'countries', key: 'id', title: 'Country', fields: {
    id: ['string', true], name: ['string', true], currency: ['string', true], languages: ['string[]', true],
    active: ['boolean', true], entry_status: ['string', true, { enum: ['mature', 'established', 'launch', 'test', 'candidate'] }],
    sales_reps: ['number', true, { min: 0 }], sql_capacity_per_rep_month: ['number', true, { min: 0 }],
    demand_index: ['number', false, { min: 0, max: 100 }], competition_index: ['number', false, { min: 0, max: 100 }],
    cpc_index: ['number', false, { min: 0 }], digital_maturity_index: ['number', false, { min: 0, max: 100 }],
    regulatory_complexity_index: ['number', false, { min: 0, max: 100 }], timezone: ['string', false], indices_note: ['string', false] } },
  businessUnits: { table: 'business_units', key: 'id', title: 'Business unit', fields: {
    id: ['string', true], name: ['string', true], gross_margin_rate: ['number', true, { min: 0, max: 1 }],
    target_cac_eur: ['number', false, { min: 0 }], target_payback_months: ['number', false, { min: 0 }],
    target_cost_per_placement_eur: ['number', false, { min: 0 }], monthly_churn_assumption: ['number', false, { min: 0, max: 1 }], funnels: ['string[]', true] } },
  channels: { table: 'marketing_channels', key: 'id', title: 'Marketing channel', fields: {
    id: ['string', true], name: ['string', true], type: ['string', true, { enum: ['paid', 'owned', 'earned'] }], funnels: ['string[]', true],
    min_test_budget_eur: ['number', true, { min: 0 }], has_impressions: ['boolean', true] } },
  audiences: { table: 'audiences', key: 'id', title: 'Audience', fields: {
    id: ['string', true], name: ['string', true], country: ['string', true, { ref: 'countries' }], funnel: ['string', true, { enum: FUNNEL }],
    channel: ['string', true, { ref: 'channels' }], targeting_type: ['string', true], owner_type: ['string', true, { enum: ['company', 'freelancer', 'agency', 'unknown'] }], documented: ['boolean', true] } },
  campaigns: { table: 'campaigns', key: 'id', title: 'Campaign', fields: {
    id: ['string', true], name: ['string', true], country: ['string', true, { ref: 'countries' }], business_unit: ['string', true, { ref: 'businessUnits' }],
    channel: ['string', true, { ref: 'channels' }], funnel: ['string', true, { enum: FUNNEL }], audience_id: ['string', false, { ref: 'audiences' }],
    start_month: ['month', true], status: ['string', true, { enum: ['active', 'paused', 'ended', 'planned'] }], objective: ['string', true], managed_by: ['string', true] } },
  performance: { table: 'campaign_performance_monthly', key: ['campaign_id', 'month'], title: 'Campaign performance (monthly fact)', fields: {
    campaign_id: ['string', true, { ref: 'campaigns' }], month: ['month', true], country: ['string', true], business_unit: ['string', true], channel: ['string', true],
    funnel: ['string', true, { enum: FUNNEL }], spend_eur: ['number', true, { min: 0 }], impressions: ['integer', false, { min: 0 }], clicks: ['integer', false, { min: 0 }],
    leads: ['integer', true, { min: 0 }], mqls: ['integer', true, { min: 0 }], sqls: ['integer', true, { min: 0 }],
    opportunities: ['integer', false, { min: 0 }], pipeline_eur: ['number', false, { min: 0 }], customers: ['integer', true, { min: 0 }] } },
  leads: { table: 'leads', key: 'id', title: 'Lead', fields: {
    id: ['string', true], created_month: ['month', true], campaign_id: ['string', true, { ref: 'campaigns' }], country: ['string', true], business_unit: ['string', true],
    funnel: ['string', true, { enum: FUNNEL }], touches: ['string[]', true], is_mql: ['boolean', true], is_sql: ['boolean', true], opportunity_id: ['string', false] } },
  opportunities: { table: 'opportunities', key: 'id', title: 'Opportunity', fields: {
    id: ['string', true], lead_id: ['string', true], campaign_id: ['string', true, { ref: 'campaigns' }], country: ['string', true], business_unit: ['string', true],
    created_month: ['month', true], amount_eur: ['number', true, { min: 0 }], stage: ['string', true, { enum: ['open', 'won', 'lost'] }], close_month: ['month', false] } },
  customers: { table: 'customers', key: 'id', title: 'Customer (client account)', fields: {
    id: ['string', true], label: ['string', true], opportunity_id: ['string', true], lead_id: ['string', true], country: ['string', true], business_unit: ['string', true],
    acquired_month: ['month', true], source_campaign_id: ['string', true, { ref: 'campaigns' }], first_touch_campaign_id: ['string', true], touches: ['string[]', true],
    expected_monthly_gross_margin_eur: ['number', false, { min: 0 }], churned_month: ['month', false] } },
  revenue: { table: 'revenue', key: ['customer_id', 'month'], title: 'Revenue (monthly per customer)', fields: {
    customer_id: ['string', true, { ref: 'customers' }], month: ['month', true], country: ['string', true], business_unit: ['string', true],
    revenue_eur: ['number', true, { min: 0 }], gross_margin_eur: ['number', true] } },
  marketingCosts: { table: 'marketing_costs', key: 'id', title: 'Marketing cost', fields: {
    id: ['string', true], month: ['month', true], category: ['string', true, { enum: ['media', 'content', 'tools_and_enrichment', 'freelance_fees', 'martech', 'events', 'agency_fees', 'other'] }],
    campaign_id: ['string', false], country: ['string', false], business_unit: ['string', false], funnel: ['string', false], amount_eur: ['number', true, { min: 0 }], vendor_type: ['string', false] } },
  budgets: { table: 'budget_allocations', key: 'id', title: 'Budget allocation', fields: {
    id: ['string', true], month: ['month', true], campaign_id: ['string', true], country: ['string', true], business_unit: ['string', true], channel: ['string', true],
    funnel: ['string', true, { enum: FUNNEL }], planned_budget_eur: ['number', true, { min: 0 }], forecast_leads: ['number', false, { min: 0 }],
    forecast_customers: ['number', false, { min: 0 }], status: ['string', true, { enum: ['planned', 'approved', 'executed', 'proposal'] }] } },
  experiments: { table: 'experiments', key: 'id', title: 'Experiment', fields: {
    id: ['string', true], name: ['string', true], hypothesis: ['string', true], campaign_id: ['string', false], country: ['string', false], funnel: ['string', false],
    metric: ['string', true], start: ['date', false], end: ['date', false], status: ['string', true, { enum: ['proposed', 'running', 'completed', 'stopped'] }],
    control_n: ['integer', false, { min: 0 }], control_conversions: ['integer', false, { min: 0 }], variant_n: ['integer', false, { min: 0 }], variant_conversions: ['integer', false, { min: 0 }],
    mde_relative: ['number', true, { min: 0 }], owner: ['string', false], note: ['string', false] } },
  growthDecisions: { table: 'growth_decisions', key: 'id', title: 'Growth decision', fields: {
    id: ['string', true], date: ['date', true], decided_by: ['string', true], scope: ['string', true], decision: ['string', true, { enum: DECISIONS }],
    change: ['string', true], rationale: ['string', false], evidence: ['string', false], outcome_reviewed: ['boolean', true] } },
  marketingAssets: { table: 'marketing_assets', key: 'id', title: 'Marketing asset (handover inventory)', fields: {
    id: ['string', true], category: ['string', true, { enum: ['campaign_history', 'ad_accounts', 'asset_ownership', 'analytics', 'search_console', 'crm', 'audiences', 'ad_creatives', 'landing_pages', 'budgets', 'automations', 'documentation', 'freelancer_dependency'] }],
    name: ['string', true], platform: ['string', true], owner_type: ['string', true, { enum: ['company', 'freelancer', 'agency', 'unknown'] }], admin_access_company: ['boolean', true],
    documented: ['boolean', true], last_verified: ['date', false], status: ['string', true, { enum: ['available', 'partial', 'missing'] }], contains_personal_data: ['boolean', true],
    risk_hint: ['string', false], notes: ['string', false] } },
  events: { table: 'events', key: 'id', title: 'Event', fields: {
    id: ['string', true], name: ['string', true], type: ['string', true, { enum: ['trade_fair', 'webinar', 'job_fair', 'roundtable'] }], country: ['string', true], business_unit: ['string', true],
    funnel: ['string', true, { enum: FUNNEL }], date: ['date', true], status: ['string', true, { enum: ['planned', 'completed', 'cancelled'] }], cost_eur: ['number', true, { min: 0 }],
    registrants: ['integer', false], attendees: ['integer', false], leads: ['integer', false], opportunities: ['integer', false], pipeline_eur: ['number', false],
    won_gross_margin_eur: ['number', false], placements: ['integer', false], note: ['string', false] } },
};

const RE_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkValue(type, v) {
  switch (type) {
    case 'string': return typeof v === 'string';
    case 'integer': return Number.isInteger(v);
    case 'number': return typeof v === 'number' && Number.isFinite(v);
    case 'boolean': return typeof v === 'boolean';
    case 'month': return typeof v === 'string' && RE_MONTH.test(v);
    case 'date': return typeof v === 'string' && RE_DATE.test(v);
    case 'string[]': return Array.isArray(v) && v.every((x) => typeof x === 'string');
    case 'object': return v !== null && typeof v === 'object';
    default: return false;
  }
}

/** Validate rows of one entity. Returns { valid, errors[] } — never throws. */
function validateRows(entity, rows, opts = {}) {
  const spec = ENTITIES[entity];
  const errors = [];
  if (!spec) return { valid: false, errors: [{ entity, error: 'unknown_entity' }] };
  if (!Array.isArray(rows)) return { valid: false, errors: [{ entity, error: 'not_an_array' }] };
  const seen = new Set();
  const maxErrors = opts.maxErrors || 50;
  rows.forEach((row, i) => {
    if (errors.length >= maxErrors) return;
    for (const [f, [type, required, extra = {}]] of Object.entries(spec.fields)) {
      const v = row[f];
      if (v === undefined || v === null || v === '') { if (required) errors.push({ entity, row: i, field: f, error: 'required' }); continue; }
      if (!checkValue(type, v)) { errors.push({ entity, row: i, field: f, error: `type_${type}`, value: v }); continue; }
      if (extra.enum && !extra.enum.includes(v)) errors.push({ entity, row: i, field: f, error: 'enum', value: v });
      if (typeof v === 'number' && extra.min !== undefined && v < extra.min) errors.push({ entity, row: i, field: f, error: 'min', value: v });
      if (typeof v === 'number' && extra.max !== undefined && v > extra.max) errors.push({ entity, row: i, field: f, error: 'max', value: v });
    }
    const key = Array.isArray(spec.key) ? spec.key.map((k) => row[k]).join('|') : row[spec.key];
    if (seen.has(key)) errors.push({ entity, row: i, error: 'duplicate_key', value: key });
    seen.add(key);
  });
  return { valid: errors.length === 0, errors };
}

/** Validate a full dataset, including referential integrity for declared refs. */
function validateDataset(data) {
  const errors = [];
  for (const entity of Object.keys(ENTITIES)) {
    if (data[entity] === undefined) continue;
    errors.push(...validateRows(entity, data[entity]).errors);
  }
  for (const [entity, spec] of Object.entries(ENTITIES)) {
    for (const [f, [, , extra = {}]] of Object.entries(spec.fields)) {
      if (!extra.ref || !data[entity] || !data[extra.ref]) continue;
      const ids = new Set(data[extra.ref].map((x) => x.id));
      data[entity].forEach((row, i) => { if (row[f] != null && !ids.has(row[f])) errors.push({ entity, row: i, field: f, error: 'broken_reference', value: row[f], ref: extra.ref }); });
    }
  }
  return { valid: errors.length === 0, errors: errors.slice(0, 200), errorCount: errors.length };
}

module.exports = { ENTITIES, FUNNEL, DECISIONS, validateRows, validateDataset, checkValue };
