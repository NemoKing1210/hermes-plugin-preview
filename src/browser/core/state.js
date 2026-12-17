export function atom(initial) {
  let value = initial
  const listeners = new Set()
  return {
    get: () => value,
    set(next) {
      const resolved = typeof next === 'function' ? next(value) : next
      if (Object.is(resolved, value)) return
      value = resolved
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const $locale = atom('en')

export const $route = atom({ view: 'page', section: 'general', params: {} })

export const $toasts = atom([])

let toastSeq = 0

export function pushToast(kind, message) {
  if (!message) return
  const id = ++toastSeq
  $toasts.set([...$toasts.get(), { id, kind: kind || 'info', message: String(message) }])
  setTimeout(() => {
    $toasts.set($toasts.get().filter((item) => item.id !== id))
  }, 3800)
}
