import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PreviewApiError, defineStaticBackend } from '../../src/browser/static/engine.js'
import { normalizeControls } from '../../src/browser/core/controls.js'
import { configureSdk, host } from '../../src/browser/sdk/index.js'
import {
  createClipboard,
  createDevRest,
  createRuntime,
  createSafeStorage,
  createStaticRest,
  createTimers,
  injectStyles,
} from '../../src/browser/runtime/runtime.js'

function makeDocument({ execCommand } = {}) {
  const appended = []
  const created = []
  const head = {
    appendChild(node) {
      appended.push(node)
      node.parentNode = head
      return node
    },
    removeChild(node) {
      const index = appended.indexOf(node)
      if (index >= 0) appended.splice(index, 1)
      node.parentNode = null
      return node
    },
  }
  const body = {
    children: [],
    appendChild(node) {
      body.children.push(node)
      node.parentNode = body
      return node
    },
    removeChild(node) {
      const index = body.children.indexOf(node)
      if (index >= 0) body.children.splice(index, 1)
      node.parentNode = null
      return node
    },
  }
  return {
    head,
    body,
    appended,
    created,
    createElement(tag) {
      const attrs = {}
      const node = {
        tagName: tag.toUpperCase(),
        attrs,
        style: {},
        textContent: '',
        value: '',
        selected: false,
        setAttribute(name, value) {
          attrs[name] = String(value)
        },
        getAttribute(name) {
          return attrs[name]
        },
        select() {
          this.selected = true
        },
      }
      created.push(node)
      return node
    },
    execCommand(command) {
      return execCommand ? execCommand(command) : false
    },
  }
}

function makeWindow(overrides = {}) {
  const doc = makeDocument()
  const data = new Map()
  return {
    document: doc,
    location: { href: 'http://localhost/', origin: 'http://localhost' },
    navigator: {},
    localStorage: {
      getItem(key) {
        return data.has(key) ? data.get(key) : null
      },
      setItem(key, value) {
        data.set(key, String(value))
      },
      removeItem(key) {
        data.delete(key)
      },
    },
    setInterval() {
      return 1
    },
    clearInterval() {},
    open() {
      return null
    },
    ...overrides,
  }
}

function makeDefinition(overrides = {}) {
  return {
    navigation: [
      { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
    ],
    scenarios: [
      { id: 'demo', label: 'Demo' },
      { id: 'frozen', label: 'Frozen' },
    ],
    render: () => null,
    locales: [
      ['en', 'English'],
      ['ru', 'Русский'],
    ],
    styles: ['.plugin { color: red; }'],
    i18n: {},
    sdk: {},
    staticBackend: null,
    setup: () => ({}),
    ...overrides,
  }
}

function response(status, text, ok = status >= 200 && status < 300) {
  return {
    ok,
    status,
    async text() {
      return text
    },
  }
}

test('createDevRest parses JSON and sends GET/JSON bodies', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return response(200, JSON.stringify({ ok: true }))
  }
  const rest = createDevRest('/api/plugins/demo', fetchImpl)

  assert.deepEqual(await rest('/items'), { ok: true })
  assert.equal(calls[0].url, '/api/plugins/demo/items')
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(calls[0].init.body, undefined)
  assert.deepEqual(calls[0].init.headers, {})

  await rest('/items', { method: 'POST', body: { name: 'Netflix' } })
  assert.equal(calls[1].url, '/api/plugins/demo/items')
  assert.equal(calls[1].init.method, 'POST')
  assert.equal(calls[1].init.headers['Content-Type'], 'application/json')
  assert.equal(calls[1].init.body, JSON.stringify({ name: 'Netflix' }))
})

test('createDevRest throws Error with code/params/detail for non-ok responses', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 400,
    text: async () =>
      JSON.stringify({ code: 'bad_request', params: { field: 'x' }, detail: 'Bad' }),
  })
  const rest = createDevRest('/api', fetchImpl)

  await assert.rejects(
    () => rest('/items'),
    (error) => {
      assert.ok(error instanceof Error)
      assert.equal(error.message, 'Bad')
      assert.equal(error.code, 'bad_request')
      assert.deepEqual(error.params, { field: 'x' })
      assert.equal(error.detail, 'Bad')
      return true
    }
  )

  const statusOnly = createDevRest('/api', async () => response(502, ''))
  await assert.rejects(
    () => statusOnly('/down'),
    (error) => {
      assert.equal(error.message, 'HTTP 502')
      assert.equal(error.code, undefined)
      return true
    }
  )
})

test('createDevRest returns text and null for empty responses', async () => {
  const textRest = createDevRest('/api', async () => response(200, 'plain text'))
  assert.equal(await textRest('/text'), 'plain text')

  const emptyRest = createDevRest('/api', async () => response(204, ''))
  assert.equal(await emptyRest('/empty'), null)
})

test('createStaticRest delegates to the engine and preserves PreviewApiError', async () => {
  const requests = []
  const engine = {
    async request(path, opts) {
      requests.push({ path, opts })
      return { items: [1] }
    },
  }
  const rest = createStaticRest(engine)
  assert.deepEqual(await rest('/items', { method: 'POST', body: { a: 1 } }), { items: [1] })
  assert.deepEqual(requests, [{ path: '/items', opts: { method: 'POST', body: { a: 1 } } }])

  const failure = new PreviewApiError('forbidden', {
    status: 403,
    params: { reason: 'locked' },
    detail: 'No',
  })
  const failing = createStaticRest({
    async request() {
      throw failure
    },
  })
  await assert.rejects(
    () => failing('/secret'),
    (error) => {
      assert.equal(error, failure)
      assert.ok(error instanceof PreviewApiError)
      assert.equal(error.code, 'forbidden')
      return true
    }
  )
})

test('createSafeStorage swallows storage exceptions', () => {
  const throwing = {
    getItem() {
      throw new Error('read denied')
    },
    setItem() {
      throw new Error('quota')
    },
    removeItem() {
      throw new Error('blocked')
    },
  }
  const safe = createSafeStorage(throwing)
  assert.equal(safe.getItem('key'), null)
  assert.doesNotThrow(() => safe.setItem('key', 'value'))
  assert.doesNotThrow(() => safe.removeItem('key'))

  const store = new Map([['a', '1']])
  const flaky = createSafeStorage({
    getItem(key) {
      return store.has(key) ? store.get(key) : null
    },
    setItem(key, value) {
      store.set(key, value)
      throw new Error('write warning')
    },
    removeItem(key) {
      store.delete(key)
      throw new Error('remove warning')
    },
  })
  assert.equal(flaky.getItem('a'), '1')
  assert.doesNotThrow(() => flaky.setItem('b', '2'))
  assert.equal(store.get('b'), '2')
  assert.doesNotThrow(() => flaky.removeItem('a'))
  assert.equal(flaky.getItem('a'), null)

  const empty = createSafeStorage()
  assert.equal(empty.getItem('x'), null)
  assert.doesNotThrow(() => empty.setItem('x', 'y'))
  assert.doesNotThrow(() => empty.removeItem('x'))
})

test('createClipboard prefers navigator clipboard and falls back to a textarea', async () => {
  const writes = []
  const navDoc = makeDocument()
  const navClipboard = createClipboard({
    navigator: {
      clipboard: {
        async writeText(text) {
          writes.push(text)
        },
      },
    },
    document: navDoc,
  })
  assert.equal(await navClipboard.writeText('hello'), true)
  assert.deepEqual(writes, ['hello'])
  assert.equal(navDoc.created.length, 0)

  const fallbackDoc = makeDocument({ execCommand: (command) => command === 'copy' })
  const fallbackClipboard = createClipboard({
    navigator: {
      clipboard: {
        writeText: async () => {
          throw new Error('denied')
        },
      },
    },
    document: fallbackDoc,
  })
  assert.equal(await fallbackClipboard.writeText('copied'), true)
  assert.equal(fallbackDoc.created.length, 1)
  assert.equal(fallbackDoc.created[0].tagName, 'TEXTAREA')
  assert.equal(fallbackDoc.created[0].value, 'copied')
  assert.equal(fallbackDoc.created[0].selected, true)
  assert.equal(fallbackDoc.body.children.length, 0)

  const failingClipboard = createClipboard({
    navigator: {},
    document: makeDocument({ execCommand: () => false }),
  })
  assert.equal(await failingClipboard.writeText('nope'), false)
})

test('createTimers returns a cancel function', () => {
  const calls = []
  const cleared = []
  const timers = createTimers({
    setInterval(fn, ms) {
      calls.push({ fn, ms })
      return 42
    },
    clearInterval(id) {
      cleared.push(id)
    },
  })
  const fn = () => {}
  const cancel = timers.setInterval(fn, 250)
  assert.equal(typeof cancel, 'function')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].fn, fn)
  assert.equal(calls[0].ms, 250)
  cancel()
  assert.deepEqual(cleared, [42])
})

test('injectStyles appends one style element per CSS string', () => {
  const doc = makeDocument()
  injectStyles(doc, '.a { color: red; }')
  assert.equal(doc.appended.length, 1)
  assert.equal(doc.appended[0].tagName, 'STYLE')
  assert.equal(doc.appended[0].attrs['data-hermes-preview'], '')
  assert.equal(doc.appended[0].textContent, '.a { color: red; }')

  injectStyles(doc, '.a { color: red; }')
  assert.equal(doc.appended.length, 1)

  injectStyles(doc, '.b { color: blue; }')
  assert.equal(doc.appended.length, 2)
  assert.equal(doc.appended[1].textContent, '.b { color: blue; }')

  assert.doesNotThrow(() => injectStyles(null, '.c {}'))
})

test('static runtime requires definition.staticBackend', () => {
  assert.throws(
    () =>
      createRuntime({
        definition: makeDefinition({ staticBackend: null }),
        config: { apiBase: '/api/plugins/demo' },
        mode: 'static',
        windowLike: makeWindow(),
      }),
    (error) => {
      assert.equal(error.name, 'PreviewRuntimeError')
      assert.match(error.message, /preview definition is missing staticBackend/)
      return true
    }
  )
})

test('dev runtime builds the services contract from host, clipboard, timers and document', async () => {
  let opened = null
  configureSdk({
    host: {
      openExternal(url) {
        opened = url
        return true
      },
    },
  })
  try {
    const doc = makeDocument()
    const clipboardWrites = []
    const intervals = []
    const cleared = []
    let stored = '1'
    const windowLike = makeWindow({
      document: doc,
      localStorage: {
        getItem: (key) => (key === 'pref' ? stored : null),
        setItem: (_key, value) => {
          stored = value
        },
        removeItem: () => {
          stored = null
        },
      },
      navigator: {
        clipboard: {
          async writeText(text) {
            clipboardWrites.push(text)
          },
        },
      },
      setInterval(fn, ms) {
        intervals.push({ fn, ms })
        return 7
      },
      clearInterval(id) {
        cleared.push(id)
      },
    })

    const setupCalls = []
    const definition = makeDefinition({
      setup(services) {
        setupCalls.push(services)
        return { onLocaleChange: () => {} }
      },
    })
    const fetchImpl = async () => response(200, 'null')
    const runtime = createRuntime({
      definition,
      config: { apiBase: '/api/plugins/demo', storageKey: 'demo' },
      mode: 'dev',
      fetchImpl,
      windowLike,
    })

    assert.equal(setupCalls.length, 1)
    assert.equal(setupCalls[0], runtime.services)
    const { services } = runtime
    assert.equal(typeof services.rest, 'function')
    assert.equal(services.host, host)
    assert.equal(services.config.apiBase, '/api/plugins/demo')
    assert.equal(services.storage.getItem('pref'), '1')
    services.storage.setItem('pref', '2')
    assert.equal(services.storage.getItem('pref'), '2')

    assert.equal(services.os.openExternal('https://example.com/docs'), true)
    assert.equal(opened, 'https://example.com/docs')

    assert.equal(await services.os.writeClipboard('hello'), true)
    assert.deepEqual(clipboardWrites, ['hello'])

    const fn = () => {}
    const cancel = services.timers.setInterval(fn, 500)
    assert.equal(typeof cancel, 'function')
    assert.deepEqual(intervals, [{ fn, ms: 500 }])
    cancel()
    assert.deepEqual(cleared, [7])

    services.styles.inject('.demo { margin: 0; }')
    assert.equal(doc.appended.length, 1)
    assert.equal(doc.appended[0].attrs['data-hermes-preview'], '')
    assert.equal(doc.appended[0].textContent, '.demo { margin: 0; }')
  } finally {
    configureSdk({})
    void host
  }
})

test('runtime storage falls back safely when localStorage is unavailable', () => {
  const windowLike = {
    get localStorage() {
      throw new Error('blocked')
    },
    document: makeDocument(),
  }
  const runtime = createRuntime({
    definition: makeDefinition(),
    config: { apiBase: '/api' },
    mode: 'dev',
    fetchImpl: async () => response(200, 'null'),
    windowLike,
  })
  assert.equal(runtime.services.storage.getItem('x'), null)
  assert.doesNotThrow(() => runtime.services.storage.setItem('x', 'y'))
  assert.equal(runtime.services.storage.getItem('x'), 'y')
  assert.doesNotThrow(() => runtime.services.storage.removeItem('x'))
})

test('setup runs once and emit calls hooks with args plus services', async () => {
  const calls = []
  const received = []
  const setupServices = []
  const definition = makeDefinition({
    setup(services) {
      setupServices.push(services)
      return {
        onLocaleChange(locale, svc) {
          received.push([locale, svc])
          return `changed:${locale}`
        },
        notAFunction: 'nope',
      }
    },
  })
  const runtime = createRuntime({
    definition,
    config: { apiBase: '/api' },
    mode: 'dev',
    fetchImpl: async () => response(200, 'null'),
    windowLike: makeWindow(),
  })

  assert.equal(setupServices.length, 1)
  assert.equal(setupServices[0], runtime.services)

  const result = await runtime.emit('onLocaleChange', 'ru')
  assert.equal(result, 'changed:ru')
  assert.equal(received.length, 1)
  assert.equal(received[0][0], 'ru')
  assert.equal(received[0][1], runtime.services)
  assert.equal(setupServices.length, 1)

  assert.equal(await runtime.emit('missingHook', 'x'), undefined)
  assert.equal(await runtime.emit('notAFunction', 'x'), undefined)
  assert.equal(calls.length, 0)
})

test('dev getScenario and resetScenario use the preview endpoints', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    if (url === '/__preview/state') {
      return { ok: true, json: async () => ({ scenario: 'demo' }) }
    }
    if (url.startsWith('/__preview/reset')) return { ok: true }
    return { ok: false, status: 404 }
  }
  const runtime = createRuntime({
    definition: makeDefinition(),
    config: { apiBase: '/api' },
    mode: 'dev',
    fetchImpl,
    windowLike: makeWindow(),
  })

  assert.deepEqual(await runtime.getScenario(), { scenario: 'demo' })
  await runtime.resetScenario('frozen')
  assert.equal(calls[0].url, '/__preview/state')
  assert.equal(calls[0].init, undefined)
  assert.equal(calls[1].url, '/__preview/reset?scenario=frozen')
  assert.deepEqual(calls[1].init, { method: 'POST' })

  const failingState = createRuntime({
    definition: makeDefinition(),
    config: { apiBase: '/api' },
    mode: 'dev',
    fetchImpl: async () => ({ ok: false, status: 500 }),
    windowLike: makeWindow(),
  })
  await assert.rejects(() => failingState.getScenario(), Error)
  await assert.rejects(() => failingState.resetScenario('frozen'), Error)
})

test('static runtime delegates scenarios to the engine and intercepts api opens', async () => {
  const resets = []
  const handles = []
  const backend = {
    version: 1,
    async reset(scenario) {
      resets.push(scenario)
      return { count: 0 }
    },
    async handle(ctx) {
      handles.push(ctx)
      return { ok: true, path: ctx.path }
    },
  }
  const priorCalls = []
  const priorOpen = function open(url, target, features) {
    priorCalls.push([url, target, features])
    return 'native'
  }
  const windowLike = makeWindow({
    open: priorOpen,
    location: { href: 'http://localhost/', origin: 'http://localhost' },
  })
  const runtime = createRuntime({
    definition: makeDefinition({ staticBackend: backend }),
    config: { apiBase: '/api/plugins/demo', storageKey: 'demo-preview' },
    dataset: { scenarios: { demo: { count: 0 }, frozen: { count: 1 } } },
    mode: 'static',
    windowLike,
  })

  assert.deepEqual(await runtime.getScenario(), { scenario: 'demo' })
  await runtime.resetScenario('frozen')
  assert.deepEqual(await runtime.getScenario(), { scenario: 'frozen' })
  assert.deepEqual(resets, ['demo', 'frozen'])

  const dispose = runtime.installOpenInterception()
  assert.equal(typeof dispose, 'function')

  assert.equal(windowLike.open('http://localhost/api/plugins/demo/export?format=json'), null)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(handles.length, 1)
  assert.equal(handles[0].method, 'GET')
  assert.equal(handles[0].path, '/export')
  assert.equal(handles[0].query.get('format'), 'json')

  assert.equal(windowLike.open('/api/plugins/demo/export?format=csv', '_blank'), null)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(handles.length, 2)
  assert.equal(handles[1].path, '/export')
  assert.equal(handles[1].query.get('format'), 'csv')

  assert.equal(windowLike.open('https://example.com/docs', '_blank', 'noopener'), 'native')
  assert.equal(windowLike.open('http://localhost/other/page'), 'native')
  assert.equal(windowLike.open('http://evil.test/api/plugins/demo/export'), 'native')
  assert.deepEqual(priorCalls, [
    ['https://example.com/docs', '_blank', 'noopener'],
    ['http://localhost/other/page', undefined, undefined],
    ['http://evil.test/api/plugins/demo/export', undefined, undefined],
  ])
  assert.equal(handles.length, 2)

  dispose()
  assert.equal(windowLike.open, priorOpen)
  assert.equal(windowLike.open('http://localhost/api/plugins/demo/export?format=json'), 'native')
  assert.equal(priorCalls.length, 4)
})

test('dev runtime installOpenInterception is a no-op disposer', () => {
  const priorOpen = function open() {
    return 'native'
  }
  const windowLike = makeWindow({ open: priorOpen })
  const runtime = createRuntime({
    definition: makeDefinition(),
    config: { apiBase: '/api' },
    mode: 'dev',
    fetchImpl: async () => response(200, 'null'),
    windowLike,
  })
  const dispose = runtime.installOpenInterception()
  assert.equal(typeof dispose, 'function')
  assert.equal(windowLike.open, priorOpen)
  dispose()
  assert.equal(windowLike.open, priorOpen)
})

test('only entry reads process.env.PREVIEW_STATIC', () => {
  const runtimeSource = readFileSync(
    new URL('../../src/browser/runtime/runtime.js', import.meta.url),
    'utf8'
  )
  const entrySource = readFileSync(new URL('../../src/browser/entry.js', import.meta.url), 'utf8')
  assert.doesNotMatch(runtimeSource, /PREVIEW_STATIC/)
  assert.match(entrySource, /process\.env\.PREVIEW_STATIC/)
})

test('runtime wires rest pipeline, network log, simulation and clock', async () => {
  const requests = []
  const fetchImpl = async (url, init) => {
    requests.push({ url, init })
    return response(200, JSON.stringify({ ok: true }))
  }
  const baseNow = () => new Date('2026-01-01T00:00:00Z')
  const runtime = createRuntime({
    definition: makeDefinition(),
    config: { apiBase: '/api', storageKey: 'test-preview' },
    mode: 'dev',
    fetchImpl,
    windowLike: makeWindow(),
    now: baseNow,
  })
  assert.equal(typeof runtime.services.rest.use, 'function')
  assert.equal(typeof runtime.services.network.list, 'function')
  assert.equal(typeof runtime.services.clock.setOffset, 'function')

  assert.deepEqual(await runtime.services.rest('/health'), { ok: true })
  assert.equal(runtime.services.network.list().length, 1)
  assert.equal(runtime.services.network.list()[0].path, '/health')
  assert.equal(runtime.services.network.list()[0].status, 'ok')

  runtime.services.clock.setOffset(60000)
  await runtime.services.rest('/time')
  assert.equal(requests[1].init.headers['X-Preview-Now'], '2026-01-01T00:01:00.000Z')

  runtime.services.rest.use(async (request) => {
    if (request.path === '/fake') return { fake: true }
    throw new Error('boom')
  })
  assert.deepEqual(await runtime.services.rest('/fake'), { fake: true })
  const fakeEntry = runtime.services.network.list().find((entry) => entry.path === '/fake')
  assert.equal(fakeEntry.status, 'ok')
  assert.deepEqual(fakeEntry.result, { fake: true })

  await assert.rejects(
    () => runtime.services.rest('/explode'),
    (error) => error.message === 'boom'
  )
  const errorEntry = runtime.services.network.list().find((entry) => entry.path === '/explode')
  assert.equal(errorEntry.status, 'error')
  assert.equal(errorEntry.error.message, 'boom')
})

test('runtime clock drives static backend helpers.now', async () => {
  const backend = defineStaticBackend({
    reset: () => ({}),
    handle: (ctx) => ({ now: ctx.helpers.now().toISOString() }),
  })
  const runtime = createRuntime({
    definition: makeDefinition({ staticBackend: backend }),
    config: { apiBase: '/api', storageKey: 'test-static' },
    mode: 'static',
    windowLike: makeWindow(),
    now: () => new Date('2026-01-01T00:00:00Z'),
  })
  runtime.services.clock.setOffset(60000)
  assert.deepEqual(await runtime.services.rest('/now'), { now: '2026-01-01T00:01:00.000Z' })
})

test('runtime installs simulation rules from config and logs hanging requests pending', async () => {
  const runtime = createRuntime({
    definition: makeDefinition(),
    config: {
      apiBase: '/api',
      storageKey: 'test-sim',
      simulation: { delayMs: 0, rules: [{ path: '/overview', hang: true }] },
    },
    mode: 'dev',
    fetchImpl: async () => response(200, '{}'),
    windowLike: makeWindow(),
  })
  let timer
  const outcome = await Promise.race([
    runtime.services.rest('/overview').then(() => 'resolved'),
    new Promise((resolvePromise) => {
      timer = setTimeout(() => resolvePromise('pending'), 10)
    }),
  ])
  clearTimeout(timer)
  assert.equal(outcome, 'pending')
  const entry = runtime.services.network.list()[0]
  assert.equal(entry.path, '/overview')
  assert.equal(entry.status, 'pending')
})

test('runtime exposes services.controls and emits onControlChange hooks', async () => {
  const changes = []
  const controls = normalizeControls([
    { id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] },
  ])
  const runtime = createRuntime({
    definition: makeDefinition({
      controls,
      setup: () => ({
        onControlChange: (payload, services) => {
          changes.push({ payload, hasControls: Boolean(services.controls) })
        },
      }),
    }),
    config: { apiBase: '/api', storageKey: 'test-preview' },
    mode: 'dev',
    fetchImpl: async () => response(200, 'null'),
    windowLike: makeWindow(),
  })
  assert.deepEqual(runtime.services.controls.getAll(), { loading: 'none' })
  assert.equal(runtime.services.controls.get('loading'), 'none')
  const result = runtime.controls.set('loading', 'app')
  assert.equal(result.ok, true)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(changes.length, 1)
  assert.equal(changes[0].payload.id, 'loading')
  assert.equal(changes[0].payload.value, 'app')
  assert.equal(changes[0].hasControls, true)
  assert.equal(runtime.services.controls.get('loading'), 'app')
})

test('host.navigate parses section and route params', async () => {
  const { host } = await import('../../src/browser/sdk/index.js')
  const { $route } = await import('../../src/browser/core/state.js')
  host.navigate('/settings?ppage=calendars&p_tab=x')
  assert.deepEqual($route.get(), {
    view: 'settings',
    section: 'calendars',
    params: { tab: 'x' },
  })
  host.navigate('/?p_a=1')
  assert.deepEqual($route.get(), { view: 'page', section: 'general', params: { a: '1' } })
})

test('runtime exposes events, files, host log, storage helpers and overrides', () => {
  let sawClipboard = null
  const runtime = createRuntime({
    definition: makeDefinition({
      setup: (services) => {
        sawClipboard = services.clipboard
        services.events.on('ping', () => {})
        return {}
      },
    }),
    config: { apiBase: '/api', storageKey: 'test-services' },
    mode: 'dev',
    fetchImpl: async () => response(200, '{}'),
    windowLike: makeWindow(),
    serviceOverrides: { clipboard: { writeText: async () => true } },
  })
  const { services } = runtime
  assert.equal(typeof services.events.on, 'function')
  assert.equal(typeof services.events.emit, 'function')
  assert.equal(typeof services.events.once, 'function')
  assert.equal(typeof services.files.pick, 'function')
  assert.equal(typeof services.files.download, 'function')
  assert.equal(typeof services.hostLog.list, 'function')
  assert.equal(typeof services.storage.keys, 'function')
  assert.equal(typeof services.storage.getJSON, 'function')
  assert.equal(typeof services.storage.setJSON, 'function')
  assert.equal(typeof services.storage.clear, 'function')
  assert.equal(sawClipboard.writeText, runtime.services.clipboard.writeText)
  let called = 0
  services.events.on('x', () => {
    throw new Error('bad listener')
  })
  services.events.on('x', () => {
    called += 1
  })
  assert.doesNotThrow(() => services.events.emit('x', 1))
  assert.equal(called, 1)
  services.host.navigate('/settings?ppage=data')
  assert.ok(services.hostLog.list().some((entry) => entry.kind === 'navigate'))
})

test('setup can change controls without throwing and serviceOverrides keep controls overrides', async () => {
  const controls = normalizeControls([
    { id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] },
  ])
  const setupCalls = []
  const customControls = {
    get: () => 'custom',
    getAll: () => ({ loading: 'custom' }),
    set: (id, value) => {
      setupCalls.push([id, value])
      return { ok: true }
    },
    reset: () => ({ ok: true, values: {} }),
    subscribe: () => () => {},
    atom: { get: () => ({}), set() {}, subscribe: () => () => {} },
  }
  let setupError = null
  const runtime = createRuntime({
    definition: makeDefinition({
      controls,
      setup: (services) => {
        try {
          services.controls.set('loading', 'app')
        } catch (error) {
          setupError = error
        }
        return {}
      },
    }),
    config: { apiBase: '/api', storageKey: 'test-setup-controls' },
    mode: 'dev',
    fetchImpl: async () => response(200, 'null'),
    windowLike: makeWindow(),
    serviceOverrides: { controls: customControls },
  })
  assert.equal(setupError, null)
  assert.equal(runtime.services.controls.get('loading'), 'custom')
  assert.deepEqual(setupCalls, [['loading', 'app']])
  assert.equal(runtime.controls.get('loading'), 'none')
  const internal = createRuntime({
    definition: makeDefinition({
      controls,
      setup: (services) => {
        services.controls.set('loading', 'app')
        return {}
      },
    }),
    config: { apiBase: '/api', storageKey: 'test-setup-internal-controls' },
    mode: 'dev',
    fetchImpl: async () => response(200, 'null'),
    windowLike: makeWindow(),
  })
  assert.equal(internal.controls.get('loading'), 'app')
  await new Promise((resolve) => setTimeout(resolve, 0))
})
