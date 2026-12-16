import { createStaticEngine } from './static-engine.js'
import { host, icons, queryClient } from './sdk.js'

export class PreviewRuntimeError extends Error {
  constructor(message) {
    super(message)
    this.name = 'PreviewRuntimeError'
  }
}

export function createDevRest(apiBase, fetchImpl = fetch) {
  return async function rest(path, opts = {}) {
    const method = opts.method || 'GET'
    const headers = {}
    let body
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }
    const response = await fetchImpl(`${apiBase}${path}`, { method, headers, body })
    const text = await response.text()
    let payload = null
    if (text) {
      try {
        payload = JSON.parse(text)
      } catch {
        payload = text
      }
    }
    if (!response.ok) {
      const object = payload && typeof payload === 'object' ? payload : null
      const error = new Error(
        (object && (object.detail || object.code)) || `HTTP ${response.status}`
      )
      if (object) {
        error.code = object.code
        error.params = object.params
        error.detail = object.detail
      }
      throw error
    }
    return payload
  }
}

export function createStaticRest(engine) {
  return async function rest(path, opts = {}) {
    return engine.request(path, opts)
  }
}

export function createSafeStorage(storageLike) {
  return {
    getItem(key) {
      try {
        if (!storageLike || typeof storageLike.getItem !== 'function') return null
        const value = storageLike.getItem(key)
        return value === undefined ? null : value
      } catch {
        return null
      }
    },
    setItem(key, value) {
      try {
        if (storageLike && typeof storageLike.setItem === 'function') {
          storageLike.setItem(key, value)
        }
      } catch {
        // Storage may be unavailable (quota, private mode); writes are best-effort.
      }
    },
    removeItem(key) {
      try {
        if (storageLike && typeof storageLike.removeItem === 'function') {
          storageLike.removeItem(key)
        }
      } catch {
        // Storage may be unavailable (quota, private mode); removals are best-effort.
      }
    },
  }
}

function memoryStorage() {
  const store = new Map()
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null
    },
    setItem(key, value) {
      store.set(key, String(value))
    },
    removeItem(key) {
      store.delete(key)
    },
  }
}

export function createClipboard(windowLike) {
  return {
    async writeText(text) {
      const value = String(text ?? '')
      const nav =
        windowLike && windowLike.navigator
          ? windowLike.navigator
          : typeof navigator !== 'undefined'
            ? navigator
            : null
      try {
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
          await nav.clipboard.writeText(value)
          return true
        }
      } catch {
        // Fall through to the textarea fallback.
      }
      try {
        const doc =
          windowLike && windowLike.document
            ? windowLike.document
            : typeof document !== 'undefined'
              ? document
              : null
        if (!doc || typeof doc.createElement !== 'function' || !doc.body) return false
        const area = doc.createElement('textarea')
        area.value = value
        if (typeof area.setAttribute === 'function') area.setAttribute('readonly', '')
        if (area.style) {
          area.style.position = 'fixed'
          area.style.opacity = '0'
        }
        doc.body.appendChild(area)
        let ok = false
        try {
          if (typeof area.select === 'function') area.select()
          ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false
        } finally {
          if (doc.body && typeof doc.body.removeChild === 'function') {
            doc.body.removeChild(area)
          }
        }
        return Boolean(ok)
      } catch {
        return false
      }
    },
  }
}

export function createTimers(windowLike) {
  const set =
    windowLike && typeof windowLike.setInterval === 'function'
      ? windowLike.setInterval.bind(windowLike)
      : globalThis.setInterval.bind(globalThis)
  const clear =
    windowLike && typeof windowLike.clearInterval === 'function'
      ? windowLike.clearInterval.bind(windowLike)
      : globalThis.clearInterval.bind(globalThis)
  return {
    setInterval(fn, ms) {
      const id = set(fn, ms)
      return () => clear(id)
    },
  }
}

const injectedStyles = new WeakMap()

export function injectStyles(documentLike, css) {
  if (
    !documentLike ||
    typeof documentLike.createElement !== 'function' ||
    !documentLike.head ||
    typeof documentLike.head.appendChild !== 'function' ||
    typeof css !== 'string'
  ) {
    return () => {}
  }
  let seen = injectedStyles.get(documentLike)
  if (!seen) {
    seen = new Set()
    injectedStyles.set(documentLike, seen)
  }
  if (seen.has(css)) return () => {}
  seen.add(css)

  const element = documentLike.createElement('style')
  if (typeof element.setAttribute === 'function') {
    element.setAttribute('data-hermes-preview', '')
  } else {
    element['data-hermes-preview'] = ''
  }
  element.textContent = css
  documentLike.head.appendChild(element)
  return () => {
    seen.delete(css)
    if (element.parentNode && typeof element.parentNode.removeChild === 'function') {
      element.parentNode.removeChild(element)
    } else if (typeof documentLike.head.removeChild === 'function') {
      documentLike.head.removeChild(element)
    }
  }
}

function resolveBaseHref(windowLike) {
  const location = windowLike && windowLike.location
  if (location && typeof location.href === 'string' && location.href) return location.href
  return 'http://localhost/'
}

function resolveOrigin(windowLike, baseHref) {
  const location = windowLike && windowLike.location
  if (location && typeof location.origin === 'string' && location.origin) return location.origin
  try {
    return new URL(baseHref).origin
  } catch {
    return 'http://localhost'
  }
}

function apiBasePath(apiBase, baseHref) {
  if (typeof apiBase !== 'string' || apiBase.trim() === '') return null
  try {
    const parsed = new URL(apiBase.trim(), baseHref)
    let pathname = parsed.pathname || '/'
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '')
    return pathname
  } catch {
    return null
  }
}

function matchApiUrl(value, apiBase, baseHref, origin) {
  if (!value || !apiBase) return null
  let parsed
  try {
    parsed = new URL(value, baseHref)
  } catch {
    return null
  }
  if (parsed.origin !== origin) return null
  const basePath = apiBasePath(apiBase, baseHref)
  if (!basePath) return null
  if (basePath !== '/') {
    if (parsed.pathname !== basePath && !parsed.pathname.startsWith(`${basePath}/`)) return null
  }
  return { pathname: parsed.pathname || '/', search: parsed.search }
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
} = {}) {
  if (mode === 'static' && !(definition && definition.staticBackend)) {
    throw new PreviewRuntimeError('preview definition is missing staticBackend')
  }

  let resolvedStorage = storage
  if (resolvedStorage === undefined) {
    try {
      resolvedStorage = windowLike ? windowLike.localStorage : undefined
    } catch {
      resolvedStorage = undefined
    }
  }
  if (!resolvedStorage) resolvedStorage = memoryStorage()
  const safeStorage = createSafeStorage(resolvedStorage)

  let engine = null
  if (mode === 'static') {
    engine = createStaticEngine({
      backend: definition.staticBackend,
      config,
      dataset,
      scenarios: definition.scenarios,
      storage: resolvedStorage,
      download,
      now,
    })
  }

  const rest =
    mode === 'static'
      ? createStaticRest(engine)
      : createDevRest((config && config.apiBase) || '', fetchImpl)
  const clipboard = createClipboard(windowLike)
  const timers = createTimers(windowLike)
  const documentLike =
    windowLike && windowLike.document
      ? windowLike.document
      : typeof document !== 'undefined'
        ? document
        : null

  const services = {
    rest,
    host,
    icons,
    queryClient,
    config,
    storage: safeStorage,
    clipboard,
    timers,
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

  const hooks = typeof definition?.setup === 'function' ? definition.setup(services) : {}
  const hookMap = hooks && typeof hooks === 'object' ? hooks : {}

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
    const previousOpen = windowLike.open
    const baseHref = resolveBaseHref(windowLike)
    const origin = resolveOrigin(windowLike, baseHref)
    const apiBase = config && config.apiBase
    const wrapper = function open(url, target, features) {
      const match = matchApiUrl(String(url ?? ''), apiBase, baseHref, origin)
      if (match) {
        try {
          const pending = engine.request(`${match.pathname}${match.search}`, { method: 'GET' })
          if (pending && typeof pending.catch === 'function') pending.catch(() => {})
        } catch {
          // The static engine reports failures through its own state; window.open stays synchronous.
        }
        return null
      }
      if (typeof previousOpen === 'function') {
        return previousOpen.call(windowLike, url, target, features)
      }
      return null
    }
    windowLike.open = wrapper
    return () => {
      windowLike.open = previousOpen
    }
  }

  return {
    rest,
    services,
    emit,
    getScenario,
    resetScenario,
    installOpenInterception,
  }
}
