import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  createMutationRunner,
  queryClient,
  runQueryWithRetry,
  useMutation,
  useQuery,
} from '../../src/browser/sdk/query.js'

test('queryClient reads, removes and clears cached queries', () => {
  queryClient.clear()
  assert.equal(queryClient.getQueryData(['x', 1]), undefined)
  queryClient.setQueryData(['x', 1], { ok: true })
  queryClient.setQueryData(['x', 2], { ok: 2 })
  assert.deepEqual(queryClient.getQueryData(['x', 1]), { ok: true })
  queryClient.removeQueries({ queryKey: ['x', 1] })
  assert.equal(queryClient.getQueryData(['x', 1]), undefined)
  assert.deepEqual(queryClient.getQueryData(['x', 2]), { ok: 2 })
  queryClient.clear()
  assert.equal(queryClient.getQueryData(['x', 2]), undefined)
})

test('runQueryWithRetry retries the configured number of times', async () => {
  let attempts = 0
  const result = await runQueryWithRetry(
    async () => {
      attempts += 1
      if (attempts < 3) throw new Error('again')
      return 'ok'
    },
    { retry: 2 }
  )
  assert.equal(result, 'ok')
  assert.equal(attempts, 3)
  let failures = 0
  await assert.rejects(
    () =>
      runQueryWithRetry(
        async () => {
          failures += 1
          throw new Error('nope')
        },
        { retry: 1 }
      ),
    /nope/
  )
  assert.equal(failures, 2)
  assert.equal(await runQueryWithRetry(async () => 'once', { retry: -5 }), 'once')
})

test('createMutationRunner tracks state and invokes callbacks once', async () => {
  const calls = []
  const runner = createMutationRunner({
    mutationFn: async (value) => {
      calls.push(['fn', value])
      return value * 2
    },
    onSuccess: (data, variables) => calls.push(['success', data, variables]),
    onError: (error) => calls.push(['error', error.message]),
    onSettled: () => calls.push(['settled']),
  })
  assert.equal(runner.getState().isPending, false)
  const pending = runner.run(3)
  assert.equal(runner.getState().isPending, true)
  assert.equal(await pending, 6)
  assert.deepEqual(runner.getState(), {
    data: 6,
    error: null,
    isPending: false,
    isSuccess: true,
  })
  assert.deepEqual(calls, [['fn', 3], ['success', 6, 3], ['settled']])
  runner.reset()
  assert.deepEqual(runner.getState(), {
    data: undefined,
    error: null,
    isPending: false,
    isSuccess: false,
  })
  const failing = createMutationRunner({
    mutationFn: async () => {
      throw new Error('fail')
    },
    onError: (error) => calls.push(['error2', error.message]),
    onSettled: () => calls.push(['settled2']),
  })
  await assert.rejects(() => failing.run(1), /fail/)
  assert.equal(failing.getState().isPending, false)
  assert.ok(calls.some((entry) => entry[0] === 'error2'))
  assert.ok(calls.some((entry) => entry[0] === 'settled2'))
})

test('useQuery and useMutation return expected initial shapes', () => {
  const pendingMarkup = renderToStaticMarkup(
    createElement(function Probe() {
      const query = useQuery({ queryKey: ['probe'], queryFn: async () => 1 })
      return createElement('span', null, `${query.isPending}:${query.isFetching}`)
    })
  )
  assert.match(pendingMarkup, /true:false/)

  const initialMarkup = renderToStaticMarkup(
    createElement(function Probe() {
      const query = useQuery({
        queryKey: ['probe-initial'],
        queryFn: async () => 2,
        initialData: 5,
      })
      return createElement('span', null, `${query.isPending}:${query.data}`)
    })
  )
  assert.match(initialMarkup, /false:5/)

  const mutationMarkup = renderToStaticMarkup(
    createElement(function Probe() {
      const mutation = useMutation({ mutationFn: async () => 1 })
      return createElement('span', null, `${mutation.isPending}:${mutation.isSuccess}`)
    })
  )
  assert.match(mutationMarkup, /false:false/)
})

test('mutation callbacks fire at most once and never leave pending state stuck', async () => {
  const calls = []
  const runner = createMutationRunner({
    mutationFn: async () => 1,
    onSuccess: () => calls.push('success'),
    onError: () => calls.push('error'),
    onSettled: () => {
      calls.push('settled')
      throw new Error('settled failed')
    },
  })
  await assert.rejects(() => runner.run(1), /settled failed/)
  assert.deepEqual(calls, ['success', 'settled'])
  assert.equal(runner.getState().isPending, false)

  const calls2 = []
  const failing = createMutationRunner({
    mutationFn: async () => {
      throw new Error('fail')
    },
    onError: () => {
      calls2.push('error')
      throw new Error('onError failed')
    },
    onSettled: () => calls2.push('settled'),
  })
  await assert.rejects(() => failing.run(1), /fail|onError failed/)
  assert.equal(failing.getState().isPending, false)
  assert.deepEqual(calls2, ['error', 'settled'])
})
