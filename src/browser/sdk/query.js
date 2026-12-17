import { useCallback, useEffect, useRef, useState } from 'react'

// -- query layer ------------------------------------------------------------

const queryCache = new Map()
const activeQueries = new Map()

function publishQuery(key, next) {
  const entry = { ...next }
  if (entry.data !== undefined) entry.updatedAt = Date.now()
  queryCache.set(key, entry)
  const entries = activeQueries.get(key)
  if (!entries) return
  for (const active of entries.values()) active.listener(entry)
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

function matchingCacheKeys(filters = {}) {
  const prefix =
    filters && Object.prototype.hasOwnProperty.call(filters, 'queryKey')
      ? filters.queryKey
      : undefined
  const keys = []
  for (const rawKey of queryCache.keys()) {
    let parsed
    try {
      parsed = JSON.parse(rawKey)
    } catch {
      continue
    }
    if (keyMatches(parsed, prefix)) keys.push(rawKey)
  }
  return keys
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
  getQueryData(key) {
    return queryCache.get(JSON.stringify(key))?.data
  },
  removeQueries(filters = {}) {
    for (const rawKey of matchingCacheKeys(filters)) {
      queryCache.delete(rawKey)
      const entries = activeQueries.get(rawKey)
      if (!entries) continue
      for (const active of entries.values()) {
        active.listener({ data: undefined, error: null, isPending: true })
      }
    }
  },
  clear() {
    queryCache.clear()
    for (const entries of activeQueries.values()) {
      for (const active of entries.values()) {
        active.listener({ data: undefined, error: null, isPending: true })
      }
    }
  },
}

export async function runQueryWithRetry(queryFn, { retry = 0, retryDelay = 0 } = {}) {
  let remaining = Number.isFinite(Number(retry)) ? Math.max(0, Math.trunc(Number(retry))) : 0
  let attempt = 0
  for (;;) {
    try {
      return await queryFn()
    } catch (error) {
      if (attempt >= remaining) throw error
      attempt += 1
      if (Number(retryDelay) > 0) {
        await new Promise((resolve) => setTimeout(resolve, Number(retryDelay)))
      }
    }
  }
}

export function useQuery({
  queryKey,
  queryFn,
  enabled = true,
  refetchInterval,
  initialData,
  staleTime = 0,
  retry = 0,
  retryDelay = 0,
}) {
  const key = JSON.stringify(queryKey)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const fnRef = useRef(queryFn)
  fnRef.current = queryFn
  const intervalRef = useRef(refetchInterval)
  intervalRef.current = refetchInterval
  const retryRef = useRef(retry)
  retryRef.current = retry
  const retryDelayRef = useRef(retryDelay)
  retryDelayRef.current = retryDelay

  const [state, setState] = useState(() => {
    const cached = queryCache.get(key)
    if (cached) return { key, ...cached }
    return {
      key,
      data: initialData,
      error: null,
      isPending: Boolean(enabled) && initialData === undefined,
      isFetching: false,
    }
  })

  const setFetching = useCallback((isFetching) => {
    setState((current) =>
      current.isFetching === isFetching ? current : { ...current, isFetching }
    )
  }, [])

  const refetch = useCallback(async () => {
    if (!enabledRef.current) return undefined
    setFetching(true)
    try {
      const data = await runQueryWithRetry(() => fnRef.current(), {
        retry: retryRef.current,
        retryDelay: retryDelayRef.current,
      })
      const next = { data, error: null, isPending: false, isFetching: false }
      publishQuery(key, next)
      return data
    } catch (error) {
      const previous = queryCache.get(key) || { data: initialData, isPending: false }
      publishQuery(key, { ...previous, error, isPending: false, isFetching: false })
      return undefined
    } finally {
      setFetching(false)
    }
  }, [key, initialData, setFetching])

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
      setState((current) => ({
        ...current,
        key,
        data: current.data !== undefined ? current.data : initialData,
        isPending: current.data === undefined && initialData === undefined,
      }))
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
      const cached = queryCache.get(key)
      const fresh = cached && staleTime > 0 && Date.now() - (cached.updatedAt || 0) < staleTime
      if (!fresh) await refetch()
      schedule()
    }
    void run()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [key, enabled, refetch, initialData, staleTime])

  const current =
    state.key === key
      ? state
      : queryCache.has(key)
        ? { key, ...queryCache.get(key) }
        : {
            key,
            data: initialData,
            error: null,
            isPending: Boolean(enabled) && initialData === undefined,
          }

  return {
    data: current.data,
    error: current.error,
    isPending: Boolean(current.isPending),
    isFetching: Boolean(current.isFetching),
    refetch,
  }
}

export function createMutationRunner({ mutationFn, onSuccess, onError, onSettled } = {}) {
  let state = { data: undefined, error: null, isPending: false, isSuccess: false }
  const listeners = new Set()
  const setState = (next) => {
    state = next
    for (const listener of listeners) listener(state)
  }
  async function run(variables) {
    setState({ data: state.data, error: null, isPending: true, isSuccess: false })
    let data
    let error = null
    try {
      data = await mutationFn(variables)
    } catch (caught) {
      error = caught
    }
    if (!error) {
      if (typeof onSuccess === 'function') {
        try {
          await onSuccess(data, variables)
        } catch (caught) {
          error = caught
        }
      }
    }
    if (error) {
      setState({ data: state.data, error, isPending: false, isSuccess: false })
      if (typeof onError === 'function') {
        try {
          await onError(error, variables)
        } catch {
          // Error callbacks must not leave the mutation pending.
        }
      }
    } else {
      setState({ data, error: null, isPending: false, isSuccess: true })
    }
    if (typeof onSettled === 'function') {
      try {
        await onSettled(error ? undefined : data, error, variables)
      } catch (caught) {
        if (!error) error = caught
      }
    }
    if (error) throw error
    return data
  }
  return {
    run,
    reset: () => setState({ data: undefined, error: null, isPending: false, isSuccess: false }),
    getState: () => ({ ...state }),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function useMutation({ mutationFn, onSuccess, onError, onSettled } = {}) {
  const [state, setState] = useState({
    data: undefined,
    error: null,
    isPending: false,
    isSuccess: false,
  })
  const optionsRef = useRef({ mutationFn, onSuccess, onError, onSettled })
  optionsRef.current = { mutationFn, onSuccess, onError, onSettled }
  const runnerRef = useRef(null)
  const getRunner = () =>
    createMutationRunner({
      mutationFn: (variables) => optionsRef.current.mutationFn(variables),
      onSuccess: (data, variables) => optionsRef.current.onSuccess?.(data, variables),
      onError: (error, variables) => optionsRef.current.onError?.(error, variables),
      onSettled: (data, error, variables) => optionsRef.current.onSettled?.(data, error, variables),
    })
  if (!runnerRef.current) runnerRef.current = getRunner()

  const mutateAsync = useCallback(async (variables) => {
    const runner = runnerRef.current
    const unsubscribe = runner.subscribe((next) => setState(next))
    try {
      return await runner.run(variables)
    } finally {
      unsubscribe()
    }
  }, [])
  const mutate = useCallback(
    (variables) => {
      void mutateAsync(variables).catch(() => {})
    },
    [mutateAsync]
  )
  const reset = useCallback(() => {
    runnerRef.current = getRunner()
    runnerRef.current.reset()
    setState({ data: undefined, error: null, isPending: false, isSuccess: false })
  }, [])
  return { mutate, mutateAsync, ...state, reset }
}
