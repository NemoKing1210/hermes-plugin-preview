import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PreviewApiError,
  createStaticEngine,
  defineStaticBackend,
  reply,
} from '../../src/browser/index.js'

const CONFIG = { storageKey: 'preview' }
const KEY = 'preview-backend'

function createMemoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value))
    },
    removeItem: (key) => {
      data.delete(key)
    },
    dump: () => Object.fromEntries(data),
  }
}

function createDataset() {
  return {
    scenarios: {
      demo: { items: [{ id: 1 }], count: 0 },
      alpha: { items: [], count: 0 },
      beta: { items: [{ id: 2 }], count: 0 },
    },
  }
}

function makeBackend(overrides = {}) {
  return defineStaticBackend({
    version: 1,
    reset(scenario, ctx) {
      return ctx.helpers.clone(ctx.dataset.scenarios[scenario] || {})
    },
    handle(ctx) {
      return {
        method: ctx.method,
        path: ctx.path,
        query: Object.fromEntries(ctx.query),
        scenario: ctx.scenario,
        state: ctx.state,
      }
    },
    ...overrides,
  })
}

test('PreviewApiError exposes code, status, params and detail', () => {
  const error = new PreviewApiError('bad_request', {
    status: 422,
    params: { field: 'name' },
    detail: 'Name required',
  })

  assert.ok(error instanceof Error)
  assert.equal(error.name, 'PreviewApiError')
  assert.equal(error.code, 'bad_request')
  assert.equal(error.status, 422)
  assert.deepEqual(error.params, { field: 'name' })
  assert.equal(error.detail, 'Name required')
  assert.equal(error.message, 'Name required')

  const defaults = new PreviewApiError('nope')
  assert.equal(defaults.status, 400)
  assert.deepEqual(defaults.params, {})
  assert.equal(defaults.detail, null)
  assert.equal(defaults.message, 'nope')
})

test('defineStaticBackend validates options and returns a frozen marker', () => {
  const reset = () => ({})
  const handle = () => null
  const migrate = (state) => state
  const backend = defineStaticBackend({ version: 2, reset, handle, migrate })

  assert.equal(backend.__hermesStaticBackend, true)
  assert.equal(backend.version, 2)
  assert.equal(backend.reset, reset)
  assert.equal(backend.handle, handle)
  assert.equal(backend.migrate, migrate)
  assert.equal(Object.isFrozen(backend), true)

  const minimal = defineStaticBackend({ reset, handle })
  assert.equal(minimal.version, 1)
  assert.equal(minimal.migrate, null)

  assert.throws(() => defineStaticBackend(), /reset/)
  assert.throws(() => defineStaticBackend({ handle }), /reset/)
  assert.throws(() => defineStaticBackend({ reset }), /handle/)
  assert.throws(() => defineStaticBackend({ reset, handle, migrate: 'nope' }), /migrate/)
  assert.throws(() => defineStaticBackend({ version: 'x', reset, handle }), /version/)
})

test('defineStaticBackend reset seeds state and persists the exact envelope', () => {
  const storage = createMemoryStorage()
  const backend = makeBackend()
  const engine = createStaticEngine({
    backend,
    config: CONFIG,
    dataset: createDataset(),
    storage,
  })

  return engine.reset('demo').then(async () => {
    assert.deepEqual(await engine.state(), { scenario: 'demo' })
    assert.deepEqual(JSON.parse(storage.getItem(KEY)), {
      version: 1,
      scenario: 'demo',
      state: { items: [{ id: 1 }], count: 0 },
    })
  })
})

test('reset context exposes dataset, scenario, reply, error and helpers', async () => {
  const storage = createMemoryStorage()
  let seen = null
  const backend = defineStaticBackend({
    reset(scenario, ctx) {
      seen = {
        scenario,
        dataset: ctx.dataset,
        reply,
        error: ctx.error('bad', { status: 409 }),
        clone: ctx.helpers.clone,
        now: ctx.helpers.now,
      }
      return { n: 1 }
    },
    handle: () => null,
  })
  const dataset = createDataset()
  const engine = createStaticEngine({ backend, config: CONFIG, dataset, storage })

  await engine.reset('alpha')

  assert.equal(seen.scenario, 'alpha')
  assert.equal(seen.dataset, dataset)
  assert.equal(seen.reply, reply)
  assert.ok(seen.error instanceof PreviewApiError)
  assert.equal(seen.error.code, 'bad')
  assert.equal(seen.error.status, 409)
  assert.equal(typeof seen.clone, 'function')
  assert.equal(typeof seen.now, 'function')
})

test('request normalizes path and query and persists successful mutations', async () => {
  const storage = createMemoryStorage()
  const backend = makeBackend({
    handle(ctx) {
      if (ctx.method === 'POST') {
        ctx.state.count += Number(ctx.query.get('add') || 1)
        return { count: ctx.state.count }
      }
      return {
        method: ctx.method,
        path: ctx.path,
        query: ctx.query.get('x'),
        count: ctx.state.count,
      }
    },
  })
  const engine = createStaticEngine({
    backend,
    config: CONFIG,
    dataset: createDataset(),
    storage,
  })
  await engine.reset('demo')

  const getResult = await engine.request('/items?x=1', { method: 'GET' })
  assert.deepEqual(getResult, {
    method: 'GET',
    path: '/items',
    query: '1',
    count: 0,
  })

  const postResult = await engine.request('/items?add=3', {
    method: 'POST',
    body: { name: 'new' },
  })
  assert.deepEqual(postResult, { count: 3 })
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), {
    version: 1,
    scenario: 'demo',
    state: { items: [{ id: 1 }], count: 3 },
  })

  const next = await engine.request('/items')
  assert.equal(next.count, 3)
})

test('handler PreviewApiError rejects with its fields and rolls back state', async () => {
  const storage = createMemoryStorage()
  const backend = makeBackend({
    handle(ctx) {
      if (ctx.path === '/fail') {
        ctx.state.count = 99
        throw new PreviewApiError('bad_request', {
          status: 422,
          params: { field: 'name' },
          detail: 'Name required',
        })
      }
      return { count: ctx.state.count }
    },
  })
  const engine = createStaticEngine({
    backend,
    config: CONFIG,
    dataset: createDataset(),
    storage,
  })
  await engine.reset('demo')

  await assert.rejects(engine.request('/fail', { method: 'POST', body: { name: '' } }), (error) => {
    assert.ok(error instanceof PreviewApiError)
    assert.equal(error.code, 'bad_request')
    assert.equal(error.status, 422)
    assert.deepEqual(error.params, { field: 'name' })
    assert.equal(error.detail, 'Name required')
    assert.equal(error.message, 'Name required')
    return true
  })

  assert.deepEqual(JSON.parse(storage.getItem(KEY)).state, {
    items: [{ id: 1 }],
    count: 0,
  })
  assert.deepEqual(await engine.request('/ok'), { count: 0 })
})

test('unexpected errors are wrapped as unknown 500 with a cause', async () => {
  const storage = createMemoryStorage()
  const boom = new Error('boom')
  const backend = makeBackend({
    handle(ctx) {
      if (ctx.path === '/explode') {
        ctx.state.count = 7
        throw boom
      }
      return { count: ctx.state.count }
    },
  })
  const engine = createStaticEngine({
    backend,
    config: CONFIG,
    dataset: createDataset(),
    storage,
  })
  await engine.reset('demo')

  await assert.rejects(engine.request('/explode'), (error) => {
    assert.ok(error instanceof PreviewApiError)
    assert.equal(error.code, 'unknown')
    assert.equal(error.status, 500)
    assert.equal(error.cause, boom)
    return true
  })

  assert.deepEqual(await engine.request('/state'), { count: 0 })
})

test('reply helpers trigger downloads and map statuses', async () => {
  const storage = createMemoryStorage()
  const downloads = []
  const download = (payload) => {
    downloads.push(payload)
    return 'ignored'
  }
  const backend = makeBackend({
    handle(ctx) {
      switch (ctx.path) {
        case '/download':
          return reply.download('a.json', 'application/json', '{}')
        case '/bytes':
          return reply.bytes('text/csv', 'a,b')
        case '/created':
          return reply.status(201, { ok: true })
        case '/bad':
          ctx.state.count = 5
          return reply.status(400, { code: 'nope', params: { a: 1 } })
        case '/bad-default':
          return reply.status(503, { detail: 'Down' })
        default:
          return { ok: true }
      }
    },
  })
  const engine = createStaticEngine({
    backend,
    config: CONFIG,
    dataset: createDataset(),
    storage,
    download,
  })
  await engine.reset('demo')

  assert.equal(await engine.request('/download'), null)
  assert.deepEqual(downloads[0], {
    filename: 'a.json',
    contentType: 'application/json',
    content: '{}',
  })

  assert.equal(await engine.request('/bytes'), null)
  assert.deepEqual(downloads[1], {
    filename: 'download',
    contentType: 'text/csv',
    content: 'a,b',
  })

  assert.deepEqual(await engine.request('/created'), { ok: true })

  await assert.rejects(engine.request('/bad'), (error) => {
    assert.ok(error instanceof PreviewApiError)
    assert.equal(error.code, 'nope')
    assert.equal(error.status, 400)
    assert.deepEqual(error.params, { a: 1 })
    assert.equal(error.detail, null)
    return true
  })
  assert.equal(JSON.parse(storage.getItem(KEY)).state.count, 0)

  await assert.rejects(engine.request('/bad-default'), (error) => {
    assert.equal(error.code, 'request_failed')
    assert.equal(error.status, 503)
    assert.equal(error.detail, 'Down')
    return true
  })

  assert.deepEqual(await engine.request('/plain'), { ok: true })
})

test('request strips config.apiBase and origin and keeps query', async () => {
  const storage = createMemoryStorage()
  const backend = makeBackend()
  const engine = createStaticEngine({
    backend,
    config: { storageKey: 'preview', apiBase: '/api/plugins/demo' },
    dataset: createDataset(),
    storage,
  })
  await engine.reset('demo')

  assert.deepEqual(await engine.request('/api/plugins/demo/items'), {
    method: 'GET',
    path: '/items',
    query: {},
    scenario: 'demo',
    state: { items: [{ id: 1 }], count: 0 },
  })

  assert.deepEqual(await engine.request('http://localhost/api/plugins/demo/items?y=2'), {
    method: 'GET',
    path: '/items',
    query: { y: '2' },
    scenario: 'demo',
    state: { items: [{ id: 1 }], count: 0 },
  })
})

test('corrupt, malformed or throwing storage resets to first scenario', async () => {
  const corruptValues = ['not json', JSON.stringify({ foo: 'bar' }), JSON.stringify([1, 2])]

  for (const raw of corruptValues) {
    const storage = createMemoryStorage({ [KEY]: raw })
    const engine = createStaticEngine({
      backend: makeBackend(),
      config: CONFIG,
      dataset: createDataset(),
      scenarios: ['alpha', 'beta'],
      storage,
    })

    assert.deepEqual(await engine.state(), { scenario: 'alpha' })
    const result = await engine.request('/items')
    assert.equal(result.scenario, 'alpha')
    assert.deepEqual(result.state, { items: [], count: 0 })
    assert.deepEqual(JSON.parse(storage.getItem(KEY)), {
      version: 1,
      scenario: 'alpha',
      state: { items: [], count: 0 },
    })
  }
})

test('corrupt storage without scenarios falls back to demo', async () => {
  const storage = createMemoryStorage({ [KEY]: '{broken' })
  const engine = createStaticEngine({
    backend: makeBackend(),
    config: CONFIG,
    dataset: createDataset(),
    storage,
  })

  assert.deepEqual(await engine.state(), { scenario: 'demo' })
})

test('storage read and write failures do not crash the engine', async () => {
  const written = new Map()
  const throwingStorage = {
    getItem() {
      throw new Error('denied')
    },
    setItem(key, value) {
      written.set(key, value)
    },
  }

  const engine = createStaticEngine({
    backend: makeBackend(),
    config: CONFIG,
    dataset: createDataset(),
    scenarios: ['alpha', 'beta'],
    storage: throwingStorage,
  })

  assert.deepEqual(await engine.state(), { scenario: 'alpha' })
  assert.deepEqual(JSON.parse(written.get(KEY)), {
    version: 1,
    scenario: 'alpha',
    state: { items: [], count: 0 },
  })

  const unwritableStorage = {
    getItem() {
      return null
    },
    setItem() {
      throw new Error('quota')
    },
  }
  const unwritableEngine = createStaticEngine({
    backend: makeBackend(),
    config: CONFIG,
    dataset: createDataset(),
    storage: unwritableStorage,
  })
  assert.deepEqual(await unwritableEngine.request('/state'), {
    method: 'GET',
    path: '/state',
    query: {},
    scenario: 'demo',
    state: { items: [{ id: 1 }], count: 0 },
  })
})

test('default storage works when localStorage is unavailable', async () => {
  const backend = makeBackend()
  const engine = createStaticEngine({
    backend,
    config: { storageKey: `default-test-${Date.now()}` },
    dataset: createDataset(),
  })

  assert.deepEqual(await engine.state(), { scenario: 'demo' })
  const result = await engine.request('/items')
  assert.equal(result.path, '/items')
})

test('version migration runs migrate, persists new version, and rejects ahead versions', async () => {
  const migratedStorage = createMemoryStorage({
    [KEY]: JSON.stringify({ version: 1, scenario: 'demo', state: { n: 1 } }),
  })
  const migrateCalls = []
  const migratedBackend = defineStaticBackend({
    version: 2,
    reset() {
      return { n: 0 }
    },
    handle(ctx) {
      return { n: ctx.state.n }
    },
    migrate(state, from) {
      migrateCalls.push({ state, from })
      return { n: state.n + 1 }
    },
  })
  const migratedEngine = createStaticEngine({
    backend: migratedBackend,
    config: CONFIG,
    dataset: createDataset(),
    scenarios: ['demo'],
    storage: migratedStorage,
  })

  assert.deepEqual(await migratedEngine.request('/value'), { n: 2 })
  assert.deepEqual(migrateCalls, [{ state: { n: 1 }, from: 1 }])
  assert.deepEqual(JSON.parse(migratedStorage.getItem(KEY)), {
    version: 2,
    scenario: 'demo',
    state: { n: 2 },
  })

  const aheadStorage = createMemoryStorage({
    [KEY]: JSON.stringify({ version: 3, scenario: 'demo', state: { n: 9 } }),
  })
  let aheadResetCalls = 0
  const aheadBackend = defineStaticBackend({
    version: 2,
    reset() {
      aheadResetCalls += 1
      return { n: 0 }
    },
    handle(ctx) {
      return { n: ctx.state.n }
    },
    migrate() {
      throw new Error('should not migrate ahead versions')
    },
  })
  const aheadEngine = createStaticEngine({
    backend: aheadBackend,
    config: CONFIG,
    dataset: createDataset(),
    scenarios: ['demo'],
    storage: aheadStorage,
  })

  assert.deepEqual(await aheadEngine.request('/value'), { n: 0 })
  assert.equal(aheadResetCalls, 1)
  assert.deepEqual(JSON.parse(aheadStorage.getItem(KEY)), {
    version: 2,
    scenario: 'demo',
    state: { n: 0 },
  })

  const noMigrateStorage = createMemoryStorage({
    [KEY]: JSON.stringify({ version: 1, scenario: 'demo', state: { n: 5 } }),
  })
  const noMigrateBackend = defineStaticBackend({
    version: 2,
    reset() {
      return { n: 1 }
    },
    handle(ctx) {
      return { n: ctx.state.n }
    },
  })
  const noMigrateEngine = createStaticEngine({
    backend: noMigrateBackend,
    config: CONFIG,
    dataset: createDataset(),
    scenarios: ['demo'],
    storage: noMigrateStorage,
  })

  assert.deepEqual(await noMigrateEngine.request('/value'), { n: 1 })
  assert.deepEqual(JSON.parse(noMigrateStorage.getItem(KEY)), {
    version: 2,
    scenario: 'demo',
    state: { n: 1 },
  })
})

test('stored scenario missing from scenarios list resets to first scenario', async () => {
  const storage = createMemoryStorage({
    [KEY]: JSON.stringify({ version: 1, scenario: 'ghost', state: { count: 99 } }),
  })
  const engine = createStaticEngine({
    backend: makeBackend(),
    config: CONFIG,
    dataset: createDataset(),
    scenarios: ['alpha', 'beta'],
    storage,
  })

  assert.deepEqual(await engine.request('/items'), {
    method: 'GET',
    path: '/items',
    query: {},
    scenario: 'alpha',
    state: { items: [], count: 0 },
  })
  assert.equal(JSON.parse(storage.getItem(KEY)).scenario, 'alpha')
})

test('valid stored scenario is preserved when listed in scenarios', async () => {
  const storage = createMemoryStorage({
    [KEY]: JSON.stringify({ version: 1, scenario: 'beta', state: { count: 4 } }),
  })
  const engine = createStaticEngine({
    backend: makeBackend(),
    config: CONFIG,
    dataset: createDataset(),
    scenarios: ['alpha', 'beta'],
    storage,
  })

  assert.deepEqual(await engine.state(), { scenario: 'beta' })
  assert.equal((await engine.request('/state')).state.count, 4)
})

test('now and clone helpers use the injected clock and deep clone state', async () => {
  const fixed = new Date('2026-01-02T03:04:05.000Z')
  const storage = createMemoryStorage()
  const backend = defineStaticBackend({
    reset() {
      return { nested: { value: 1 } }
    },
    handle(ctx) {
      const copy = ctx.helpers.clone(ctx.state)
      copy.nested.value = 42
      return {
        sameReference: copy === ctx.state,
        originalValue: ctx.state.nested.value,
        now: ctx.helpers.now().toISOString(),
      }
    },
  })
  const engine = createStaticEngine({
    backend,
    config: CONFIG,
    dataset: createDataset(),
    storage,
    now: () => fixed,
  })

  assert.deepEqual(await engine.request('/probe'), {
    sameReference: false,
    originalValue: 1,
    now: fixed.toISOString(),
  })
})
