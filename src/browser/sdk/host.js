import { atom } from '../core/state.js'
import { $route, pushToast } from '../core/state.js'

// -- host -------------------------------------------------------------------

export function pluginSettingsHref(pluginId, page) {
  const params = new URLSearchParams({ tab: 'plugins', plugin: String(pluginId || '') })
  if (page) params.set('ppage', String(page))
  return `/settings?${params.toString()}`
}

const defaultImplementations = {
  notify({ kind, message } = {}) {
    pushToast(kind, message)
  },
  navigate(path) {
    const url = new URL(String(path || '/'), 'http://preview.local')
    const params = {}
    for (const [key, value] of url.searchParams.entries()) {
      if (!key.startsWith('p_')) continue
      const name = key.slice(2)
      if (!name || !value) continue
      params[name] = value
    }
    if (url.pathname.startsWith('/settings')) {
      const section = url.searchParams.get('ppage') || 'account'
      $route.set({ view: 'settings', section, params })
      return
    }
    $route.set({ view: 'page', section: 'general', params })
  },
  openExternal(url) {
    if (!url) return false
    try {
      window.open(String(url), '_blank', 'noopener,noreferrer')
    } catch {
      return false
    }
    return true
  },
}

let overrides = {}
let hostSeq = 0
const hostLogAtom = atom([])

export const hostLog = {
  atom: hostLogAtom,
  list: () => hostLogAtom.get(),
  clear: () => hostLogAtom.set([]),
  subscribe: (listener) => hostLogAtom.subscribe(listener),
}

export function resetHostLog() {
  hostLogAtom.set([])
}

function record(kind, args) {
  hostSeq += 1
  const entry = { id: `host-${hostSeq}`, kind, args, at: Date.now() }
  const next = [...hostLogAtom.get(), entry]
  hostLogAtom.set(next.length > 200 ? next.slice(next.length - 200) : next)
}

function invoke(kind, args) {
  record(kind, args)
  const impl = overrides[kind] || defaultImplementations[kind]
  return impl(...args)
}

export const host = {
  notify(...args) {
    return invoke('notify', args)
  },
  navigate(...args) {
    return invoke('navigate', args)
  },
  openExternal(...args) {
    return invoke('openExternal', args)
  },
}

export function resetHost(hostOverrides = {}, { clearLog = true } = {}) {
  overrides = {}
  if (hostOverrides && typeof hostOverrides === 'object') {
    for (const [key, value] of Object.entries(hostOverrides)) {
      if (value !== undefined) overrides[key] = value
    }
  }
  if (clearLog) resetHostLog()
}
