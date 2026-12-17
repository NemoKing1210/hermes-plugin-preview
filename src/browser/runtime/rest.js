export function createDevRest(apiBase, fetchImpl = fetch, { getNow } = {}) {
  return async function rest(path, opts = {}) {
    const method = opts.method || 'GET'
    const headers = {}
    let body
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }
    if (typeof getNow === 'function') {
      try {
        const now = getNow()
        if (now instanceof Date && !Number.isNaN(now.getTime())) {
          headers['X-Preview-Now'] = now.toISOString()
        }
      } catch {
        // The header is best-effort.
      }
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

export function createRestPipeline(baseRest) {
  const middleware = []
  const dispatchToBase = (request, opts) => {
    const nextOptions = { ...(opts || {}), method: request.method }
    if (request.body === undefined) delete nextOptions.body
    else nextOptions.body = request.body
    return baseRest(request.path, nextOptions)
  }
  function run(index, request, opts) {
    if (index >= middleware.length) return dispatchToBase(request, opts)
    const fn = middleware[index]
    return fn(request, (nextRequest) => run(index + 1, nextRequest || request, opts))
  }
  function pipeline(path, opts = {}) {
    const request = {
      path: String(path),
      method: String((opts && opts.method) || 'GET').toUpperCase(),
      body: opts ? opts.body : undefined,
    }
    return Promise.resolve().then(() => run(0, request, opts))
  }
  pipeline.use = (fn) => {
    if (typeof fn !== 'function') throw new Error('rest middleware must be a function')
    middleware.push(fn)
    return () => {
      const index = middleware.indexOf(fn)
      if (index >= 0) middleware.splice(index, 1)
    }
  }
  return pipeline
}
