'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runAll } = require('../engine/modules.cjs');
const { AGENTS, runAgent, validateAgentOutput, getPath, numbersIn } = require('../engine/agents.cjs');
const { runAgentWithProvider } = require('../runtime/agent-runner.cjs');

const ROOT = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'fixture.json'), 'utf8'));
const M = runAll(D).modules;

test('10 agents, each with SKILL.md and contract.json', () => {
  assert.equal(Object.keys(AGENTS).length, 10);
  for (const id of Object.keys(AGENTS)) {
    const skill = fs.readFileSync(path.join(ROOT, 'agents', id, 'SKILL.md'), 'utf8');
    assert.match(skill, /^---\nname: /);
    assert.match(skill, /Validation rules/);
    const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'agents', id, 'contract.json'), 'utf8'));
    assert.equal(c.agent, id);
    assert.ok(c.output.required.includes('recommendations'));
  }
});

test('every fixture agent output passes validation', () => {
  for (const [id, a] of Object.entries(AGENTS)) {
    const out = runAgent(id, M[a.module]);
    assert.equal(out.validation.valid, true, `${id}: ${JSON.stringify(out.validation.errors)}`);
    assert.equal(out.provider, 'fixture-deterministic');
    assert.ok(out.recommendations.every((r) => r.requiresApproval === true));
  }
});

test('evidence paths resolve, including key filters', () => {
  assert.equal(getPath({ a: [{ id: 'x', v: 1 }, { id: 'y', v: 2 }] }, 'a[id=y].v'), 2);
  assert.equal(getPath({ a: [5, 6] }, 'a[1]'), 6);
  assert.equal(getPath({ a: {} }, 'a.b.c'), undefined);
  assert.deepEqual(numbersIn('FR-GS-TEMP-CLI costs €2,622 vs 3000 (1.5×) EXP-01'), [2622, 3000, 1.5]);
});

test('validator rejects invented numbers, unresolvable evidence, tampered values and auto-apply', () => {
  const good = runAgent('budget-agent', M.budget);
  const bad = JSON.parse(JSON.stringify(good));
  bad.findings[0].statement += ' Revenue will grow by 37%.';
  bad.findings[1].evidence = [{ ref: 'does.not.exist', value: 1 }];
  bad.recommendations[0].evidence[0].value = { tampered: true };
  bad.recommendations[0].requiresApproval = false;
  bad.recommendations[0].autoApply = true;
  bad.hypotheses.push({ id: 'X', statement: 's', metric: 'm', threshold: 't', horizonDays: 0 });
  const v = validateAgentOutput(bad, M.budget);
  const codes = v.errors.map((e) => e.error);
  assert.equal(v.valid, false);
  for (const c of ['unsupported_number', 'unresolvable_evidence', 'evidence_value_mismatch', 'must_be_true', 'auto_apply_forbidden', 'must_be_positive_integer']) assert.ok(codes.includes(c), c);
});

test('live LLM path: valid draft accepted; hallucinating draft rejected and replaced by deterministic output', async () => {
  const good = runAgent('audit-agent', M.audit);
  const { validation, ...draft } = good; void validation;
  const okProvider = { id: 'mock-llm', generate: async () => JSON.stringify(draft) };
  const r1 = await runAgentWithProvider('audit-agent', M.audit, okProvider);
  assert.equal(r1.provider, 'mock-llm');
  assert.equal(r1.validation.valid, true);
  const lying = { ...draft, findings: [{ id: 'F1', statement: 'CAC fell to €950 thanks to our 4 new enterprise clients.', evidence: [{ ref: 'company.client.cac', value: M.audit.company.client.cac.value }] }] };
  const badProvider = { id: 'mock-llm', generate: async () => '```json\n' + JSON.stringify(lying) + '\n```' };
  const r2 = await runAgentWithProvider('audit-agent', M.audit, badProvider);
  assert.equal(r2.provider, 'fixture-deterministic');
  assert.equal(r2.fallback.reason, 'llm_output_rejected_by_validator');
  const broken = { id: 'mock-llm', generate: async () => 'not json' };
  assert.equal((await runAgentWithProvider('audit-agent', M.audit, broken)).fallback.reason, 'provider_error_or_unparseable');
});
