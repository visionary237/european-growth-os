# Publishing (GitHub + GitHub Pages)

## What is published

- `site/index.html`: the standalone demo (no external request, works offline). This is what GitHub Pages serves.
- The repository itself: code, docs, synthetic fixtures, schemas, workflows and tests.

## Before publishing: checklist

- [ ] `npm test` passes (100 tests).
- [ ] `npm run build` has been run (site/ and dist/ are up to date).
- [ ] No secret: `git grep -nE "(api[_-]?key|secret|token|password)\s*[:=]\s*['\"][A-Za-z0-9]{12,}"` returns nothing.
- [ ] No personal data: every company, account and person in `fixtures/` is synthetic.
- [ ] Trademark check of the fictional name *VELTRION Workforce Europe* (e.g. EUIPO eSearch), and rename in `scripts/generate-fixtures.cjs` if needed.
- [ ] Redistribution: `vendor/rubicon` is MIT (LICENSE kept). There are no other third-party components and no npm dependency.

## Commands

```bash
git add -A
git commit -m "European Growth OS V2"
git push -u origin main
```

Then, on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow `.github/workflows/pages.yml` runs the tests, builds the demo and deploys `site/` on every push to `main`. The demo will be served at `https://visionary237.github.io/european-growth-os/`.

If you prefer not to use Actions, use *Deploy from a branch*. GitHub only serves `/` or `/docs` from a branch, so copy `site/index.html` to `docs/index.html`, commit it, and select `main` / `/docs`.
