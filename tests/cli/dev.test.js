import { test } from 'node:test'
import assert from 'node:assert/strict'
import { get } from 'node:http'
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
