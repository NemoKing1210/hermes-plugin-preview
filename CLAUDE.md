# CLAUDE.md

@AGENTS.md

## Claude Code notes

- Follow the shared repository guidance in `AGENTS.md` above as the source of truth.
- Before claiming work is complete, run the relevant gates from the repo root:
  `npm test`, `npm run test:python`, `npm run lint`, `npm run format:check`,
  `npm run typecheck`.
- Prefer the dedicated file/search tools over shell equivalents for reading and editing files.
- When restructuring or moving files under `src/`, update `docs/architecture.md`,
  `CONTRIBUTING.md` and any tests that read source paths directly.
- Do not publish to npm, push tags or create GitHub releases unless the maintainer explicitly
  asks.
