function resolveBaseHref(windowLike) {
  const location = windowLike && windowLike.location
  if (location && typeof location.href === 'string' && location.href) return location.href
  return 'http://localhost/'
}

function resolveOrigin(windowLike, baseHref) {
  const location = windowLike && windowLike.location
  if (location && typeof location.origin === 'string' && location.origin) return location.origin
  try {
    return new URL(baseHref).origin
  } catch {
    return 'http://localhost'
  }
}

function apiBasePath(apiBase, baseHref) {
  if (typeof apiBase !== 'string' || apiBase.trim() === '') return null
  try {
    const parsed = new URL(apiBase.trim(), baseHref)
    let pathname = parsed.pathname || '/'
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '')
    return pathname
  } catch {
    return null
  }
}

export function matchApiUrl(value, apiBase, baseHref, origin) {
  if (!value || !apiBase) return null
  let parsed
  try {
    parsed = new URL(value, baseHref)
  } catch {
    return null
  }
  if (parsed.origin !== origin) return null
  const basePath = apiBasePath(apiBase, baseHref)
  if (!basePath) return null
  if (basePath !== '/') {
    if (parsed.pathname !== basePath && !parsed.pathname.startsWith(`${basePath}/`)) return null
  }
  return { pathname: parsed.pathname || '/', search: parsed.search }
}

/**
 * Route same-origin window.open calls under `apiBase` through the static engine.
 * Returns a disposer that restores the original window.open.
 */
export function installOpenInterception({ windowLike, config, engine }) {
  if (!windowLike) return () => {}
  const previousOpen = windowLike.open
  const baseHref = resolveBaseHref(windowLike)
  const origin = resolveOrigin(windowLike, baseHref)
  const apiBase = config && config.apiBase
  const wrapper = function open(url, target, features) {
    const match = matchApiUrl(String(url ?? ''), apiBase, baseHref, origin)
    if (match) {
      try {
        const pending = engine.request(`${match.pathname}${match.search}`, { method: 'GET' })
        if (pending && typeof pending.catch === 'function') pending.catch(() => {})
      } catch {
        // The static engine reports failures through its own state; window.open stays synchronous.
      }
      return null
    }
    if (typeof previousOpen === 'function') {
      return previousOpen.call(windowLike, url, target, features)
    }
    return null
  }
  windowLike.open = wrapper
  return () => {
    windowLike.open = previousOpen
  }
}
