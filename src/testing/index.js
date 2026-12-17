import { createElement, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { normalizeControls, normalizeControlValues } from '../browser/core/controls.js'
import { createStaticEngine } from '../browser/static/engine.js'
import { $locale } from '../browser/core/state.js'
import { setBundles } from '../browser/sdk/i18n.js'

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value))
    },
    removeItem: (key) => {
      store.delete(key)
    },
    keys: () => [...store.keys()],
  }
}

function createAtom(value) {
  let current = value
  const listeners = new Set()
  return {
    get: () => current,
    set: (next) => {
      current = typeof next === 'function' ? next(current) : next
      for (const listener of listeners) listener()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function createTestServices(overrides = {}) {
  const services = {
    rest: () => {
      throw new Error('Preview test: provide services.rest')
    },
    host: {
      notify() {},
      navigate() {},
      openExternal() {
        return false
      },
    },
    icons: {},
    queryClient: {
      invalidateQueries: async () => [],
      setQueryData: (key, updater) =>
        typeof updater === 'function' ? updater(undefined) : updater,
      getQueryData: () => undefined,
      removeQueries() {},
      clear() {},
    },
    config: {},
    storage: createMemoryStorage(),
    clipboard: { writeText: async () => true },
    timers: { setInterval: () => () => {} },
    os: { openExternal: () => false, writeClipboard: async () => true },
    styles: { inject: () => () => {} },
    controls: {
      get: () => undefined,
      getAll: () => ({}),
      set: () => ({ ok: true }),
      reset: () => ({ ok: true, values: {} }),
      subscribe: () => () => {},
      atom: createAtom({}),
    },
    network: {
      list: () => [],
      clear() {},
      replay: () => undefined,
      subscribe: () => () => {},
      atom: createAtom([]),
    },
    clock: {
      now: () => new Date(),
      offsetMs: () => 0,
      setOffset() {},
      advance() {},
      reset() {},
      atom: createAtom(0),
    },
    events: {
      on: () => () => {},
      once: () => () => {},
      emit() {},
      listenerCount: () => 0,
      clear() {},
    },
    files: { pick: async () => [], download: () => false },
    hostLog: { list: () => [], clear() {}, subscribe: () => () => {}, atom: createAtom([]) },
  }
  if (overrides && typeof overrides === 'object') {
    for (const [key, value] of Object.entries(overrides)) {
      if (value !== undefined) services[key] = value
    }
  }
  return services
}

export function renderPreview(
  definition,
  { route, controls = {}, scenario, services = {}, locale = 'en' } = {}
) {
  setBundles(definition.i18n && typeof definition.i18n === 'object' ? definition.i18n : {})
  $locale.set(String(locale || 'en'))
  const definitions = Array.isArray(definition.controls)
    ? definition.controls
    : normalizeControls(definition.controls)
  const activeScenario = scenario || definition.scenarios?.[0]?.id || 'demo'
  const firstItem = definition.navigation?.[0]?.items?.[0] || { view: 'page', section: 'general' }
  const activeRoute = {
    view: route?.view || firstItem.view || 'page',
    section: route?.section || firstItem.section || 'general',
    params: route?.params || {},
  }
  const values = normalizeControlValues(definitions, controls, { scenario: activeScenario })
  const mergedServices = createTestServices(services)
  if (mergedServices.config && Object.keys(mergedServices.config).length === 0) {
    mergedServices.config = { locale }
  }
  const node = definition.render({
    view: activeRoute.view,
    section: activeRoute.section,
    params: activeRoute.params,
    controls: values,
    setControl: () => ({ ok: true }),
    resetControls: () => ({ ok: true, values }),
    services: mergedServices,
  })
  if (node === null || node === undefined) return ''
  return renderToStaticMarkup(createElement(Fragment, null, node))
}

export async function createTestBackend(
  definition,
  { dataset = { scenarios: {} }, scenario, config = {}, storage } = {}
) {
  if (!definition || !definition.staticBackend) {
    throw new Error('createTestBackend requires a definition with staticBackend')
  }
  const engine = createStaticEngine({
    backend: definition.staticBackend,
    config,
    dataset,
    scenarios: definition.scenarios,
    storage: storage || createMemoryStorage(),
  })
  await engine.state()
  if (scenario) await engine.reset(scenario)
  return {
    engine,
    request: (path, options) => engine.request(path, options),
    reset: (next) => engine.reset(next),
    state: () => engine.state(),
  }
}
