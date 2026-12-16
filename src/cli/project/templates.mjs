import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SKILLS_DIR } from '../framework/paths.mjs'
import { ICON_CANDIDATES, formatPluginTitle, pickIconFile, readPluginName } from './manifest.mjs'

export const PREVIEW_TEMPLATE = `import { jsx } from 'react/jsx-runtime'
import { definePreview } from '@nemoking1210/hermes-plugin-preview'
import staticBackend from './static-backend.js'

export default definePreview({
  navigation: [
    {
      id: 'main',
      label: 'Main',
      items: [{ id: 'home', label: 'Home', view: 'page', section: 'general' }],
    },
  ],
  scenarios: [{ id: 'demo', label: 'Demo' }],
  staticBackend,
  render() {
    return jsx('div', { className: 'pv-settings', children: 'Preview ready' })
  },
})
`

export const STATIC_BACKEND_TEMPLATE = `import { PreviewApiError, defineStaticBackend } from '@nemoking1210/hermes-plugin-preview'

export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    const scenarios = ctx.dataset && ctx.dataset.scenarios ? ctx.dataset.scenarios : {}
    const seed = scenarios[scenario] || scenarios.demo || {}
    return ctx.helpers.clone(seed)
  },
  handle(ctx) {
    if (ctx.method === 'GET' && ctx.path === '/health') {
      return { ok: true, scenario: ctx.scenario }
    }
    throw new PreviewApiError('not_found', { status: 404 })
  },
})
`

export const BACKEND_TEMPLATE = `"""Preview backend for the shared Hermes preview runner."""

from __future__ import annotations

from typing import Any

from hermes_preview.adapter import BackendContext, PreviewBackend
from hermes_preview.errors import PreviewError


class PluginPreviewBackend(PreviewBackend):
    def __init__(self, context: BackendContext) -> None:
        self.context = context
        self.scenario = "demo"
        self.state: dict[str, Any] = {}

    def _scenarios(self) -> dict[str, Any]:
        dataset = self.context.dataset
        if not isinstance(dataset, dict):
            return {}
        scenarios = dataset.get("scenarios")
        return scenarios if isinstance(scenarios, dict) else {}

    def reset(self, scenario: str) -> str:
        scenarios = self._scenarios()
        canonical = scenario
        seed = scenarios.get(scenario)
        if not isinstance(seed, dict):
            canonical = "demo" if isinstance(scenarios.get("demo"), dict) else scenario
            seed = scenarios.get(canonical)
        self.state = dict(seed) if isinstance(seed, dict) else {}
        self.scenario = canonical
        return canonical

    def handle(
        self,
        method: str,
        path: str,
        query: dict[str, list[str]],
        body: object,
    ) -> object:
        if method == "GET" and path == "/health":
            return {"ok": True, "scenario": self.scenario}
        raise PreviewError("not_found", status=404)


def create_backend(context: BackendContext) -> PluginPreviewBackend:
    return PluginPreviewBackend(context)
`

export function configTemplate(root) {
  const pluginId = readPluginName(root).name || 'plugin'
  const iconFile = pickIconFile(root) || ICON_CANDIDATES[0]
  return `${JSON.stringify(
    {
      $schema: '../node_modules/@nemoking1210/hermes-plugin-preview/schemas/config.schema.json',
      title: formatPluginTitle(pluginId),
      subtitle: 'Preview sandbox',
      icon: './plugin-icon.png',
      iconFile,
      apiBase: `/api/plugins/${pluginId}`,
      storageKey: `${pluginId}-preview`,
    },
    null,
    2
  )}\n`
}

export function buildScaffoldTemplates(root) {
  return [
    ['preview/config.json', configTemplate(root)],
    ['preview/preview.js', PREVIEW_TEMPLATE],
    ['preview/static-backend.js', STATIC_BACKEND_TEMPLATE],
    ['preview/backend.py', BACKEND_TEMPLATE],
  ]
}

function listFilesRecursive(dir, prefix = '') {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  )) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(join(dir, entry.name), relative))
    } else if (entry.isFile()) {
      files.push(relative)
    }
  }
  return files
}

/**
 * Agent guidance installed by `hermes-preview init --agents`: the canonical skill and its
 * references for Claude Code, plus thin Cursor and GitHub Copilot rule pointers.
 */
export function buildAgentTemplates() {
  const skillDir = join(SKILLS_DIR, 'hermes-plugin-preview')
  const templates = []
  for (const relative of [
    'SKILL.md',
    ...listFilesRecursive(join(skillDir, 'references')).map((file) => `references/${file}`),
  ]) {
    templates.push([
      `.claude/skills/hermes-plugin-preview/${relative}`,
      readFileSync(join(skillDir, ...relative.split('/')), 'utf8'),
    ])
  }
  templates.push(
    [
      '.cursor/rules/hermes-plugin-preview.mdc',
      readFileSync(join(skillDir, 'rules', 'cursor.mdc'), 'utf8'),
    ],
    [
      '.github/instructions/hermes-plugin-preview.instructions.md',
      readFileSync(join(skillDir, 'rules', 'copilot.instructions.md'), 'utf8'),
    ]
  )
  return templates
}
