import { $route, pushToast } from '../core/state.js'

// -- host -------------------------------------------------------------------

export function pluginSettingsHref(pluginId, page) {
  const params = new URLSearchParams({ tab: 'plugins', plugin: String(pluginId || '') })
  if (page) params.set('ppage', String(page))
  return `/settings?${params.toString()}`
}

const defaultHost = {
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

export const host = { ...defaultHost }

export function resetHost(overrides = {}) {
  for (const key of Object.keys(host)) {
    if (!Object.prototype.hasOwnProperty.call(defaultHost, key)) delete host[key]
  }
  Object.assign(host, defaultHost)
  if (overrides && typeof overrides === 'object') {
    for (const [key, value] of Object.entries(overrides)) {
      if (value !== undefined) host[key] = value
    }
  }
}
