import { createStaticEngine } from '../static/engine.js'
import { host, hostLog, icons, queryClient } from '../sdk/index.js'
import { installOpenInterception as installOpenInterceptor } from './open-interception.js'
import { createRestPipeline, createStaticRest, createDevRest } from './rest.js'
import { createControlStore } from './controls.js'
import { createClock } from './clock.js'
import { createNetworkLog } from './network.js'
import { createSimulationMiddleware } from './simulation.js'
import { createClipboard } from './services/clipboard.js'
import { createMemoryStorage, createSafeStorage } from './services/storage.js'
import { injectStyles } from './services/styles.js'
import { createTimers } from './services/timers.js'
import { createEventBus } from './services/events.js'
import { createFilesService } from './services/files.js'

export { createClipboard }
export { createSafeStorage }
export { injectStyles }
export { createTimers }
export { createDevRest, createStaticRest }

export class PreviewRuntimeError extends Error {
  constructor(message) {
    super(message)
    this.name = 'PreviewRuntimeError'
  }
}

function resolveStorage(windowLike, storage) {
  let resolved = storage
  if (resolved === undefined) {
    try {
      resolved = windowLike ? windowLike.localStorage : undefined
    } catch {
      resolved = undefined
    }
  }
  return resolved || createMemoryStorage()
}

function resolveDocument(windowLike) {
  if (windowLike && windowLike.document) return windowLike.document
  return typeof document !== 'undefined' ? document : null
}

export function createRuntime({
  definition,
  config,
  dataset = { scenarios: {} },
  mode = 'dev',
  fetchImpl = fetch,
  windowLike = globalThis.window,
  storage,
  download,
  now,
  serviceOverrides = {},
} = {}) {
  if (mode === 'static' && !(definition && definition.staticBackend)) {
    throw new PreviewRuntimeError('preview definition is missing staticBackend')
  }

  const resolvedStorage = resolveStorage(windowLike, storage)
  const safeStorage = createSafeStorage(resolvedStorage)
  const clock = createClock({ now: typeof now === 'function' ? now : undefined })

  const engine =
    mode === 'static'
      ? createStaticEngine({
          backend: definition.staticBackend,
          config,
          dataset,
          scenarios: definition.scenarios,
          storage: resolvedStorage,
          download,
          now: () => clock.now(),
        })
      : null

  const transport =
    mode === 'static'
      ? createStaticRest(engine)
      : createDevRest((config && config.apiBase) || '', fetchImpl, { getNow: () => clock.now() })
  const network = createNetworkLog()
  const rest = createRestPipeline(transport)
  rest.use(async (request, next) => {
    const id = network.start(request)
    try {
      const result = await next(request)
      network.finish(id, { result })
      return result
    } catch (error) {
      network.finish(id, { error })
      throw error
    }
  })
  rest.use(createSimulationMiddleware(config && config.simulation))
  network.setReplay((request) => rest(request.path, { method: request.method, body: request.body }))
  const clipboard = createClipboard(windowLike)
  const timers = createTimers(windowLike)
  const documentLike = resolveDocument(windowLike)

  const services = {
    rest,
    host,
    icons,
    queryClient,
    config,
    storage: safeStorage,
    clipboard,
    timers,
    network,
    clock,
    events: createEventBus({
      onError: (error) => {
        try {
          host.notify({ kind: 'error', message: String(error?.message || error) })
        } catch {
          // Notifications are best-effort.
        }
      },
    }),
    files: createFilesService({ windowLike, documentLike }),
    hostLog,
    os: {
      openExternal(url) {
        return host.openExternal(url)
      },
      writeClipboard(text) {
        return clipboard.writeText(text)
      },
    },
    styles: {
      inject(css) {
        return injectStyles(documentLike, css)
      },
    },
  }
  let hookMap = {}
  const controls = createControlStore({
    definitions: definition?.controls || [],
    storage: safeStorage,
    storageKey: (config && config.storageKey) || '',
    scenario: definition?.scenarios?.[0]?.id || 'demo',
    query: windowLike?.location?.search || '',
    onChange: (payload) => {
      void emit('onControlChange', payload)
    },
    onError: () => {},
  })
  services.controls = {
    get: (id) => controls.get(id),
    getAll: () => controls.getAll(),
    set: (id, value) => controls.set(id, value),
    reset: (id) => controls.reset(id),
    subscribe: (listener) => controls.subscribe(listener),
    atom: controls.atom,
  }
  if (serviceOverrides && typeof serviceOverrides === 'object') {
    for (const [key, value] of Object.entries(serviceOverrides)) {
      if (value !== undefined) services[key] = value
    }
  }
  if (!serviceOverrides || serviceOverrides.os === undefined) {
    services.os = {
      openExternal(url) {
        return host.openExternal(url)
      },
      writeClipboard(text) {
        return services.clipboard.writeText(text)
      },
    }
  }

  const hooks = typeof definition?.setup === 'function' ? definition.setup(services) : {}
  hookMap = hooks && typeof hooks === 'object' ? hooks : {}

  async function emit(hook, ...args) {
    const fn = hookMap[hook]
    if (typeof fn !== 'function') return undefined
    return await fn(...args, services)
  }

  async function getScenario() {
    if (mode === 'static') return engine.state()
    const response = await fetchImpl('/__preview/state')
    if (!response.ok) throw new Error('Could not read preview state')
    return response.json()
  }

  async function resetScenario(scenario) {
    if (mode === 'static') {
      await engine.reset(scenario)
      return
    }
    const response = await fetchImpl(`/__preview/reset?scenario=${encodeURIComponent(scenario)}`, {
      method: 'POST',
    })
    if (!response.ok) throw new Error('Could not reset preview data')
  }

  function installOpenInterception() {
    if (mode !== 'static' || !windowLike) return () => {}
    return installOpenInterceptor({ windowLike, config, engine })
  }

  return {
    rest,
    services,
    controls,
    emit,
    getScenario,
    resetScenario,
    installOpenInterception,
  }
}
