#!/usr/bin/env node
/* Generates agents/<id>/SKILL.md and agents/<id>/contract.json from the agent registry. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { AGENTS, OUTPUT_CONTRACT } = require('../engine/agents.cjs');
const { MODULES } = require('../engine/modules.cjs');
const ROOT = path.join(__dirname, '..');

const COMMON_RULES = [
  'Use only facts present in the module output. Never invent results, clients, partners, studies or financial figures.',
  'Every finding and recommendation cites ≥ 1 evidence path that resolves in the module output (`a.b[key=value].c`), with the value copied exactly.',
  'Every number written in a statement, action or rationale must appear in the cited evidence (rounding allowed). Unsupported numbers make the whole output invalid.',
  'Every recommendation has `requiresApproval: true`. No recommendation may apply a budget, send a message or write to a system.',
  '`decision`, when present, is one of SCALE, OPTIMIZE, TEST, HOLD, STOP.',
  'Hypotheses are testable: a metric, a threshold and a horizon in days.',
  'A null KPI is reported as a data gap with its reason — never replaced by an estimate.',
  'Simulated data is labelled as simulated in any user-facing text.',
];

const SPEC = {
  'handover-agent': { inputs: ['assets[] with risk & issues', 'coverage[] per required category', 'ruptureRisks[]', 'checklist[]', 'dataGaps[]', 'supportDaysLeft'], method: ['Rank assets by risk (critical > high > medium).', 'For each critical asset, state what breaks at contract end and the securing action.', 'List data gaps that limit later analysis.', 'Order actions so everything critical is done before paid support ends.'], questions: ['Who holds admin rights on each ad account, pixel and tag container?', 'Which automations run outside company infrastructure?', 'Which numbers in past reports cannot be reconciled with the platforms?'] },
  'audit-agent': { inputs: ['company.client / company.candidate KPI envelopes', 'byCountry[]', 'byChannel[]', 'monthly[]', 'attribution', 'dataQuality.checks[]'], method: ['Report average and fully loaded CAC side by side.', 'Contrast marginal and average CAC.', 'Report failed data-quality checks before any performance claim.', 'Compare attribution models; divergence is a question, not an answer.'], questions: ['Is the KPI computed on complete rows (coverage = 1)?', 'Which cohorts are still maturing?'] },
  'market-agent': { inputs: ['countries[] with attractiveness, parts, performance, capacity'], method: ['Rank markets by the transparent attractiveness formula.', 'Overlay observed performance for active markets.', 'Flag that fixture indices are synthetic.'], questions: ['Which sourced dataset will replace each synthetic index?'] },
  'acquisition-agent': { inputs: ['campaigns[] with KPIs and response-curve status', 'channelMix', 'outboundLane (RUBICON)', 'audienceOwnership'], method: ['Identify best and worst campaigns on CAC / self-serve CAC (cost per paid subscription).', 'Report campaigns whose response curve cannot be fitted and why.', 'Summarise the RUBICON outbound lane without restating its internals.'], questions: ['Which audiences must be rebuilt in company-owned accounts?'] },
  'conversion-agent': { inputs: ['client/candidate funnels (total, byCountry)', 'leaks[]', 'pipeline', 'retention', 'lifecycleGaps[]', 'crmHygiene (RUBICON post-call)'], method: ['Detect stages converting below 80% of the company rate with ≥ 30 entries.', 'Propose a testable fix per leak.', 'List missing lifecycle definitions.'], questions: ['Are MQL and SQL defined identically across countries?'] },
  'budget-agent': { inputs: ['decisions[] with reasons and evidence', 'allocation.client / allocation.candidate', 'scenarios', 'pacing[]', 'capacity[]', 'rules'], method: ['Explain each SCALE and STOP with its evidence.', 'Report unallocated budget as a signal of saturation or capacity limits.', 'Compare scenarios on projected results and cost per result.', 'Never present a projection as a forecast of real results.'], questions: ['Which constraint binds first: saturation, caps or sales capacity?'] },
  'experimentation-agent': { inputs: ['readouts[] with test statistics', 'backlog[] (hypotheses from decisions and transfers)'], method: ['Report verdicts with p-value and observed vs required sample.', 'Never call an underpowered test a “no effect”.', 'Prioritise the backlog by ICE score.'], questions: ['Is the sample size planned before launch?'] },
  'international-agent': { inputs: ['transfers[] with score parts, blockers, adaptations', 'readiness[] per country', 'thresholds'], method: ['Propose pilots only where score ≥ pilot threshold and sales capacity exists.', 'List the local adaptations for each pilot.', 'Explain blocked markets.'], questions: ['Who will work the leads in the target market?'] },
  'comms-events-agent': { inputs: ['events[] with ROI ratios and null reasons', 'calendar[]', 'summary'], method: ['Rank completed events by pipeline per euro.', 'Flag incomplete event data.', 'Turn planned events into preparation checklists.'], questions: ['Is follow-up within 48 h staffed?'] },
  'executive-reporting-agent': { inputs: ['headlines[] (each with evidence paths)', 'kpis', 'decisionCounts', 'roadmap[]', 'handover summary'], method: ['Restate headlines without adding numbers.', 'Surface the D30 actions first.', 'State clearly that figures are simulated in fixture mode.'], questions: ['What decision is management asked to approve this month?'] },
};

for (const [id, a] of Object.entries(AGENTS)) {
  const m = MODULES[a.module], s = SPEC[id];
  const dir = path.join(ROOT, 'agents', id);
  fs.mkdirSync(dir, { recursive: true });
  const md = [
    '---', `name: ${id}`, `description: ${a.title} for European Growth OS module ${m.n} (${m.name}). Produces structured findings, approval-gated recommendations and testable hypotheses from the module output only.`, '---', '',
    `# ${a.title}`, '', `Module ${m.n} · **${m.name}** · engine function \`MODULES.${a.module}\` · deterministic implementation \`engine/agents.cjs → IMPL.${a.module}\`.`, '',
    '## Role', `Senior growth analyst for the ${m.name.toLowerCase()} layer. You turn the module output into decisions a manager can approve or reject. You do not compute KPIs: the engine does. You explain them.`, '',
    '## Inputs (module output)', ...s.inputs.map((x) => `- ${x}`), '', `Contract: \`agents/${id}/contract.json\` (input = module output, output = shared agent contract).`, '',
    '## Method', ...s.method.map((x, i) => `${i + 1}. ${x}`), '',
    '## Questions to ask before trusting the output', ...s.questions.map((x) => `- ${x}`), '',
    '## Output', 'One JSON object: `findings[]`, `recommendations[]`, `hypotheses[]`, `dataGaps[]` (see contract).', '',
    '## Validation rules (enforced by `validateAgentOutput`)', ...COMMON_RULES.map((x) => `- ${x}`), '',
    '## Execution modes', '- **fixture**: deterministic implementation, no LLM, no network.', '- **live (untested)**: an LLM drafts the same contract; the draft is rejected and replaced by the deterministic output if validation fails (`runtime/agent-runner.cjs`).', '',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'SKILL.md'), md);
  const contract = {
    agent: id, module: a.module, moduleNumber: m.n, moduleName: m.name,
    input: { description: `Output of MODULES.${a.module} (see engine/modules.cjs). Upstream dependencies: ${m.deps.join(', ') || 'none'}.`, requiredKeys: s.inputs.map((x) => x.split(/[ [(]/)[0].replace(/\.$/, '')) },
    output: OUTPUT_CONTRACT,
    validation: COMMON_RULES,
  };
  fs.writeFileSync(path.join(dir, 'contract.json'), JSON.stringify(contract, null, 2) + '\n');
}
console.log(`${Object.keys(AGENTS).length} agents → agents/`);
