import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startDevServer } from '../../src/cli/commands/dev.mjs'
import { renderIndexHtml } from '../../src/cli/framework/page.mjs'

const SAMPLE_PLUGIN = fileURLToPath(new URL('../../examples/sample-plugin', import.meta.url))
const silent = { write() {} }

function withTimeout(promise, message, ms = 5000) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms)
    }),
  ]).finally(() => clearTimeout(timer))
}

function openSse(url) {
  return new Promise((resolve, reject) => {
    const req = get(url, (res) => {
      res.setEncoding('utf8')
      resolve({ req, res })
    })
    req.on('error', reject)
  })
}

test('renderIndexHtml escapes title and links assets for a base path', () => {
  const html = renderIndexHtml({
    title: 'A <B> & C',
    iconHref: '/plugin-icon.png',
    base: '/',
    scriptSrc: '/preview.js',
  })
  assert.match(html, /<title>A &lt;B&gt; &amp; C<\/title>/)
  assert.match(html, /<link rel="icon" type="image\/png" href="\/plugin-icon\.png" \/>/)
  assert.match(html, /<link rel="stylesheet" href="\/codicon\.css" \/>/)
  assert.match(html, /<link rel="stylesheet" href="\/preview\.css" \/>/)
  assert.match(html, /<link rel="stylesheet" href="\/shell\.css" \/>/)
  assert.match(html, /<script type="module" src="\/preview\.js"><\/script>/)
  assert.match(html, /prefers-color-scheme: dark/)
  assert.match(html, /preview-errors/)
})

test('startDevServer serves the preview shell and proxies the Python backend', async () => {
  const server = await startDevServer({
    root: SAMPLE_PLUGIN,
    port: 0,
    scenario: 'demo',
    open: false,
    stdout: silent,
    stderr: silent,
  })
  const base = server.url
  try {
    const page = await fetch(`${base}/`)
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-type') || '', /text\/html/)
    const html = await page.text()
    assert.match(html, /<title>Sample Plugin · Preview sandbox<\/title>/)
    assert.match(html, /href="\/codicon\.css"/)
    assert.match(html, /href="\/preview\.css"/)
    assert.match(html, /href="\/shell\.css"/)
    assert.match(html, /src="\/preview\.js"/)
    assert.match(html, /href="\/plugin-icon\.png"/)

    const bundle = await fetch(`${base}/preview.js`)
    assert.equal(bundle.status, 200)
    assert.match(await bundle.text(), /Sample Plugin/)

    const previewCss = await fetch(`${base}/preview.css`)
    assert.equal(previewCss.status, 200)
    assert.match(await previewCss.text(), /--theme-primary/)

    const shellCss = await fetch(`${base}/shell.css`)
    assert.equal(shellCss.status, 200)
    assert.match(await shellCss.text(), /--pv-chrome-height/)

    const codiconCss = await fetch(`${base}/codicon.css`)
    assert.equal(codiconCss.status, 200)
    assert.match(await codiconCss.text(), /codicon/)

    const icon = await fetch(`${base}/plugin-icon.png`)
    assert.equal(icon.status, 200)
    const iconBytes = [...new Uint8Array(await icon.arrayBuffer())]
    assert.deepEqual(iconBytes.slice(0, 4), [0x89, 0x50, 0x4e, 0x47])

    const items = await fetch(`${base}/api/plugins/sample-plugin/items`)
    assert.equal(items.status, 200)
    assert.deepEqual(await items.json(), {
      items: [
        { id: 1, name: 'Alpha' },
        { id: 2, name: 'Beta' },
      ],
    })

    const created = await fetch(`${base}/api/plugins/sample-plugin/items`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Gamma' }),
    })
    assert.equal(created.status, 200)
    assert.deepEqual(await created.json(), {
      items: [
        { id: 1, name: 'Alpha' },
        { id: 2, name: 'Beta' },
        { id: 3, name: 'Gamma' },
      ],
    })

    const exported = await fetch(`${base}/api/plugins/sample-plugin/export?format=json`)
    assert.equal(exported.status, 200)
    assert.equal(exported.headers.get('content-disposition'), 'attachment; filename="items.json"')
    assert.deepEqual((await exported.json()).items.length, 3)

    const state = await fetch(`${base}/__preview/state`)
    assert.equal(state.status, 200)
    assert.deepEqual(await state.json(), { scenario: 'demo' })

    const favicon = await fetch(`${base}/favicon.ico`)
    assert.equal(favicon.status, 204)

    const missing = await fetch(`${base}/does-not-exist`)
    assert.equal(missing.status, 404)
    assert.equal((await missing.json()).code, 'not_found')
  } finally {
    await server.close()
  }

  await assert.rejects(fetch(`${base}/`))
})

test('startDevServer broadcasts reload events to SSE clients', async () => {
  const server = await startDevServer({
    root: SAMPLE_PLUGIN,
    port: 0,
    scenario: 'demo',
    open: false,
    stdout: silent,
    stderr: silent,
  })
  let sse
  try {
    sse = await openSse(`${server.url}/__preview/events`)
    assert.match(sse.res.headers['content-type'] || '', /text\/event-stream/)
    let buffer = ''
    const connected = withTimeout(
      new Promise((resolve) => {
        sse.res.on('data', (chunk) => {
          buffer += chunk
          if (buffer.includes(': connected')) resolve()
        })
      }),
      'timed out waiting for SSE connection'
    )
    await connected

    const reloaded = withTimeout(
      new Promise((resolve) => {
        sse.res.on('data', (chunk) => {
          buffer += chunk
          if (buffer.includes('data: reload')) resolve()
        })
      }),
      'timed out waiting for reload event'
    )
    server.broadcastReload()
    await reloaded
  } finally {
    if (sse) sse.req.destroy()
    await server.close()
  }
})

function copySamplePlugin() {
  const dir = mkdtempSync(join(tmpdir(), 'hermes-preview-dev-'))
  cpSync(SAMPLE_PLUGIN, dir, {
    recursive: true,
    filter: (source) => {
      const normalized = source.replace(/\\/g, '/')
      return (
        !normalized.includes('/.preview-data') &&
        !normalized.includes('/preview/.build') &&
        !normalized.includes('/__pycache__')
      )
    },
  })
  return dir
}

async function waitFor(check, message, timeoutMs = 15000) {
  const started = Date.now()
  let lastError = null
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await check()
      if (value) return value
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error(`${message}${lastError ? `: ${lastError.message}` : ''}`)
}

test('startDevServer logs proxy requests in verbose mode', async () => {
  let output = ''
  const stdout = { write: (text) => (output += text) }
  const server = await startDevServer({
    root: SAMPLE_PLUGIN,
    port: 0,
    verbose: true,
    stdout,
    stderr: silent,
  })
  try {
    const response = await fetch(`${server.url}/api/plugins/sample-plugin/items`)
    assert.equal(response.status, 200)
    await response.json()
    await waitFor(
      () =>
        output.includes('[proxy] GET /api/plugins/sample-plugin/items -> 200') &&
        output.includes('[preview] backend listening on port'),
      'timed out waiting for verbose proxy log'
    )
  } finally {
    await server.close()
  }
})

test('startDevServer reloads config and scenarios on change', async () => {
  const root = copySamplePlugin()
  const server = await startDevServer({ root, port: 0, stdout: silent, stderr: silent })
  try {
    const configPath = join(root, 'preview', 'config.json')
    const config = JSON.parse(readFileSync(configPath, 'utf8'))
    config.title = 'Reloaded Plugin'
    writeFileSync(configPath, JSON.stringify(config, null, 2))

    const html = await waitFor(async () => {
      const response = await fetch(`${server.url}/`)
      if (!response.ok) return null
      const text = await response.text()
      return text.includes('<title>Reloaded Plugin · Preview sandbox</title>') ? text : null
    }, 'timed out waiting for config reload')
    assert.match(html, /<title>Reloaded Plugin · Preview sandbox<\/title>/)

    const scenariosPath = join(root, 'preview', 'scenarios.json')
    const dataset = JSON.parse(readFileSync(scenariosPath, 'utf8'))
    dataset.scenarios.demo.items[0].name = 'Omega'
    writeFileSync(scenariosPath, JSON.stringify(dataset, null, 2))

    const items = await waitFor(async () => {
      const response = await fetch(`${server.url}/api/plugins/sample-plugin/items`)
      if (!response.ok) return null
      const payload = await response.json()
      return payload.items && payload.items[0] && payload.items[0].name === 'Omega' ? payload : null
    }, 'timed out waiting for scenarios reload')
    assert.equal(items.items[0].name, 'Omega')
  } finally {
    await server.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('startDevServer restarts the backend when backend.py changes', async () => {
  const root = copySamplePlugin()
  const server = await startDevServer({ root, port: 0, stdout: silent, stderr: silent })
  try {
    const health = await waitFor(async () => {
      const response = await fetch(`${server.url}/api/plugins/sample-plugin/health`)
      if (!response.ok) return null
      const payload = await response.json()
      return payload.ok ? payload : null
    }, 'timed out waiting for backend health')
    assert.equal(health.reloaded, undefined)

    const backendPath = join(root, 'preview', 'backend.py')
    const source = readFileSync(backendPath, 'utf8')
    const updated = source.replace(
      'return {"ok": True, "scenario": self.scenario}',
      'return {"ok": True, "scenario": self.scenario, "reloaded": True}'
    )
    assert.notEqual(updated, source, 'expected backend source marker to exist')
    writeFileSync(backendPath, updated)

    const reloaded = await waitFor(async () => {
      const response = await fetch(`${server.url}/api/plugins/sample-plugin/health`)
      if (!response.ok) return null
      const payload = await response.json()
      return payload.reloaded ? payload : null
    }, 'timed out waiting for backend restart')
    assert.equal(reloaded.reloaded, true)
  } finally {
    await server.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('dev server runs static backend runtime through the dev proxy', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { startDevServer } = await import('../../src/cli/commands/dev.mjs')
  const root = mkdtempSync(join(tmpdir(), 'hermes-dev-static-'))
  try {
    mkdirSync(join(root, 'preview'), { recursive: true })
    mkdirSync(join(root, 'docs', 'assets'), { recursive: true })
    writeFileSync(join(root, 'plugin.yaml'), 'name: demo-plugin\n')
    writeFileSync(join(root, 'docs', 'assets', 'plugin-icon.png'), 'png')
    writeFileSync(
      join(root, 'preview', 'config.json'),
      JSON.stringify({ backend: { runtime: 'static' } })
    )
    writeFileSync(
      join(root, 'preview', 'preview.js'),
      `import { jsx } from 'react/jsx-runtime'\nimport { definePreview } from '@nemoking/hermes-plugin-preview'\nexport default definePreview({ navigation: [{ id: 'v', label: 'V', items: [{ id: 'p', label: 'P', view: 'page' }] }], scenarios: [{ id: 'demo', label: 'Demo' }], render: () => null })\n`
    )
    writeFileSync(
      join(root, 'preview', 'static-backend.js'),
      `import { defineStaticBackend } from '@nemoking/hermes-plugin-preview'\nexport default defineStaticBackend({ reset: () => ({}), handle: (ctx) => ({ ok: ctx.path === '/health' }) })\n`
    )
    writeFileSync(
      join(root, 'preview', 'scenarios.json'),
      JSON.stringify({ scenarios: { demo: {} } })
    )
    const server = await startDevServer({
      root,
      port: 0,
      scenario: 'demo',
      watch: false,
      stdout: { write() {} },
      stderr: { write() {} },
    })
    try {
      const ping = await fetch(`${server.url}/__preview/ping`).then((res) => res.json())
      assert.deepEqual(ping, { ok: true })
      const state = await fetch(`${server.url}/__preview/state`).then((res) => res.json())
      assert.deepEqual(state, { scenario: 'demo' })
    } finally {
      await server.close()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('startDevServer appends locale and state bootstrap query to the URL', async () => {
  const { startDevServer } = await import('../../src/cli/commands/dev.mjs')
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-dev-query-'))
  const previous = process.env.PYTHONPATH
  process.env.PYTHONPATH = [path.resolve('src/python'), previous || '']
    .filter(Boolean)
    .join(path.delimiter)
  try {
    const server = await startDevServer({
      root: path.resolve('examples/sample-plugin'),
      port: 0,
      scenario: 'demo',
      locale: 'ru',
      state: 'loading-app',
      watch: false,
      stdout: { write() {} },
      stderr: { write() {} },
    })
    try {
      assert.match(server.url, /\?locale=ru&state=loading-app$/)
    } finally {
      await server.close()
    }
  } finally {
    if (previous === undefined) delete process.env.PYTHONPATH
    else process.env.PYTHONPATH = previous
    fs.rmSync(root, { recursive: true, force: true })
  }
})
