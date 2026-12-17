import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRestPipeline } from '../../src/browser/runtime/rest.js'

test('rest pipeline calls the base transport and composes middleware in registration order', async () => {
  const calls = []
  const base = async (path, options) => {
    calls.push({ path, options })
    return { ok: true }
  }
  const pipeline = createRestPipeline(base)
  const order = []
  pipeline.use(async (request, next) => {
    order.push(['first', request.path, request.method])
    return next(request)
  })
  pipeline.use(async (request, next) => {
    order.push(['second', request.path, request.method])
    return next({ ...request, path: '/inner' })
  })
  assert.deepEqual(await pipeline('/outer', { method: 'post', body: { a: 1 } }), { ok: true })
  assert.deepEqual(order, [
    ['first', '/outer', 'POST'],
    ['second', '/outer', 'POST'],
  ])
  assert.deepEqual(calls[0], {
    path: '/inner',
    options: { method: 'POST', body: { a: 1 } },
  })
})

test('rest pipeline middleware can short-circuit and reject unchanged', async () => {
  let baseCalled = false
  const pipeline = createRestPipeline(async () => {
    baseCalled = true
    return 'base'
  })
  pipeline.use(async (request) => {
    if (request.path === '/fake') return { fake: true }
    throw new Error('nope')
  })
  assert.deepEqual(await pipeline('/fake'), { fake: true })
  await assert.rejects(() => pipeline('/other'), /nope/)
  assert.equal(baseCalled, false)
})

test('rest pipeline disposer removes a middleware', async () => {
  const pipeline = createRestPipeline(async (path) => path)
  const seen = []
  const dispose = pipeline.use(async (request, next) => {
    seen.push(request.path)
    return next(request)
  })
  await pipeline('/a')
  dispose()
  dispose()
  await pipeline('/b')
  assert.deepEqual(seen, ['/a'])
})
