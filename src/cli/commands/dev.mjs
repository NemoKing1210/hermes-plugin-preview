import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { spawnBackend, stopBackend } from '../dev/backend.mjs'
import { watchPreviewBundle } from '../framework/bundle.mjs'
import { loadConfig } from '../project/config.mjs'
import { createDevHandler } from '../dev/handler.mjs'
import { listenNear, openBrowser } from '../dev/http.mjs'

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

  let watcher
  let backend
  let devHandler
  try {
    log('[preview] seeding sandbox data…')
    backend = await spawnBackend({
      root: rootPath,
      config,
      scenario,
      dataDir,
      stderr,
    })
    devHandler = createDevHandler({
      config,
      buildFile,
      backendPort: backend.port,
    })
    log('[preview] building desktop bundle…')
    watcher = await watchPreviewBundle({
      root: rootPath,
      outfile: buildFile,
      staticMode: false,
      onRebuild: () => {
        log('[preview] rebuilt — reloading browser')
        devHandler.broadcastReload()
      },
    })
  } catch (error) {
    if (watcher) await watcher.dispose().catch(() => {})
    if (backend) await stopBackend(backend.child).catch(() => {})
    throw error
  }

  const server = createServer(devHandler.handler)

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
      devHandler.closeClients()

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

  return {
    url,
    port: actualPort,
    close,
    broadcastReload: devHandler.broadcastReload,
  }
}
