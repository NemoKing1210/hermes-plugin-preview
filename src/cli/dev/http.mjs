import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'

export function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

export function sendNotFound(res) {
  sendJson(res, 404, { code: 'not_found', params: {}, detail: 'Not found' })
}

export function serveFile(res, file, contentType) {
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

export function serveHtml(res, html) {
  const body = Buffer.from(html, 'utf8')
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function listenOnce(server, port, host = '127.0.0.1') {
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
    server.listen(port, host)
  })
}

export async function listenNear(server, startPort, host = '127.0.0.1') {
  if (startPort === 0) {
    await listenOnce(server, 0, host)
    return server.address().port
  }
  for (let candidate = startPort; candidate <= startPort + 20; candidate += 1) {
    try {
      await listenOnce(server, candidate, host)
      return candidate
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error
    }
  }
  throw new Error(`could not find a free port near ${startPort}`)
}

export function openBrowser(url) {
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

export function proxyToBackend(req, res, backendPort) {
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
