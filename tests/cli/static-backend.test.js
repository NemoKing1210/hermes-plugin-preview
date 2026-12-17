import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadStaticBackend } from '../../src/cli/dev/static-backend-loader.mjs'
import { startStaticBackendServer } from '../../src/cli/dev/static-backend-server.mjs'
import { createStaticBackendManager } from '../../src/cli/dev/static-backend-manager.mjs'

function makePlugin() {
  const root = mkdtempSync(join(tmpdir(), 'hermes-static-backend-'))
  mkdirSync(join(root, 'preview'), { recursive: true })
  writeFileSync(
    join(root, 'preview', 'static-backend.js'),
    `import { defineStaticBackend, PreviewApiError, reply } from '@nemoking/hermes-plugin-preview'
export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    const scenarios = (ctx.dataset && ctx.dataset.scenarios) || {}
    const seed = scenarios[scenario] || { items: [] }
    return { items: ctx.helpers.clone(seed.items || []) }
  },
  handle(ctx) {
    if (ctx.method === 'GET' && ctx.path === '/health') return { ok: true, scenario: ctx.scenario }
    if (ctx.method === 'GET' && ctx.path === '/items') return { items: ctx.state.items }
    if (ctx.method === 'POST' && ctx.path === '/items') {
      ctx.state.items.push({ id: ctx.state.items.length + 1, name: ctx.body.name })
      return { items: ctx.state.items }
    }
    if (ctx.method === 'GET' && ctx.path === '/echo') return { q: ctx.query.get('q') }
    if (ctx.method === 'GET' && ctx.path === '/now') return { now: ctx.helpers.now().toISOString() }
    if (ctx.method === 'GET' && ctx.path === '/bad') {
      throw new PreviewApiError('bad_request', { status: 400, params: { field: 'x' } })
    }
    if (ctx.method === 'GET' && ctx.path === '/download') {
      return reply.download('items.txt', 'text/plain', 'hello')
    }
    throw new PreviewApiError('not_found', { status: 404 })
  },
})
`
  )
  return root
}

function makeConfig(apiBase = '/api/plugins/demo') {
  return { apiBase, storageKey: 'demo-preview' }
}

test('loadStaticBackend rejects missing and invalid adapters', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'hermes-static-missing-'))
  try {
    await assert.rejects(() => loadStaticBackend(empty), /static-backend/i)
  } finally {
    rmSync(empty, { recursive: true, force: true })
  }
  const root = makePlugin()
  try {
    writeFileSync(join(root, 'preview', 'static-backend.js'), 'export default { nope: true }\n')
    await assert.rejects(() => loadStaticBackend(root), /static backend/i)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('static backend server serves preview and API contracts', async () => {
  const root = makePlugin()
  const dataDir = join(root, '.preview-data')
  const dataset = {
    scenarios: { demo: { items: [{ id: 1, name: 'Alpha' }] }, empty: { items: [] } },
  }
  const server = await startStaticBackendServer({
    root,
    config: makeConfig(),
    dataset,
    dataDir,
    scenario: 'demo',
  })
  const request = async (path, init) => {
    const response = await fetch(`${server.url}${path}`, init)
    const text = await response.text()
    let body = null
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }
    return { status: response.status, body, headers: response.headers }
  }
  try {
    assert.deepEqual((await request('/__preview/ping')).body, { ok: true })
    assert.deepEqual((await request('/__preview/state')).body, { scenario: 'demo' })
    assert.deepEqual((await request('/api/plugins/demo/items')).body, {
      items: [{ id: 1, name: 'Alpha' }],
    })
    const created = await request('/api/plugins/demo/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Beta' }),
    })
    assert.equal(created.status, 200)
    assert.equal(created.body.items.length, 2)
    assert.deepEqual((await request('/api/plugins/demo/echo?q=hey')).body, { q: 'hey' })
    const bad = await request('/api/plugins/demo/bad')
    assert.equal(bad.status, 400)
    assert.deepEqual(bad.body, { code: 'bad_request', params: { field: 'x' }, detail: null })
    const missing = await request('/wrong/items')
    assert.equal(missing.status, 404)
    assert.deepEqual(missing.body, { code: 'not_found', params: {}, detail: null })

    const before = (await request('/api/plugins/demo/now')).body.now
    const clock = await request('/__preview/clock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offsetMs: 60000 }),
    })
    assert.deepEqual(clock.body, { offsetMs: 60000 })
    const after = (await request('/api/plugins/demo/now')).body.now
    assert.ok(Date.parse(after) - Date.parse(before) >= 55000)

    const reset = await request('/__preview/reset?scenario=empty', { method: 'POST' })
    assert.deepEqual(reset.body, { ok: true, scenario: 'empty' })
    assert.deepEqual((await request('/api/plugins/demo/items')).body, { items: [] })
    await request('/api/plugins/demo/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Persisted' }),
    })

    const download = await request('/api/plugins/demo/download')
    assert.equal(download.status, 200)
    assert.equal(download.headers.get('content-type'), 'text/plain')
    assert.match(download.headers.get('content-disposition'), /items\.txt/)
    assert.equal(download.body, 'hello')
  } finally {
    await server.close()
  }

  const second = await startStaticBackendServer({
    root,
    config: makeConfig(),
    dataset,
    dataDir,
    scenario: 'empty',
  })
  try {
    assert.deepEqual((await (await fetch(`${second.url}/api/plugins/demo/items`)).json()).items, [
      { id: 1, name: 'Persisted' },
    ])
  } finally {
    await second.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('static backend manager restarts with updated dataset', async () => {
  const root = makePlugin()
  const dataDir = join(root, '.preview-data')
  let dataset = { scenarios: { demo: { items: [{ id: 1, name: 'Alpha' }] } } }
  const config = makeConfig()
  const manager = createStaticBackendManager({
    root,
    dataDir,
    scenario: 'demo',
    getConfig: () => config,
    getDataset: () => dataset,
  })
  try {
    const started = await manager.start()
    assert.ok(started.port > 0)
    const first = await (
      await fetch(`http://127.0.0.1:${manager.port()}/api/plugins/demo/items`)
    ).json()
    assert.deepEqual(
      first.items.map((item) => item.name),
      ['Alpha']
    )
    dataset = { scenarios: { demo: { items: [{ id: 1, name: 'Beta' }] } } }
    assert.equal(await manager.restart('scenarios changed'), true)
    const second = await (
      await fetch(`http://127.0.0.1:${manager.port()}/api/plugins/demo/items`)
    ).json()
    assert.ok(Array.isArray(second.items))
    assert.ok(manager.port() > 0)
  } finally {
    await manager.close()
    rmSync(root, { recursive: true, force: true })
  }
})
