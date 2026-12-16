import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codiconDir } from './assets.mjs'
import { spawnBackend, stopBackend } from './backend.mjs'
import { watchPreviewBundle } from './bundle.mjs'
import { loadConfig } from './config.mjs'
import { renderIndexHtml } from './page.mjs'

const BROWSER_DIR = resolve(fileURLToPath(new URL('../browser', import.meta.url)))
const PREVIEW_CSS = join(BROWSER_DIR, 'styles.css')
const SHELL_CSS = join(BROWSER_DIR, 'shell.css')

const MIME_TYPES = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function sendNotFound(res) {
  sendJson(res, 404, { code: 'not_found', params: {}, detail: 'Not found' })
}

function serveFile(res, file, contentType) {
  let body
  try {
    body = readFileSync(file)
  } catch {
    sendNotFound(res)
    return
  }
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function serveHtml(res, html) {
  const body = Buffer.from(html, 'utf8')
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function listenOnce(server, port) {
  return new Promise((resolvePromise, rejectPromise) => {
    const onError = (error) => {
      server.off('listening', onListening)
      rejectPromise(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolvePromise()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

async function listenNear(server, startPort) {
  if (startPort === 0) {
    await listenOnce(server, 0)
    return server.address().port
  }
  for (let candidate = startPort; candidate <= startPort + 20; candidate += 1) {
    try {
      await listenOnce(server, candidate)
      return candidate
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error(`could not find a free port near ${startPort}`)
}

function openBrowser(url) {
  let command
  let args
  if (process.platform === 'win32') {
    command = 'cmd'
    args = ['/c', 'start', '', url]
  } else if (process.platform === 'darwin') {
    command = 'open'
    args = [url]
  } else {
    command = 'xdg-open'
    args = [url]
  }
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.on('error', () => {})
    child.unref()
  } catch {
    // opening the browser is best-effort; the URL is printed
  }
}

function proxyToBackend(req, res, backendPort) {
  const chunks = []
  req.on('data', (chunk) => chunks.push(chunk))
  req.on('error', () => {
    try {
      res.destroy()
    } catch {
      // ignore
    }
  })
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    const headers = { ...req.headers }
    delete headers.connection
    delete headers['keep-alive']
    delete headers['proxy-connection']
    delete headers['transfer-encoding']
    delete headers.upgrade
    headers.host = `127.0.0.1:${backendPort}`
    if (body.length > 0 || req.headers['content-length'] !== undefined) {
      headers['content-length'] = String(body.length)
    } else {
      delete headers['content-length']
    }

    const upstream = httpRequest(
      {
        host: '127.0.0.1',
        port: backendPort,
        method: req.method,
        path: req.url,
        headers,
      },
      (upstreamRes) => {
        const responseChunks = []
        upstreamRes.on('data', (chunk) => responseChunks.push(chunk))
        upstreamRes.on('end', () => {
          const responseBody = Buffer.concat(responseChunks)
          const responseHeaders = { ...upstreamRes.headers }
          delete responseHeaders.connection
          delete responseHeaders['keep-alive']
          delete responseHeaders['transfer-encoding']
          delete responseHeaders['content-length']
          responseHeaders['content-length'] = String(responseBody.length)
          res.writeHead(upstreamRes.statusCode || 502, responseHeaders)
          res.end(responseBody)
        })
      }
    )

    upstream.on('error', (error) => {
      if (!res.headersSent) {
        sendJson(res, 502, { code: 'network_error', params: {}, detail: error.message })
      } else {
        res.end()
      }
    })

    if (body.length > 0) upstream.write(body)
    upstream.end()
  })
}

export async function startDevServer({
  root,
  port = 4173,
  scenario = 'demo',
  open = false,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  const rootPath = resolve(root)
  const log = (line = '') => stdout.write(`${line}\n`)
  const config = loadConfig(rootPath)
  const buildFile = join(config.previewDir, '.build', 'preview.js')
  const dataDir = join(rootPath, '.preview-data')
  const reloadClients = new Set()

  function broadcastReload() {
    for (const client of reloadClients) {
      try {
        client.write('data: reload\n\n')
      } catch {
        reloadClients.delete(client)
      }
    }
  }

  let watcher
  let backend
  try {
    log('[preview] seeding sandbox data…')
    backend = await spawnBackend({
      root: rootPath,
      config,
      scenario,
      dataDir,
      stderr,
    })
    log('[preview] building desktop bundle…')
    watcher = await watchPreviewBundle({
      root: rootPath,
      outfile: buildFile,
      staticMode: false,
      onRebuild: () => {
        log('[preview] rebuilt — reloading browser')
        broadcastReload()
      },
    })
  } catch (error) {
    if (watcher) await watcher.dispose().catch(() => {})
    if (backend) await stopBackend(backend.child).catch(() => {})
    throw error
  }

  const apiBase = String(config.apiBase || '').replace(/\/+$/, '')
  const iconRoute = `/${basename(config.icon)}`
  const iconType = MIME_TYPES[extname(config.iconFile).toLowerCase()] || 'application/octet-stream'

  function isProxyPath(pathname) {
    if (apiBase && (pathname === apiBase || pathname.startsWith(`${apiBase}/`))) return true
    return pathname.startsWith('/__preview/')
  }

  const server = createServer((req, res) => {
    let pathname
    try {
      pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    } catch {
      sendNotFound(res)
      return
    }

    if (pathname === '/' || pathname === '/index.html') {
      serveHtml(
        res,
        renderIndexHtml({
          title: `${config.title} · ${config.subtitle}`,
          iconHref: iconRoute,
          base: '/',
          scriptSrc: '/preview.js',
        })
      )
      return
    }
    if (pathname === '/preview.js') {
      serveFile(res, buildFile, 'text/javascript; charset=utf-8')
      return
    }
    if (pathname === '/preview.css') {
      serveFile(res, PREVIEW_CSS, 'text/css; charset=utf-8')
      return
    }
    if (pathname === '/shell.css') {
      serveFile(res, SHELL_CSS, 'text/css; charset=utf-8')
      return
    }
    if (pathname === '/codicon.css') {
      serveFile(res, join(codiconDir(), 'codicon.css'), 'text/css; charset=utf-8')
      return
    }
    if (pathname === '/codicon.ttf') {
      serveFile(res, join(codiconDir(), 'codicon.ttf'), 'font/ttf')
      return
    }
    if (pathname === iconRoute) {
      serveFile(res, config.iconFile, iconType)
      return
    }
    if (pathname === '/__preview/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })
      res.write(': connected\n\n')
      reloadClients.add(res)
      const drop = () => reloadClients.delete(res)
      req.on('close', drop)
      res.on('close', drop)
      return
    }
    if (isProxyPath(pathname)) {
      proxyToBackend(req, res, backend.port)
      return
    }
    if (pathname === '/favicon.ico') {
      res.writeHead(204)
      res.end()
      return
    }
    sendNotFound(res)
  })

  let actualPort
  try {
    actualPort = await listenNear(server, port)
  } catch (error) {
    await watcher.dispose().catch(() => {})
    await stopBackend(backend.child).catch(() => {})
    throw error
  }

  const url = `http://127.0.0.1:${actualPort}`
  log('')
  log(`  ${config.title} preview: ${url}`)
  log(`  Sandbox data: ${dataDir}`)
  const scenarioIds = Object.keys(watcher.dataset?.scenarios || {})
  if (scenarioIds.length > 0) {
    log(`  Scenarios: ${scenarioIds.join(' | ')} (switch in the toolbar)`)
  }
  log('  Press Ctrl+C to stop.')
  log('')
  if (open) openBrowser(url)

  let closePromise
  function close() {
    if (closePromise) return closePromise
    closePromise = (async () => {
      for (const client of reloadClients) {
        try {
          client.end()
        } catch {
          // ignore
        }
      }
      reloadClients.clear()

      await new Promise((resolvePromise) => {
        let done = false
        const finish = () => {
          if (done) return
          done = true
          resolvePromise()
        }
        try {
          server.close(finish)
        } catch {
          finish()
          return
        }
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
      })

      await watcher.dispose().catch(() => {})
      await stopBackend(backend.child).catch(() => {})
    })()
    return closePromise
  }

  return { url, port: actualPort, close, broadcastReload }
}
