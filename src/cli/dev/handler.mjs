import { basename, extname } from 'node:path'
import { frameworkStyleAssets } from '../framework/assets.mjs'
import { proxyToBackend, sendJson, sendNotFound, serveFile, serveHtml } from './http.mjs'
import { renderIndexHtml } from '../framework/page.mjs'

const MIME_TYPES = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
}

function routeState(config) {
  return {
    config,
    apiBase: String(config.apiBase || '').replace(/\/+$/, ''),
    iconRoute: `/${basename(config.icon)}`,
    iconType: MIME_TYPES[extname(config.iconFile).toLowerCase()] || 'application/octet-stream',
  }
}

/**
 * Build the dev HTTP request handler, including static asset routes,
 * Server-Sent Events reload channel and backend proxy.
 */
export function createDevHandler({
  config,
  buildFile,
  backendPort = null,
  getBackendPort,
  verbose = false,
  log = () => {},
}) {
  const reloadClients = new Set()
  const styleRoutes = new Map(frameworkStyleAssets().map((asset) => [`/${asset.name}`, asset]))
  const portGetter = typeof getBackendPort === 'function' ? getBackendPort : () => backendPort
  let state = routeState(config)

  function setConfig(nextConfig) {
    state = routeState(nextConfig)
  }

  function broadcastReload() {
    for (const client of reloadClients) {
      try {
        client.write('data: reload\n\n')
      } catch {
        reloadClients.delete(client)
      }
    }
  }

  function closeClients() {
    for (const client of reloadClients) {
      try {
        client.end()
      } catch {
        // ignore
      }
    }
    reloadClients.clear()
  }

  function isProxyPath(pathname) {
    if (state.apiBase && (pathname === state.apiBase || pathname.startsWith(`${state.apiBase}/`))) {
      return true
    }
    return pathname.startsWith('/__preview/')
  }

  function handler(req, res) {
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
          title: `${state.config.title} · ${state.config.subtitle}`,
          iconHref: state.iconRoute,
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
    const styleAsset = styleRoutes.get(pathname)
    if (styleAsset) {
      serveFile(res, styleAsset.file, styleAsset.contentType)
      return
    }
    if (pathname === state.iconRoute) {
      serveFile(res, state.config.iconFile, state.iconType)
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
      const startedAt = Date.now()
      if (verbose && pathname !== '/__preview/events') {
        res.once('finish', () => {
          const elapsed = Date.now() - startedAt
          log(`[proxy] ${req.method} ${req.url} -> ${res.statusCode} (${elapsed}ms)`)
        })
      }
      const backendPort = portGetter()
      if (!backendPort) {
        sendJson(res, 503, {
          code: 'backend_unavailable',
          params: {},
          detail: 'Preview backend is restarting',
        })
        return
      }
      proxyToBackend(req, res, backendPort)
      return
    }
    if (pathname === '/favicon.ico') {
      res.writeHead(204)
      res.end()
      return
    }
    sendNotFound(res)
  }

  return { handler, broadcastReload, closeClients, setConfig }
}
