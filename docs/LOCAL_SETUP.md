# Local launch guide

## Requirements

- Node.js ≥ 20. No `npm install`: the project has zero dependencies.
- Python 3 (only for `npm run serve`; any static server works, and so does opening `app/index.html` directly).
- Optional: a self-hosted n8n to import the workflows.

## Steps

```bash
git clone https://github.com/visionary237/european-growth-os.git
cd european-growth-os
npm test               # 100 tests, ~10 s
npm run demo           # fixture run: outputs/fixture/{report.json, executive-summary.md, checkpoints/}
npm run serve          # open http://localhost:8080
```

Expected CLI line: `mode=fixture modules=10 agents=10 invalidAgents=0 resumed=0 v2=2.0.0 reconciliation=ok in ~250 ms`. The standalone demo is `dist/demo.html` (also copied to `site/index.html` for GitHub Pages).

## Useful commands

| Command | Purpose |
|---|---|
| `node runtime/cli.cjs run --resume` | resume from checkpoints (all 10 stages skipped if present) |
| `node runtime/cli.cjs module budget` | run one module and its agent → `outputs/fixture/module-budget.json` |
| `npm run replay` | load the CSVs in `fixtures/csv`, validate them and run everything in replay mode |
| `node runtime/cli.cjs run --mode replay --data <dir>` | replay your own authorised exports (same file names as `fixtures/csv/`) |
| `node runtime/cli.cjs run --mode live` | exits with code 2 and `LIVE_MODE_NOT_AVAILABLE` (by design) |
| `npm run status` | AI providers and live connectors with their real status |
| `npm run build` | regenerate everything generated (fixtures, schemas, agents, bundle, workflows, demo data) |

## Troubleshooting

- **The demo is empty:** run `npm run demo` first. It writes `app/data/report.js` and `app/data/fixture.js`.
- **The workflow test fails with "rebuild":** run `npm run bundle && npm run workflows` after changing the engine.
- **Replay rejected:** the error lists the first invalid field (`entity`, `row`, `field`, `error`). Fix the export rather than the validator.
