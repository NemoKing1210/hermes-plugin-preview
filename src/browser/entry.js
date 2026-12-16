import { memo, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { jsx } from 'react/jsx-runtime'
import frameworkStyles from './styles/preview.css'
import { PreviewShell } from './shell/shell.js'
import { configureSdk } from './sdk/index.js'
import { createRuntime, injectStyles } from './runtime/runtime.js'

const STATIC_MODE = process.env.PREVIEW_STATIC === 'true'

const RouteStory = memo(function RouteStory({ view, section, definition, services, runtime }) {
  useEffect(() => {
    void runtime.emit('onRouteChange', { view, section })
  }, [runtime, view, section])
  return definition.render({ view, section, services })
})

function PreviewEntry({ definition, config, runtime }) {
  const [scenario, setScenario] = useState(
    () => (definition.scenarios && definition.scenarios[0] && definition.scenarios[0].id) || 'demo'
  )
  const [scenarioBusy, setScenarioBusy] = useState(false)

  useEffect(() => {
    let active = true
    runtime
      .getScenario()
      .then((state) => {
        if (active && state && typeof state.scenario === 'string') setScenario(state.scenario)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [runtime])

  useEffect(() => {
    if (STATIC_MODE) return undefined
    if (typeof window === 'undefined' || typeof window.EventSource !== 'function') return undefined
    const source = new window.EventSource('/__preview/events')
    source.onmessage = () => window.location.reload()
    return () => source.close()
  }, [])

  const switchScenario = async (next, force = false) => {
    if (scenarioBusy) return
    if (!force && next === scenario) return
    setScenarioBusy(true)
    try {
      await runtime.resetScenario(next)
      await runtime.emit('onScenarioChange', next)
      if (
        typeof window !== 'undefined' &&
        window.location &&
        typeof window.location.reload === 'function'
      ) {
        window.location.reload()
        return
      }
      setScenario(next)
      setScenarioBusy(false)
    } catch {
      setScenarioBusy(false)
      if (runtime.services.host && typeof runtime.services.host.notify === 'function') {
        runtime.services.host.notify({ kind: 'error', message: 'Could not reset preview data' })
      }
    }
  }

  const onLocaleChange = useCallback(
    (locale) => {
      void runtime.emit('onLocaleChange', locale)
    },
    [runtime]
  )

  const renderStory = useCallback(
    ({ view, section }) =>
      jsx(RouteStory, {
        view,
        section,
        definition,
        services: runtime.services,
        runtime,
      }),
    [definition, runtime]
  )

  return jsx(PreviewShell, {
    config,
    navigation: definition.navigation,
    locales: definition.locales,
    scenarios: definition.scenarios,
    scenario,
    scenarioBusy,
    onScenarioChange: (next) => void switchScenario(next),
    onResetScenario: () => void switchScenario(scenario, true),
    onLocaleChange,
    renderStory,
  })
}

export function mountPreview(definition, config, dataset) {
  configureSdk({ bundles: definition.i18n, ...definition.sdk })
  injectStyles(document, frameworkStyles)
  for (const css of definition.styles || []) injectStyles(document, css)

  const runtime = createRuntime({
    definition,
    config,
    dataset,
    mode: STATIC_MODE ? 'static' : 'dev',
  })
  if (STATIC_MODE) runtime.installOpenInterception()

  const container = document.getElementById('root')
  const root = createRoot(container)
  root.render(jsx(PreviewEntry, { definition, config, runtime }))
  return root
}
