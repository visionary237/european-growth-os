/*
 * Agent runner. fixture → deterministic agent. live LLM → draft, then the SAME
 * validator; an output that cites unresolvable evidence or unsupported numbers is
 * rejected and replaced by the deterministic agent (with the rejection logged).
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { AGENTS, OUTPUT_CONTRACT, runAgent, validateAgentOutput } = require('../engine/agents.cjs');

const ROOT = path.join(__dirname, '..');

function buildPrompt(agentId, moduleOutput) {
  const skill = fs.readFileSync(path.join(ROOT, 'agents', agentId, 'SKILL.md'), 'utf8');
  return {
    system: `${skill}\n\nReturn ONLY one JSON object matching this contract:\n${JSON.stringify(OUTPUT_CONTRACT)}`,
    prompt: `Module output (the only facts you may use; cite them by path in "evidence"):\n${JSON.stringify(moduleOutput)}`,
  };
}

async function runAgentWithProvider(agentId, moduleOutput, provider) {
  if (!provider || provider.id === 'fixture') return runAgent(agentId, moduleOutput);
  let draft, raw;
  try {
    raw = await provider.generate(buildPrompt(agentId, moduleOutput));
    draft = JSON.parse(String(raw).replace(/^```(json)?|```$/gm, '').trim());
  } catch (e) {
    return { ...runAgent(agentId, moduleOutput), fallback: { reason: 'provider_error_or_unparseable', detail: String(e.message || e) } };
  }
  const out = { ...draft, agent: agentId, module: AGENTS[agentId].module, provider: provider.id };
  const validation = validateAgentOutput(out, moduleOutput);
  if (!validation.valid) return { ...runAgent(agentId, moduleOutput), fallback: { reason: 'llm_output_rejected_by_validator', errors: validation.errors.slice(0, 20) } };
  return { ...out, validation };
}

module.exports = { buildPrompt, runAgentWithProvider };
