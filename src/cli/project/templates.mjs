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
