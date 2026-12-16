let restRef = null
let apiRef = null

export function setRest(fn) {
  restRef = fn
  apiRef = null
}

export function getApi() {
  if (!apiRef) {
    apiRef = createApi((path, opts) => {
      if (!restRef) return Promise.reject(new Error('plugin is not ready'))
      return restRef(path, opts)
    })
  }
  return apiRef
}

export function createApi(rest) {
  const call = (path, opts) => rest(path, opts)
  return {
    items: () => call('/items'),
    addItem: (name) => call('/items', { method: 'POST', body: { name } }),
    health: () => call('/health'),
  }
}
