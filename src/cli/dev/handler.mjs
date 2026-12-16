import { basename, extname } from 'node:path'
import { frameworkStyleAssets } from '../framework/assets.mjs'
import { proxyToBackend, sendNotFound, serveFile, serveHtml } from './http.mjs'
import { renderIndexHtml } from '../framework/page.mjs'

const MIME_TYPES = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
}

/**
 * Build the dev HTTP request handler, including static asset routes,
 * Server-Sent Events reload channel and backend proxy.
 */
export function createDevHandler({ config, buildFile, backendPort }) {
  const reloadClients = new Set()
  const styleRoutes = new Map(frameworkStyleAssets().map((asset) => [`/${asset.name}`, asset]))
  const apiBase = String(config.apiBase || '').replace(/\/+$/, '')
  const iconRoute = `/${basename(config.icon)}`
  const iconType = MIME_TYPES[extname(config.iconFile).toLowerCase()] || 'application/octet-stream'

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
    if (apiBase && (pathname === apiBase || pathname.startsWith(`${apiBase}/`))) return true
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
    const styleAsset = styleRoutes.get(pathname)
    if (styleAsset) {
      serveFile(res, styleAsset.file, styleAsset.contentType)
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

  return { handler, broadcastReload, closeClients }
}
