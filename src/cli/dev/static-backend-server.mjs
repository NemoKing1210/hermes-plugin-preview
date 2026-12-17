import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createStaticEngine } from '../../browser/static/engine.js'
import { PreviewApiError } from '../../browser/static/backend.js'
import { loadStaticBackend } from './static-backend-loader.mjs'

function createFileStorage(file) {
  const map = new Map()
  try {
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      if (parsed && typeof parsed === 'object') {
        for (const [key, value] of Object.entries(parsed)) map.set(key, String(value))
      }
    }
  } catch {
    // Corrupt storage starts empty.
  }
  const persist = () => {
    try {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify(Object.fromEntries(map)))
    } catch {
      // Persistence is best-effort.
    }
  }
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      map.set(key, String(value))
      persist()
    },
    removeItem(key) {
      map.delete(key)
      persist()
    },
  }
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  })
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('error', reject)
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve(undefined)
        return
      }
      const text = Buffer.concat(chunks).toString('utf8')
      if (!text.trim()) {
        resolve(undefined)
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new Error('bad json'))
      }
    })
  })
}

function writeDownload(res, payload) {
  const content = payload.content
  const body =
    typeof content === 'string'
      ? Buffer.from(content, 'utf8')
      : Buffer.from(content.buffer ? content : new Uint8Array(content))
  res.writeHead(200, {
    'Content-Type': payload.contentType || 'application/octet-stream',
    'Content-Length': body.length,
    'Content-Disposition': `attachment; filename="${payload.filename}"`,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  })
  res.end(body)
}

export async function startStaticBackendServer({
  root,
  config,
  dataset = { scenarios: {} },
  dataDir,
  scenario = 'demo',
} = {}) {
  const backend = await loadStaticBackend(root)
  const storage = createFileStorage(
    join(dataDir || join(root, '.preview-data'), 'static-backend-state.json')
  )
  const clock = { offsetMs: 0 }
  let activeScenario = scenario
  let download = null
  const scenarios = Object.keys(dataset.scenarios || {})
  const engine = createStaticEngine({
    backend,
    config,
    dataset,
    scenarios,
    storage,
    download: (payload) => {
      download = payload
    },
    now: () => new Date(Date.now() + clock.offsetMs),
  })
  const initial = await engine.state()
  if (scenario && initial.scenario !== scenario) {
    await engine.reset(scenario)
    activeScenario = scenario
  } else {
    activeScenario = initial.scenario || scenario
  }

  const basePath = String((config && config.apiBase) || '').replace(/\/+$/, '')
  let queue = Promise.resolve()

  async function handleOne(req, res) {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const pathname = url.pathname || '/'
    const method = String(req.method || 'GET').toUpperCase()
    let body
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      try {
        body = await readJsonBody(req)
      } catch {
        sendJson(res, 400, { code: 'bad_request', params: {}, detail: null })
        return
      }
    }
    if (pathname === '/__preview/ping') {
      sendJson(res, 200, { ok: true })
      return
    }
    if (pathname === '/__preview/state' && method === 'GET') {
      sendJson(res, 200, { scenario: activeScenario })
      return
    }
    if (pathname === '/__preview/reset' && method === 'POST') {
      const requested =
        (body && typeof body === 'object' && body.scenario) ||
        url.searchParams.get('scenario') ||
        activeScenario
      await engine.reset(String(requested))
      activeScenario = String(requested)
      sendJson(res, 200, { ok: true, scenario: activeScenario })
      return
    }
    if (pathname === '/__preview/clock' && method === 'POST') {
      const data = body && typeof body === 'object' ? body : {}
      if ('offsetMs' in data) {
        if (typeof data.offsetMs !== 'number' || !Number.isFinite(data.offsetMs)) {
          sendJson(res, 400, { code: 'bad_request', params: { field: 'offsetMs' }, detail: null })
          return
        }
        clock.offsetMs = Math.trunc(data.offsetMs)
      } else if ('advanceMs' in data) {
        if (typeof data.advanceMs !== 'number' || !Number.isFinite(data.advanceMs)) {
          sendJson(res, 400, { code: 'bad_request', params: { field: 'advanceMs' }, detail: null })
          return
        }
        clock.offsetMs += Math.trunc(data.advanceMs)
      } else {
        sendJson(res, 400, { code: 'bad_request', params: {}, detail: null })
        return
      }
      sendJson(res, 200, { offsetMs: clock.offsetMs })
      return
    }
    let rel = null
    if (!basePath) rel = pathname
    else if (pathname === basePath) rel = '/'
    else if (pathname.startsWith(`${basePath}/`)) rel = pathname.slice(basePath.length)
    if (rel === null) {
      sendJson(res, 404, { code: 'not_found', params: {}, detail: null })
      return
    }
    download = null
    try {
      const result = await engine.request(`${rel}${url.search}`, { method, body })
      if (download) {
        writeDownload(res, download)
        return
      }
      sendJson(res, 200, result)
    } catch (error) {
      if (error instanceof PreviewApiError) {
        sendJson(res, error.status || 400, {
          code: error.code || 'request_failed',
          params: error.params || {},
          detail: error.detail ?? null,
        })
        return
      }
      sendJson(res, 500, { code: 'unknown', params: {}, detail: null })
    }
  }

  const server = createServer((req, res) => {
    queue = queue
      .then(() => handleOne(req, res))
      .catch(() => {
        if (!res.headersSent) sendJson(res, 500, { code: 'unknown', params: {}, detail: null })
        else res.end()
      })
  })
  const port = await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve(server.address().port)
    })
  })
  return {
    port,
    url: `http://127.0.0.1:${port}`,
    scenario: () => activeScenario,
    reset: (next) => engine.reset(next).then(() => (activeScenario = next)),
    close: () =>
      new Promise((resolve) => {
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}
