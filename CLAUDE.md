# European Growth OS — contributor notes

- `engine/` is the only decision engine: pure JS, no Node built-ins (the bundler refuses them), no I/O. Never fork business rules into workflows or the UI.
- Generated files, never edited by hand: `fixtures/`, `schemas/`, `sql/schema.sql`, `agents/*`, `dist/`, `app/vendor/`, `app/data/`, `workflows/`. Regenerate with `npm run build`.
- Every KPI returns a number with its formula, or `null` with `reason {code, explanation}`. Never default to 0.
- Every decision or allocation is a proposal (`autoApply:false`). Nothing changes a real budget, sends or writes.
- Agents: claims cite evidence paths; numbers must be backed by evidence; `validateAgentOutput` is the gate in every mode.
- Live connectors stay `implemented:false, tested:false` until a recorded-response test exists.
- Data is SIMULATED (fictional QUORVELL People Cloud, B2B HR & payroll SaaS — funnel `client` = sales-led, `candidate` = self-serve; RUBICON keeps its own "Northbay" reference workspace). Never present it as commercial results.
- `vendor/rubicon/` is pinned (rubicon-gtm-engine@fb96b0d, MIT): update by copying a new release, never by editing.
- Run `npm test` before every commit.
- UI language is French via a runtime dictionary (app/i18n.js + app/i18n-fr.js). Engine, tests and docs stay English. New UI strings: add the English template to app/i18n-fr.js (numbers become {0}); check leftovers with `?i18n-record`.
