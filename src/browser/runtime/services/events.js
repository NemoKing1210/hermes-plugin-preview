export function createEventBus({ onError } = {}) {
  const listeners = new Map()

  function add(type, listener, once) {
    if (typeof type !== 'string' || !type.trim()) {
      throw new Error('Event type must be a non-empty string')
    }
    if (typeof listener !== 'function') throw new Error('Event listener must be a function')
    if (!listeners.has(type)) listeners.set(type, new Set())
    const entry = { listener, once: Boolean(once) }
    listeners.get(type).add(entry)
    const dispose = () => {
      const set = listeners.get(type)
      if (!set) return
      set.delete(entry)
      if (set.size === 0) listeners.delete(type)
    }
    return dispose
  }

  function on(type, listener) {
    return add(type, listener, false)
  }

  function once(type, listener) {
    return add(type, listener, true)
  }

  function emit(type, payload) {
    if (typeof type !== 'string' || !type.trim()) {
      throw new Error('Event type must be a non-empty string')
    }
    const set = listeners.get(type)
    if (!set || set.size === 0) return
    const snapshot = [...set]
    for (const entry of snapshot) {
      if (!set.has(entry)) continue
      if (entry.once) set.delete(entry)
      try {
        entry.listener(payload)
      } catch (error) {
        if (typeof onError === 'function') onError(error, { type, payload })
      }
    }
    if (set.size === 0 && listeners.get(type) === set) listeners.delete(type)
  }

  function listenerCount(type) {
    return listeners.get(type)?.size || 0
  }

  function clear() {
    listeners.clear()
  }

  return { on, once, emit, listenerCount, clear }
}
