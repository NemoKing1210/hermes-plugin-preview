# Using with AI agents

The package ships an agent skill that teaches coding agents how to integrate and troubleshoot the
preview in a Hermes plugin: install, scaffold, configure `preview/`, implement both backend
adapters and verify dev and static builds.

## Install the skill and rules in a plugin

From the plugin root run:

```bash
npx hermes-preview init --agents
```

The command creates only missing files and never overwrites existing ones:

```text
.claude/skills/hermes-plugin-preview/
  SKILL.md
  references/
    setup.md
    configuration.md
    adapters.md
    troubleshooting.md
.cursor/rules/hermes-plugin-preview.mdc
.github/instructions/hermes-plugin-preview.instructions.md
```

Without `--agents`, `init` scaffolds only the four `preview/` files.

## How the tools pick it up

| Tool           | File                                                         | Behavior                                                                                                         |
| -------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Claude Code    | `.claude/skills/hermes-plugin-preview/SKILL.md`              | Discovered automatically; the skill description triggers on `preview/` files and preview config/diagnostic tasks |
| Cursor         | `.cursor/rules/hermes-plugin-preview.mdc`                    | Agent-requested rule scoped to `preview/**`, `package.json` and `plugin.yaml`; points to the skill               |
| GitHub Copilot | `.github/instructions/hermes-plugin-preview.instructions.md` | Instructions applied to `preview/**`, `package.json` and `plugin.yaml`; points to the skill                      |

The skill is the single source of truth: editor rules stay short and reference
`.claude/skills/hermes-plugin-preview/SKILL.md`. Other agents (Codex, custom tools) can be pointed
at the same skill file or at this repository's `AGENTS.md`.

## What the skill covers

- `SKILL.md` — workflow checklist, hard rules ("do not copy the shell/SDK into the plugin", do not
  duplicate scenario seeds, use `reply.download` instead of patching `window.open`) and pitfalls.
- `references/setup.md` — install, scripts, `init`, file layout, `dev`/`build` commands and
  GitHub Pages output.
- `references/configuration.md` — `preview/config.json` fields, `backend` options and
  `preview/scenarios.json`.
- `references/adapters.md` — `definePreview`, services/hooks, `defineStaticBackend`, `reply`,
  `PreviewApiError` and the Python `create_backend` contract.
- `references/troubleshooting.md` — common config/backend/build errors and a verification checklist.

The skill is included in the npm package under `skills/hermes-plugin-preview/` and is copied from
there by `init --agents`, so it always matches the installed framework version.
