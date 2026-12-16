import { useCallback, useEffect, useRef, useState } from 'react'

// -- query layer ------------------------------------------------------------

const queryCache = new Map()
const activeQueries = new Map()

function publishQuery(key, next) {
  queryCache.set(key, next)
  const entries = activeQueries.get(key)
  if (!entries) return
  for (const entry of entries) entry.listener(next)
}

function keyMatches(queryKey, prefix) {
  if (prefix === undefined) return true
  const target = Array.isArray(prefix) ? prefix : [prefix]
  if (!Array.isArray(queryKey) || queryKey.length < target.length) return false
  for (let index = 0; index < target.length; index += 1) {
    if (JSON.stringify(queryKey[index]) !== JSON.stringify(target[index])) return false
  }
  return true
}

export const queryClient = {
  invalidateQueries(filters = {}) {
    const prefix =
      filters && Object.prototype.hasOwnProperty.call(filters, 'queryKey')
        ? filters.queryKey
        : undefined
    const calls = []
    for (const [rawKey, entries] of activeQueries.entries()) {
      let parsed
      try {
        parsed = JSON.parse(rawKey)
      } catch {
        continue
      }
      if (!keyMatches(parsed, prefix)) continue
      const first = entries.values().next().value
      if (first) calls.push(first.refetch())
    }
    return Promise.all(calls)
  },
  setQueryData(key, updater) {
    const rawKey = JSON.stringify(key)
    const previous = queryCache.get(rawKey)?.data
    const next = typeof updater === 'function' ? updater(previous) : updater
    publishQuery(rawKey, { data: next, error: null, isPending: false })
    return next
  },
}

export function useQuery({ queryKey, queryFn, enabled = true, refetchInterval }) {
  const key = JSON.stringify(queryKey)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const fnRef = useRef(queryFn)
  fnRef.current = queryFn
  const intervalRef = useRef(refetchInterval)
  intervalRef.current = refetchInterval

  const [state, setState] = useState(() => {
    const cached = queryCache.get(key)
    return cached
      ? { key, ...cached }
      : { key, data: undefined, error: null, isPending: Boolean(enabled) }
  })

  const refetch = useCallback(async () => {
    if (!enabledRef.current) return undefined
    try {
      const data = await fnRef.current()
      const next = { data, error: null, isPending: false }
      publishQuery(key, next)
      return data
    } catch (error) {
      const previous = queryCache.get(key) || { data: undefined, isPending: false }
      publishQuery(key, { ...previous, error, isPending: false })
      return undefined
    }
  }, [key])

  useEffect(() => {
    const entry = { listener: (next) => setState({ key, ...next }), refetch }
    if (!activeQueries.has(key)) activeQueries.set(key, new Set())
    activeQueries.get(key).add(entry)
    const cached = queryCache.get(key)
    if (cached) setState({ key, ...cached })
    return () => {
      const entries = activeQueries.get(key)
      if (!entries) return
      entries.delete(entry)
      if (!entries.size) activeQueries.delete(key)
    }
  }, [key, refetch])

  useEffect(() => {
    if (!enabled) return undefined
    if (!queryCache.has(key)) {
      setState((current) => ({ ...current, key, isPending: true }))
    }
    let cancelled = false
    let timer = null
    const schedule = () => {
      if (cancelled) return
      const interval =
        typeof intervalRef.current === 'function'
          ? intervalRef.current({ state: { data: queryCache.get(key)?.data } })
          : intervalRef.current
      if (interval) {
        timer = setTimeout(async () => {
          if (cancelled) return
          await refetch()
          schedule()
        }, interval)
      }
    }
    const run = async () => {
      if (cancelled) return
      await refetch()
      schedule()
    }
    void run()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [key, enabled, refetch])

  const current =
    state.key === key
      ? state
      : queryCache.has(key)
        ? { key, ...queryCache.get(key) }
        : { key, data: undefined, error: null, isPending: Boolean(enabled) }

  return {
    data: current.data,
    error: current.error,
    isPending: Boolean(current.isPending),
    refetch,
  }
}
