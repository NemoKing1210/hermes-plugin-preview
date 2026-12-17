import { atom } from '../core/state.js'

export function createNetworkLog({ limit = 100, now = () => Date.now() } = {}) {
  const max = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.trunc(Number(limit)) : 100
  let entries = []
  let seq = 0
  let replayFn = null
  const listAtom = atom([])

  function publish(next) {
    entries = next
    listAtom.set(entries)
  }

  function start({ path, method = 'GET', body } = {}) {
    seq += 1
    const id = `request-${seq}`
    const entry = {
      id,
      path: String(path || ''),
      method: String(method || 'GET').toUpperCase(),
      body,
      startedAt: now(),
      durationMs: 0,
      status: 'pending',
    }
    const next = [...entries, entry]
    publish(next.length > max ? next.slice(next.length - max) : next)
    return id
  }

  function finish(id, { result, error } = {}) {
    const index = entries.findIndex((entry) => entry.id === id)
    if (index < 0) return undefined
    const previous = entries[index]
    const entry = {
      ...previous,
      durationMs: Math.max(0, now() - previous.startedAt),
      status: error === undefined ? 'ok' : 'error',
    }
    if (error === undefined) entry.result = result
    else entry.error = error
    const next = entries.slice()
    next[index] = entry
    publish(next)
    return entry
  }

  function list() {
    return entries
  }

  function get(id) {
    return entries.find((entry) => entry.id === id)
  }

  function clear() {
    publish([])
  }

  function setReplay(fn) {
    replayFn = typeof fn === 'function' ? fn : null
  }

  function replay(id) {
    const entry = get(id)
    if (!entry || !replayFn) return undefined
    return replayFn({ path: entry.path, method: entry.method, body: entry.body })
  }

  return {
    atom: listAtom,
    start,
    finish,
    list,
    get,
    clear,
    setReplay,
    replay,
    subscribe: (listener) => listAtom.subscribe(listener),
  }
}
