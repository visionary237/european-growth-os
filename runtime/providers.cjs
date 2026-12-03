/*
 * Runtime: execution modes, provider interfaces, cache, retries, rate limiting, checkpoints.
 *
 *   fixture — synthetic reproducible data, deterministic agents, NO network, NO credentials.
 *   replay  — authorised historical exports (CSV per entity) validated against the data model.
 *   live    — external connectors. NONE is implemented/tested in this V1: they are declared
 *             with their contract and required credentials, and refuse to run.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { validateDataset } = require('../engine/schema.cjs');
const { readCsvDataset } = require('./loaders.cjs');

const ROOT = path.join(__dirname, '..');
const MODES = ['fixture', 'replay', 'live'];

class ConnectorNotReady extends Error { constructor(id, msg) { super(msg); this.code = 'CONNECTOR_NOT_READY'; this.connector = id; } }

// ── Cache (memory + optional disk), keyed by a stable hash of the request ──
function createCache({ dir = null, ttlMs = 24 * 3600e3, now = () => Date.now() } = {}) {
  const mem = new Map();
  const key = (req) => crypto.createHash('sha256').update(typeof req === 'string' ? req : JSON.stringify(req)).digest('hex').slice(0, 32);
  if (dir) fs.mkdirSync(dir, { recursive: true });
  return {
    key,
    get(req) {
      const k = key(req);
      let e = mem.get(k);
      if (!e && dir && fs.existsSync(path.join(dir, `${k}.json`))) { e = JSON.parse(fs.readFileSync(path.join(dir, `${k}.json`), 'utf8')); mem.set(k, e); }
      if (!e) return undefined;
      if (now() - e.at > ttlMs) { mem.delete(k); return undefined; }
      return e.value;
    },
    set(req, value) { const k = key(req), e = { at: now(), value }; mem.set(k, e); if (dir) fs.writeFileSync(path.join(dir, `${k}.json`), JSON.stringify(e)); return value; },
    size: () => mem.size,
  };
}

// ── Retry with exponential backoff (+ deterministic jitter option) ──
async function withRetry(fn, { retries = 3, baseMs = 500, maxMs = 8000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), isRetryable = (e) => !e || e.retryable !== false, jitter = Math.random, onRetry = () => {} } = {}) {
  let attempt = 0;
  for (;;) {
    try { return await fn(attempt); } catch (e) {
      if (attempt >= retries || !isRetryable(e)) throw e;
      const wait = Math.min(maxMs, baseMs * 2 ** attempt) * (0.5 + jitter() / 2);
      onRetry({ attempt: attempt + 1, wait, error: e });
      await sleep(wait); attempt++;
    }
  }
}

// ── Token-bucket rate limiter ──
function createRateLimiter({ ratePerSec = 1, burst = 1, now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let tokens = burst, last = now();
  const refill = () => { const t = now(); tokens = Math.min(burst, tokens + ((t - last) / 1000) * ratePerSec); last = t; };
  return {
    async acquire() { refill(); while (tokens < 1) { await sleep(Math.ceil(((1 - tokens) / ratePerSec) * 1000)); refill(); } tokens -= 1; },
    tryAcquire() { refill(); if (tokens >= 1) { tokens -= 1; return true; } return false; },
  };
}

// ── Checkpoints: one JSON per completed stage, enabling resume after failure ──
function createCheckpointStore({ dir, runId }) {
  const base = path.join(dir, runId);
  fs.mkdirSync(base, { recursive: true });
  return {
    runId, dir: base,
    save(stage, data) { fs.writeFileSync(path.join(base, `${stage}.json`), JSON.stringify({ stage, savedAt: new Date().toISOString(), data })); },
    load(stage) { const f = path.join(base, `${stage}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).data : undefined; },
    list() { return fs.readdirSync(base).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')); },
    loadAll() { return Object.fromEntries(this.list().map((s) => [s, this.load(s)])); },
  };
}

// ── Live connectors: declared, NOT implemented, NOT tested ──
const LIVE_CONNECTORS = {
  google_ads: { entities: ['campaigns', 'performance'], env: ['GOOGLE_ADS_DEVELOPER_TOKEN', 'GOOGLE_ADS_CUSTOMER_ID', 'GOOGLE_OAUTH_REFRESH_TOKEN'], n8nNode: 'Google Ads (official node) or HTTP Request to the Google Ads API' },
  meta_ads: { entities: ['campaigns', 'performance', 'audiences'], env: ['META_ACCESS_TOKEN', 'META_AD_ACCOUNT_ID'], n8nNode: 'HTTP Request (Marketing API insights)' },
  linkedin_ads: { entities: ['campaigns', 'performance', 'audiences'], env: ['LINKEDIN_ACCESS_TOKEN', 'LINKEDIN_AD_ACCOUNT_ID'], n8nNode: 'HTTP Request (Marketing API adAnalytics)' },
  ga4: { entities: ['performance'], env: ['GA4_PROPERTY_ID', 'GOOGLE_SERVICE_ACCOUNT_JSON'], n8nNode: 'Google Analytics node' },
  search_console: { entities: ['performance'], env: ['GSC_SITE_URL', 'GOOGLE_SERVICE_ACCOUNT_JSON'], n8nNode: 'HTTP Request (Search Analytics API)' },
  crm: { entities: ['leads', 'opportunities', 'customers', 'revenue'], env: ['CRM_API_TOKEN'], n8nNode: 'HubSpot / Pipedrive / Notion node depending on the CRM chosen' },
  review_sites: { entities: ['campaigns', 'performance'], env: ['REVIEW_SITE_API_KEY'], n8nNode: 'HTTP Request (provider-specific)' },
  finance: { entities: ['marketingCosts', 'budgets'], env: ['FINANCE_EXPORT_PATH'], n8nNode: 'Read/Write Files from Disk + Spreadsheet File' },
};
function connectorStatus(env = process.env) {
  return Object.entries(LIVE_CONNECTORS).map(([id, c]) => ({ id, ...c, credentialsPresent: c.env.every((k) => !!env[k]), implemented: false, tested: false, status: 'not_implemented' }));
}

// ── AI providers ──
const AI_PROVIDERS = {
  fixture: { id: 'fixture', status: 'operational', network: false, description: 'Deterministic agents from engine/agents.cjs. No LLM call.' },
  anthropic: { id: 'anthropic', status: 'untested', network: true, env: ['ANTHROPIC_API_KEY'], endpoint: 'https://api.anthropic.com/v1/messages', description: 'Messages API adapter. Written to the documented contract; never exercised in this sprint.' },
  openai_compatible: { id: 'openai_compatible', status: 'untested', network: true, env: ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL'], description: 'Any OpenAI-compatible endpoint (e.g. a local model server). Never exercised in this sprint.' },
};

/** Build an AI provider. Live providers use the injected fetch so tests never touch the network. */
function createAiProvider(id, { env = process.env, fetchImpl = globalThis.fetch, cache, limiter, retry = {} } = {}) {
  const def = AI_PROVIDERS[id];
  if (!def) throw new Error(`UNKNOWN_AI_PROVIDER: ${id}`);
  if (id === 'fixture') return { ...def, async generate() { throw new Error('FIXTURE_PROVIDER_HAS_NO_LLM: use engine/agents.runAgent'); } };
  const missing = def.env.filter((k) => !env[k]);
  return {
    ...def, missingEnv: missing,
    async generate({ system, prompt, maxTokens = 2000 }) {
      if (missing.length) throw new ConnectorNotReady(id, `AI provider ${id} not configured: missing ${missing.join(', ')}`);
      const req = id === 'anthropic'
        ? { url: def.endpoint, headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: { model: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: [{ role: 'user', content: prompt }] } }
        : { url: `${env.LLM_BASE_URL.replace(/\/$/, '')}/chat/completions`, headers: { 'content-type': 'application/json', authorization: `Bearer ${env.LLM_API_KEY}` }, body: { model: env.LLM_MODEL, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] } };
      const cached = cache && cache.get(req.body);
      if (cached !== undefined) return cached;
      const text = await withRetry(async () => {
        if (limiter) await limiter.acquire();
        const res = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) });
        if (res.status === 429 || res.status >= 500) { const e = new Error(`HTTP ${res.status}`); e.retryable = true; throw e; }
        if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.retryable = false; throw e; }
        const j = await res.json();
        return id === 'anthropic' ? (j.content || []).map((c) => c.text || '').join('') : j.choices?.[0]?.message?.content ?? '';
      }, retry);
      return cache ? cache.set(req.body, text) : text;
    },
  };
}

// ── Data loading per mode ──
function loadData(mode, { dataDir, fixturePath = path.join(ROOT, 'fixtures/fixture.json'), env = process.env } = {}) {
  if (!MODES.includes(mode)) throw new Error(`UNKNOWN_MODE: ${mode} (expected ${MODES.join('|')})`);
  if (mode === 'fixture') {
    const D = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    return { D, provenance: { mode, source: path.relative(ROOT, fixturePath), simulated: true } };
  }
  if (mode === 'replay') {
    if (!dataDir) throw new Error('REPLAY_REQUIRES_DATA_DIR: pass --data <dir> containing one CSV per entity (see docs/INTEGRATION_PLAN.md)');
    const { D, missing } = readCsvDataset(dataDir);
    const v = validateDataset(D);
    if (!v.valid) { const e = new Error(`REPLAY_DATA_INVALID: ${v.errorCount} error(s); first: ${JSON.stringify(v.errors[0])}`); e.errors = v.errors; throw e; }
    D.meta = { ...(D.meta || {}), simulated: false, disclaimer: 'Replay of authorised historical exports.', asOf: D.meta?.asOf || new Date().toISOString().slice(0, 10) };
    return { D, provenance: { mode, source: dataDir, missingEntities: missing, simulated: false } };
  }
  const status = connectorStatus(env);
  throw new ConnectorNotReady('live', `LIVE_MODE_NOT_AVAILABLE: no live connector is implemented or tested in V1 (${status.map((s) => s.id).join(', ')}). Use fixture or replay. See docs/INTEGRATION_PLAN.md.`);
}

function createRuntime({ mode = 'fixture', outDir = path.join(ROOT, 'outputs', mode), runId = `run-${mode}`, aiProvider = 'fixture', env = process.env, fetchImpl } = {}) {
  if (mode === 'fixture' && aiProvider !== 'fixture') throw new Error('FIXTURE_MODE_FORBIDS_EXTERNAL_AI: fixture mode runs without network or credentials.');
  const cache = createCache({ dir: path.join(outDir, 'cache') });
  const limiter = createRateLimiter({ ratePerSec: Number(env.GOS_AI_RATE_PER_SEC || 0.5), burst: 2 });
  const checkpoints = createCheckpointStore({ dir: path.join(outDir, 'checkpoints'), runId });
  const ai = createAiProvider(aiProvider, { env, fetchImpl, cache, limiter });
  return { mode, outDir, runId, cache, limiter, checkpoints, ai, loadData: (opts = {}) => loadData(mode, { env, ...opts }), status: () => ({ mode, aiProvider: ai.id, aiStatus: ai.status, connectors: connectorStatus(env) }) };
}

module.exports = { MODES, ConnectorNotReady, createCache, withRetry, createRateLimiter, createCheckpointStore, LIVE_CONNECTORS, connectorStatus, AI_PROVIDERS, createAiProvider, loadData, createRuntime };
