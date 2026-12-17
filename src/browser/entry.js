import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { jsx } from 'react/jsx-runtime'
import frameworkStyles from './styles/preview.css'
import { PreviewShell } from './shell/shell.js'
import { configureSdk, useValue } from './sdk/index.js'
import { PSEUDO_LOCALE } from './sdk/i18n.js'
import { createRuntime, injectStyles } from './runtime/runtime.js'
import { controlsToQuery, resolveStatePreset } from './core/controls.js'
import { installErrorListeners } from './core/errors.js'

const STATIC_MODE = process.env.PREVIEW_STATIC === 'true'

function readAndClearStateParam() {
  if (typeof window === 'undefined' || !window.location) return null
  try {
    const url = new URL(window.location.href)
    const stateId = url.searchParams.get('state')
    if (!stateId) return null
    url.searchParams.delete('state')
    if (window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    }
    return stateId
  } catch {
    return null
  }
}

const RouteStory = memo(function RouteStory({
  view,
  section,
  definition,
  services,
  runtime,
  params = {},
}) {
  const controlValues = useValue(runtime.controls.atom)
  useEffect(() => {
    void runtime.emit('onRouteChange', { view, section, params })
  }, [runtime, view, section, params])
  return definition.render({
    view,
    section,
    params,
    services,
    controls: controlValues,
    setControl: (id, value) => runtime.controls.set(id, value),
    resetControls: (id) => runtime.controls.reset(id),
  })
})

function PreviewEntry({ definition, config, runtime }) {
  const [scenario, setScenario] = useState(
    () => (definition.scenarios && definition.scenarios[0] && definition.scenarios[0].id) || 'demo'
  )
  const [scenarioBusy, setScenarioBusy] = useState(false)
  const activeStateKey = `${(config && config.storageKey) || 'preview'}:active-state`
  const [activeState, setActiveState] = useState(() => {
    try {
      return runtime.services.storage.getItem(activeStateKey) || null
    } catch {
      return null
    }
  })
  const [routeRequest, setRouteRequest] = useState(null)
  const routeNonce = useRef(0)
  const controlValues = useValue(runtime.controls.atom)
  const pendingKey = `${(config && config.storageKey) || 'preview'}:pending-state`

  const storeActiveState = (stateId) => {
    setActiveState(stateId || null)
    try {
      if (stateId) runtime.services.storage.setItem(activeStateKey, String(stateId))
      else runtime.services.storage.removeItem(activeStateKey)
    } catch {
      // Active-state persistence is best-effort.
    }
  }

  const requestRoute = (route) => {
    if (!route || !route.view) return
    routeNonce.current += 1
    setRouteRequest({
      view: route.view,
      section: route.section || 'general',
      nonce: routeNonce.current,
    })
  }

  const consumePendingState = (effectiveScenario) => {
    const storage = runtime.services.storage
    const raw = storage.getItem(pendingKey)
    if (!raw) return
    storage.removeItem(pendingKey)
    let pending
    try {
      pending = JSON.parse(raw)
    } catch {
      return
    }
    if (!pending || typeof pending !== 'object' || !pending.state) return
    const state = pending.state
    const scenarioForState = pending.scenario || effectiveScenario || scenario
    let resolved
    try {
      resolved = resolveStatePreset(state, definition.controls || [], {
        scenario: scenarioForState,
        currentValues: runtime.controls.getAll(),
      })
    } catch {
      return
    }
    const result = runtime.controls.applyValues(resolved.values, { silent: true })
    if (!result.ok) return
    storeActiveState(state.id || null)
    if (resolved.route) requestRoute(resolved.route)
    void runtime.emit('onStateChange', {
      state,
      controls: runtime.controls.getAll(),
      route: resolved.route,
      scenario: scenarioForState,
    })
  }

  useEffect(() => {
    let active = true
    runtime
      .getScenario()
      .then((state) => {
        if (!active) return
        const resolvedScenario =
          state && typeof state.scenario === 'string' ? state.scenario : scenario
        if (state && typeof state.scenario === 'string') {
          setScenario(state.scenario)
          runtime.controls.setScenario(state.scenario)
        }
        consumePendingState(resolvedScenario)
        const stateId = readAndClearStateParam()
        if (stateId) applyStateById(stateId, resolvedScenario || scenario)
      })
      .catch(() => {
        if (active) {
          consumePendingState(scenario)
          const stateId = readAndClearStateParam()
          if (stateId) applyStateById(stateId, scenario)
        }
      })
    return () => {
      active = false
    }
  }, [runtime])

  useEffect(() => {
    return installErrorListeners()
  }, [])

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
      runtime.controls.setScenario(next)
      setScenarioBusy(false)
    } catch {
      setScenarioBusy(false)
      runtime.services.storage.removeItem(pendingKey)
      if (runtime.services.host && typeof runtime.services.host.notify === 'function') {
        runtime.services.host.notify({ kind: 'error', message: 'Could not reset preview data' })
      }
    }
  }

  function applyStateById(stateId, baseScenario) {
    const state = (definition.states || []).find((item) => item.id === stateId)
    if (!state) return
    let resolved
    try {
      resolved = resolveStatePreset(state, definition.controls || [], {
        scenario: baseScenario,
        currentValues: runtime.controls.getAll(),
      })
    } catch (error) {
      runtime.services.host?.notify?.({ kind: 'error', message: String(error.message || error) })
      return
    }
    const result = runtime.controls.applyValues(resolved.values, { silent: true })
    if (!result.ok) {
      runtime.services.host?.notify?.({ kind: 'error', message: 'Could not apply state' })
      return
    }
    storeActiveState(state.id)
    if (resolved.route) requestRoute(resolved.route)
    if (typeof state.onSelect === 'function') {
      void state.onSelect({
        controls: runtime.controls.getAll(),
        services: runtime.services,
        scenario: baseScenario,
      })
    }
    const targetScenario = state.scenario || baseScenario
    const payload = {
      state,
      controls: runtime.controls.getAll(),
      route: resolved.route,
      scenario: targetScenario,
    }
    if (state.scenario && state.scenario !== baseScenario) {
      runtime.services.storage.setItem(
        pendingKey,
        JSON.stringify({
          state,
          scenario: state.scenario,
          route: resolved.route,
        })
      )
      void runtime.emit('onStateChange', payload)
      void switchScenario(state.scenario)
    } else {
      runtime.services.storage.removeItem(pendingKey)
      void runtime.emit('onStateChange', payload)
    }
  }

  const selectState = useCallback(
    (stateId) => {
      if (scenarioBusy) return
      const state = (definition.states || []).find((item) => item.id === stateId)
      if (!state) return
      if (activeState === stateId) {
        for (const controlId of Object.keys(state.controls || {})) {
          runtime.controls.reset(controlId)
        }
        storeActiveState(null)
        runtime.services.storage.removeItem(pendingKey)
        void runtime.emit('onStateChange', {
          state: null,
          controls: runtime.controls.getAll(),
          route: null,
          scenario,
        })
        return
      }
      applyStateById(stateId, scenario)
    },
    [activeState, definition, pendingKey, runtime, scenario, scenarioBusy]
  )

  const handleControlChange = useCallback(
    (id, value) => {
      storeActiveState(null)
      return runtime.controls.set(id, value)
    },
    [runtime]
  )

  const resetControls = useCallback((id) => runtime.controls.reset(id), [runtime])

  const onLocaleChange = useCallback(
    (locale) => {
      void runtime.emit('onLocaleChange', locale)
    },
    [runtime]
  )

  const renderStory = useCallback(
    ({ view, section, params = {} }) =>
      jsx(RouteStory, {
        view,
        section,
        definition,
        services: runtime.services,
        runtime,
        params,
      }),
    [definition, runtime]
  )

  const locales = config.pseudoLocale
    ? [...definition.locales, [PSEUDO_LOCALE, 'Pseudo (en-XA)']]
    : definition.locales
  return jsx(PreviewShell, {
    config,
    navigation: definition.navigation,
    locales,
    scenarios: definition.scenarios,
    scenario,
    scenarioBusy,
    onScenarioChange: (next) => void switchScenario(next),
    onResetScenario: () => void switchScenario(scenario, true),
    onLocaleChange,
    renderStory,
    controls: definition.controls,
    controlValues,
    onControlChange: handleControlChange,
    onResetControls: resetControls,
    states: definition.states,
    activeState,
    onSelectState: selectState,
    routeRequest,
    queryExtra: controlsToQuery(controlValues, definition.controls || [], { scenario }),
    network: runtime.services.network,
    shell: definition.shell,
    slotContext: {
      services: runtime.services,
      config,
      route: { view: 'page', section: 'general' },
      scenario,
      controls: controlValues,
      setControl: (id, value) => runtime.controls.set(id, value),
      resetControls: (id) => runtime.controls.reset(id),
    },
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
