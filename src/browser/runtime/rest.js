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
