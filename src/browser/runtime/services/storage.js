export function createSafeStorage(storageLike) {
  const keys = () => {
    try {
      if (!storageLike) return []
      if (typeof storageLike.keys === 'function') {
        const value = storageLike.keys()
        return Array.isArray(value) ? value.map(String) : []
      }
      if (typeof storageLike.key !== 'function') return []
      const length = Number(storageLike.length)
      if (!Number.isFinite(length) || length <= 0) return []
      const out = []
      for (let index = 0; index < length; index += 1) {
        const key = storageLike.key(index)
        if (typeof key === 'string') out.push(key)
      }
      return out
    } catch {
      return []
    }
  }
  return {
    keys,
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
          return true
        }
      } catch {
        // Storage may be unavailable (quota, private mode); writes are best-effort.
      }
      return false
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
    getJSON(key, fallback = null) {
      const raw = this.getItem(key)
      if (raw === null || raw === undefined) return fallback
      try {
        return JSON.parse(raw)
      } catch {
        return fallback
      }
    },
    setJSON(key, value) {
      try {
        return this.setItem(key, JSON.stringify(value))
      } catch {
        return false
      }
    },
    clear(prefix) {
      for (const key of keys()) {
        if (prefix && !String(key).startsWith(prefix)) continue
        this.removeItem(key)
      }
    },
  }
}

export function createMemoryStorage() {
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
    keys() {
      return [...store.keys()]
    },
  }
}
