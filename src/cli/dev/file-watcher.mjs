import { watch } from 'node:fs'
import { basename, dirname } from 'node:path'

/**
 * Watch a set of files grouped by directory and debounce change notifications.
 *
 * `targets` is an array of `{ path, kind }`. The callback receives a `Set` of changed kinds.
 * Watching the parent directory (instead of the file itself) survives atomic editor saves and
 * also detects files that are created after startup.
 */
export function createFileWatcher(targets, onChange, { debounceMs = 100, onError } = {}) {
  const groups = new Map()
  for (const target of targets) {
    const dir = dirname(target.path)
    const name = basename(target.path)
    if (!groups.has(dir)) groups.set(dir, new Map())
    const names = groups.get(dir)
    if (!names.has(name)) names.set(name, new Set())
    names.get(name).add(target.kind)
  }

  const watchers = []
  let pending = new Set()
  let timer = null
  let closed = false

  function flush() {
    timer = null
    if (closed || pending.size === 0) return
    const kinds = pending
    pending = new Set()
    try {
      onChange(kinds)
    } catch (error) {
      if (onError) onError(error)
    }
  }

  function schedule(kinds) {
    for (const kind of kinds) pending.add(kind)
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, debounceMs)
  }

  for (const [dir, names] of groups) {
    try {
      const watcher = watch(dir, (eventType, filename) => {
        if (closed) return
        const name = filename == null ? '' : String(filename)
        if (!name) {
          for (const kinds of names.values()) schedule(kinds)
          return
        }
        const kinds = names.get(name)
        if (kinds) schedule(kinds)
      })
      watcher.on('error', (error) => {
        if (!closed && onError) onError(error)
      })
      watchers.push(watcher)
    } catch (error) {
      if (onError) onError(error)
    }
  }

  return {
    close() {
      if (closed) return
      closed = true
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      for (const watcher of watchers) {
        try {
          watcher.close()
        } catch {
          // ignore
        }
      }
      watchers.length = 0
    },
  }
}
