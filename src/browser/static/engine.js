import { reply, triggerDownload } from './downloads.js'
import { PreviewApiError } from './backend.js'
import { cloneValue, isPlainObject } from '../core/utils.js'

export { PreviewApiError, defineStaticBackend } from './backend.js'

/**
 * Normalize a stored envelope into a usable object or null.
 *
 * @param {unknown} value
 * @returns {{ version: number, scenario: string, state: Record<string, unknown> } | null}
 */
function parseEnvelope(value) {
  if (!isPlainObject(value)) return null
  const { version, scenario, state } = value
  if (typeof version !== 'number' || !Number.isFinite(version)) return null
  if (typeof scenario !== 'string' || scenario.trim() === '') return null
  if (!isPlainObject(state)) return null
  return { version, scenario, state }
}

/**
 * Strip config.apiBase from a pathname.
 *
 * @param {string} pathname
 * @param {string | undefined} apiBase
 * @returns {string}
 */
function stripApiBase(pathname, apiBase) {
  if (typeof apiBase !== 'string' || apiBase.trim() === '') return pathname

  let basePath = apiBase.trim()
  try {
    basePath = new URL(basePath, 'http://preview.invalid').pathname
  } catch {
    // Keep the raw string when it cannot be parsed as a URL or path.
  }
  basePath = basePath.replace(/\/+$/, '')
  if (basePath === '' || basePath === '/') return pathname

  if (pathname === basePath) return '/'
  if (pathname.startsWith(`${basePath}/`)) {
    return pathname.slice(basePath.length) || '/'
  }
  return pathname
}

/**
 * Normalize an incoming request path and query string.
 *
 * @param {string} rawPath
 * @param {string | undefined} apiBase
 * @returns {{ path: string, query: URLSearchParams }}
 */
function normalizeRequest(rawPath, apiBase) {
  let url
  try {
    url = new URL(String(rawPath ?? ''), 'http://preview.invalid')
  } catch {
    url = new URL('/', 'http://preview.invalid')
  }

  let pathname = url.pathname || '/'
  pathname = stripApiBase(pathname, apiBase)
  if (!pathname.startsWith('/')) pathname = `/${pathname}`

  return { path: pathname, query: new URLSearchParams(url.search) }
}

/**
 * @param {unknown} error
 * @returns {PreviewApiError}
 */
function normalizeError(error) {
  if (error instanceof PreviewApiError) return error
  const wrapped = new PreviewApiError('unknown', { status: 500 })
  wrapped.cause = error
  return wrapped
}

/**
 * Create the universal static backend engine.
 *
 * @param {Object} [options]
 * @param {StaticBackendDefinition} options.backend
 * @param {{ storageKey?: string, apiBase?: string }} [options.config]
 * @param {{ scenarios?: Record<string, unknown> }} [options.dataset]
 * @param {Array<string | { id: string }>} [options.scenarios]
 * @param {{ getItem(key: string): string | null, setItem(key: string, value: string): void } | undefined | null} [options.storage]
 * @param {(payload: { filename: string, contentType: string, content: string | ArrayBufferView }) => unknown} [options.download]
 * @param {() => Date} [options.now]
 */
export function createStaticEngine(options = {}) {
  const {
    backend,
    config = {},
    dataset = { scenarios: {} },
    scenarios = [],
    download = triggerDownload,
    now = () => new Date(),
  } = options ?? {}

  if (
    !isPlainObject(backend) ||
    typeof backend.reset !== 'function' ||
    typeof backend.handle !== 'function'
  ) {
    throw new Error('createStaticEngine requires a static backend with reset and handle')
  }

  let storage = options.storage
  if (storage === undefined) {
    try {
      storage = globalThis.localStorage
    } catch {
      storage = undefined
    }
  }

  const storageKey = `${config?.storageKey ?? 'hermes-preview'}-backend`
  const scenarioIds = (Array.isArray(scenarios) ? scenarios : [])
    .map((entry) => (typeof entry === 'string' ? entry : entry && entry.id))
    .filter((id) => typeof id === 'string' && id.trim() !== '')
  const defaultScenario = scenarioIds[0] || 'demo'

  const helpers = Object.freeze({
    clone: cloneValue,
    now() {
      const value = now()
      return value instanceof Date ? value : new Date(/** @type {string | number} */ (value))
    },
  })

  const apiBase = config?.apiBase ?? options.apiBase

  let currentScenario = defaultScenario
  let currentState = {}
  let initError = null

  function persist() {
    if (!storage) return
    try {
      storage.setItem(
        storageKey,
        JSON.stringify({
          version: backend.version,
          scenario: currentScenario,
          state: currentState,
        })
      )
    } catch {
      // Storage may be unavailable (quota, private mode); state stays in memory.
    }
  }

  /**
   * @param {Record<string, unknown>} extra
   */
  function makeContext(extra = {}) {
    const scenario = typeof extra.scenario === 'string' ? extra.scenario : currentScenario
    return {
      dataset,
      scenario,
      reply,
      error: (code, errorOptions) => new PreviewApiError(code, errorOptions),
      helpers,
      ...extra,
    }
  }

  /**
   * @param {string} scenarioId
   */
  async function performReset(scenarioId) {
    const id = scenarioId === undefined || scenarioId === null ? defaultScenario : scenarioId
    const ctx = makeContext({ scenario: id })
    const initial = await backend.reset(id, ctx)
    currentState = initial === undefined ? {} : cloneValue(initial)
    currentScenario = id
    persist()
  }

  async function load() {
    let raw = null
    try {
      raw = storage ? storage.getItem(storageKey) : null
    } catch {
      raw = null
    }

    let parsed = null
    if (typeof raw === 'string' && raw.length > 0) {
      try {
        parsed = JSON.parse(raw)
      } catch {
        parsed = null
      }
    }

    const envelope = parseEnvelope(parsed)
    if (!envelope) {
      await performReset(defaultScenario)
      return
    }

    if (scenarioIds.length > 0 && !scenarioIds.includes(envelope.scenario)) {
      await performReset(defaultScenario)
      return
    }

    if (envelope.version > backend.version) {
      await performReset(defaultScenario)
      return
    }

    if (envelope.version < backend.version) {
      if (typeof backend.migrate !== 'function') {
        await performReset(defaultScenario)
        return
      }
      try {
        const migrated = await backend.migrate(cloneValue(envelope.state), envelope.version)
        currentScenario = envelope.scenario
        currentState = migrated === undefined ? {} : cloneValue(migrated)
        persist()
      } catch {
        await performReset(defaultScenario)
      }
      return
    }

    currentScenario = envelope.scenario
    currentState = cloneValue(envelope.state)
  }

  const initPromise = load().catch((error) => {
    initError = error
  })

  async function ready() {
    await initPromise
    if (initError) throw normalizeError(initError)
  }

  return {
    async state() {
      await ready()
      return { scenario: currentScenario }
    },

    async reset(scenario) {
      await ready()
      await performReset(scenario)
    },

    async request(path, opts = {}) {
      await ready()
      const { method = 'GET', body } = opts ?? {}
      const normalized = normalizeRequest(path, apiBase)
      const snapshot = cloneValue(currentState)
      const ctx = makeContext({
        method: String(method).toUpperCase(),
        path: normalized.path,
        query: normalized.query,
        body,
        state: currentState,
      })

      try {
        const result = await backend.handle(ctx)
        const payload = await handleReply(result)
        currentState = ctx.state === undefined ? {} : cloneValue(ctx.state)
        persist()
        return payload
      } catch (error) {
        currentState = snapshot
        throw normalizeError(error)
      }
    },
  }

  async function handleReply(result) {
    if (!isPlainObject(result) || typeof result.__previewReply !== 'string') {
      return result
    }

    if (result.__previewReply === 'download' || result.__previewReply === 'bytes') {
      await download({
        filename: result.filename,
        contentType: result.contentType,
        content: result.content,
      })
      return null
    }

    if (result.__previewReply === 'status') {
      if (result.status < 400) return result.body
      const body = isPlainObject(result.body) ? result.body : {}
      throw new PreviewApiError(body.code || 'request_failed', {
        status: result.status,
        params: body.params || {},
        detail: body.detail ?? null,
      })
    }

    return result
  }
}
