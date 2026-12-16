---
applyTo: 'preview/**,package.json,plugin.yaml'
---

Follow the Hermes plugin preview skill at `.claude/skills/hermes-plugin-preview/SKILL.md`
(references in `.claude/skills/hermes-plugin-preview/references/`).

- Keep `preview/` to thin adapters only: `config.json`, `preview.js`, `static-backend.js`,
  `backend.py` and optional `scenarios.json`. Do not copy framework shell, theme, SDK mock,
  server or build tooling into the plugin.
- Use `definePreview` for navigation, scenarios, styles, setup hooks and render; use
  `defineStaticBackend` for static routes and mirror them in `backend.py` via
  `create_backend(context)`.
- Read scenario seed data from `preview/scenarios.json` through the dataset context.
- Use `reply.download`/`reply.bytes` for static exports and raise `PreviewApiError` /
  `PreviewError` for structured errors.
- After changes, run `npm run preview` and `npm run preview:build` and verify all views,
  settings sections, scenarios, locales and downloads.
