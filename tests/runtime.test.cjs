'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('../runtime/providers.cjs');

const ROOT = path.join(__dirname, '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gos-'));

test('fixture mode: full run with network disabled (fetch throws) and no credentials', () => {
  const out = tmp();
  const preload = path.join(out, 'no-network.cjs');
  fs.writeFileSync(preload, "globalThis.fetch = () => { throw new Error('NETWORK_FORBIDDEN'); }; const net = require('node:net'); net.connect = net.createConnection = () => { throw new Error('NETWORK_FORBIDDEN'); };");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/KEY|TOKEN|SECRET/i.test(k)));
  const stdout = execFileSync(process.execPath, ['-r', preload, path.join(ROOT, 'runtime/cli.cjs'), 'run', '--mode', 'fixture', '--out', out], { env, encoding: 'utf8' });
  assert.match(stdout, /invalidAgents=0/);
  const report = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
  assert.equal(report.provenance.simulated, true);
  assert.equal(report.runtime.aiProvider, 'fixture');
  assert.equal(Object.keys(report.modules).length, 10);
});

test('fixture mode refuses an external AI provider', () => {
  assert.throws(() => P.createRuntime({ mode: 'fixture', aiProvider: 'anthropic', outDir: tmp() }), /FIXTURE_MODE_FORBIDS_EXTERNAL_AI/);
});

test('replay mode: valid CSV exports load; invalid exports are rejected with errors', () => {
  const { D, provenance } = P.loadData('replay', { dataDir: path.join(ROOT, 'fixtures/csv') });
  assert.equal(D.campaigns.length, 22);
  assert.equal(provenance.simulated, false);
  const bad = tmp();
  for (const f of fs.readdirSync(path.join(ROOT, 'fixtures/csv'))) fs.copyFileSync(path.join(ROOT, 'fixtures/csv', f), path.join(bad, f));
  fs.writeFileSync(path.join(bad, 'campaigns.csv'), fs.readFileSync(path.join(bad, 'campaigns.csv'), 'utf8').replace(',client,', ',prospects,'));
  assert.throws(() => P.loadData('replay', { dataDir: bad }), /REPLAY_DATA_INVALID/);
  assert.throws(() => P.loadData('replay', {}), /REPLAY_REQUIRES_DATA_DIR/);
});

test('live mode refuses to run and never claims a connector is operational', () => {
  assert.throws(() => P.loadData('live', {}), (e) => e.code === 'CONNECTOR_NOT_READY');
  const status = P.connectorStatus({});
  assert.ok(status.length >= 7);
  assert.ok(status.every((s) => s.implemented === false && s.tested === false && s.status === 'not_implemented'));
  assert.equal(P.AI_PROVIDERS.anthropic.status, 'untested');
});

test('retry: exponential backoff on retryable errors, immediate failure otherwise', async () => {
  const waits = [];
  let n = 0;
  const v = await P.withRetry(async () => { if (n++ < 2) { const e = new Error('503'); e.retryable = true; throw e; } return 'ok'; }, { baseMs: 100, sleep: async (ms) => waits.push(ms), jitter: () => 1 });
  assert.equal(v, 'ok');
  assert.deepEqual(waits, [100, 200]);
  let m = 0;
  await assert.rejects(P.withRetry(async () => { m++; const e = new Error('400'); e.retryable = false; throw e; }, { sleep: async () => {} }), /400/);
  assert.equal(m, 1);
});

test('rate limiter: token bucket waits when empty', async () => {
  let t = 0; const slept = [];
  const rl = P.createRateLimiter({ ratePerSec: 2, burst: 2, now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; } });
  await rl.acquire(); await rl.acquire(); await rl.acquire();
  assert.deepEqual(slept, [500]);
  assert.equal(rl.tryAcquire(), false);
});

test('cache: hit within TTL, miss after; persisted to disk', () => {
  let t = 0; const dir = tmp();
  const c = P.createCache({ dir, ttlMs: 1000, now: () => t });
  c.set({ q: 1 }, 'A');
  assert.equal(c.get({ q: 1 }), 'A');
  assert.equal(P.createCache({ dir, ttlMs: 1000, now: () => t }).get({ q: 1 }), 'A');
  t = 2000;
  assert.equal(c.get({ q: 1 }), undefined);
});

test('checkpoints: save/load/list and CLI --resume skips completed stages', () => {
  const s = P.createCheckpointStore({ dir: tmp(), runId: 'r1' });
  s.save('audit', { x: 1 });
  assert.deepEqual(s.load('audit'), { x: 1 });
  assert.deepEqual(s.list(), ['audit']);
  const out = tmp();
  execFileSync(process.execPath, [path.join(ROOT, 'runtime/cli.cjs'), 'run', '--out', out], { encoding: 'utf8' });
  const second = execFileSync(process.execPath, [path.join(ROOT, 'runtime/cli.cjs'), 'run', '--out', out, '--resume'], { encoding: 'utf8' });
  assert.match(second, /resumed=10/);
});

test('AI provider (untested adapter) uses injected fetch, retries 429, caches responses', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; if (calls === 1) return { status: 429, ok: false }; return { status: 200, ok: true, json: async () => ({ content: [{ text: '{"ok":true}' }] }) }; };
  const cache = P.createCache({});
  const ai = P.createAiProvider('anthropic', { env: { ANTHROPIC_API_KEY: 'test' }, fetchImpl, cache, retry: { sleep: async () => {}, baseMs: 1 } });
  assert.equal(await ai.generate({ system: 's', prompt: 'p' }), '{"ok":true}');
  assert.equal(await ai.generate({ system: 's', prompt: 'p' }), '{"ok":true}');
  assert.equal(calls, 2, 'one 429 retry + one success; second call served from cache');
  await assert.rejects(P.createAiProvider('anthropic', { env: {} }).generate({ system: 's', prompt: 'p' }), /not configured/);
});
