import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ICON_CANDIDATES = ['docs/assets/plugin-icon.png', 'desktop/assets/plugin-icon.png']

function readPluginId(root) {
  const yamlPath = join(root, 'plugin.yaml')
  if (isFile(yamlPath)) {
    for (const line of readFileSync(yamlPath, 'utf8').split(/\r?\n/)) {
      const match = /^name:\s*(.*)$/.exec(line)
      if (!match) continue
      const raw = match[1].trim()
      const quote = raw[0]
      if (quote === '"' || quote === "'") {
        const end = raw.indexOf(quote, 1)
        if (end !== -1) return raw.slice(1, end)
      } else {
        const comment = raw.search(/\s#/)
        const value = (comment === -1 ? raw : raw.slice(0, comment)).trim()
        if (value) return value
      }
    }
  }

  const packagePath = join(root, 'package.json')
  if (isFile(packagePath)) {
    try {
      const pkg = JSON.parse(readFileSync(packagePath, 'utf8'))
      if (pkg && typeof pkg.name === 'string' && pkg.name.trim()) return pkg.name.trim()
    } catch {
      // fall through to the default id
    }
  }
  return 'plugin'
}

function isFile(path) {
  try {
    return existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

function formatTitle(pluginId) {
  const words = pluginId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
  return words.length > 0 ? words.join(' ') : 'Plugin Preview'
}

function pickIconFile(root) {
  for (const relative of ICON_CANDIDATES) {
    if (isFile(join(root, relative))) return relative
  }
  return ICON_CANDIDATES[0]
}

function configTemplate(root) {
  const pluginId = readPluginId(root)
  return `${JSON.stringify(
    {
      title: formatTitle(pluginId),
      subtitle: 'Preview sandbox',
      icon: './plugin-icon.png',
      iconFile: pickIconFile(root),
      apiBase: `/api/plugins/${pluginId}`,
      storageKey: `${pluginId}-preview`,
    },
    null,
    2
  )}\n`
}

const PREVIEW_TEMPLATE = `import { jsx } from 'react/jsx-runtime'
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

const STATIC_BACKEND_TEMPLATE = `import { PreviewApiError, defineStaticBackend } from '@nemoking1210/hermes-plugin-preview'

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

const BACKEND_TEMPLATE = `"""Preview backend for the shared Hermes preview runner."""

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

export function initPreview({ root }) {
  const rootPath = resolve(root)
  let rootStat
  try {
    rootStat = statSync(rootPath)
  } catch {
    throw new Error(`Plugin root not found: ${rootPath}`)
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`Plugin root is not a directory: ${rootPath}`)
  }

  const previewDir = join(rootPath, 'preview')
  mkdirSync(previewDir, { recursive: true })

  const templates = [
    ['preview/config.json', configTemplate(rootPath)],
    ['preview/preview.js', PREVIEW_TEMPLATE],
    ['preview/static-backend.js', STATIC_BACKEND_TEMPLATE],
    ['preview/backend.py', BACKEND_TEMPLATE],
  ]

  const created = []
  const skipped = []
  for (const [relative, content] of templates) {
    const target = join(rootPath, ...relative.split('/'))
    if (existsSync(target)) {
      skipped.push(relative)
      continue
    }
    writeFileSync(target, content)
    created.push(relative)
  }

  return { created, skipped }
}
