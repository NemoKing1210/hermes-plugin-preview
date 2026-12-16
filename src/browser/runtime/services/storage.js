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
  }
}
