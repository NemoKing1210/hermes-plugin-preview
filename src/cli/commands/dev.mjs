import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { createBackendManager } from '../dev/backend-manager.mjs'
import { createStaticBackendManager } from '../dev/static-backend-manager.mjs'
import { createDevHandler } from '../dev/handler.mjs'
import { createFileWatcher } from '../dev/file-watcher.mjs'
import { listenNear, openBrowser } from '../dev/http.mjs'
import { buildPreviewBundle, watchPreviewBundle } from '../framework/bundle.mjs'
import { loadConfig, loadDataset } from '../project/config.mjs'

function backendTargets(root, config) {
  const previewDir = config.previewDir || join(root, 'preview')
  const targets = [
    { path: join(previewDir, 'config.json'), kind: 'config' },
    { path: join(previewDir, 'scenarios.json'), kind: 'scenarios' },
    { path: join(previewDir, 'backend.py'), kind: 'backend' },
    { path: join(previewDir, 'static-backend.js'), kind: 'backend' },
  ]
  const adapter = config.backend && config.backend.adapter
  if (typeof adapter === 'string' && adapter.trim()) {
    const parts = adapter.trim().split('.')
    let adapterPath = null
    if (parts.length === 2 && parts[0] === 'preview') {
      adapterPath = join(previewDir, `${parts[1]}.py`)
    } else if (parts.length > 0) {
      adapterPath = join(root, ...parts.slice(0, -1), `${parts[parts.length - 1]}.py`)
    }
    if (adapterPath && !targets.some((target) => target.path === adapterPath)) {
      targets.push({ path: adapterPath, kind: 'backend' })
    }
  }
  return targets
}

function backendKey(config) {
  return {
    apiBase: config.apiBase,
    adapter: config.backend ? config.backend.adapter : null,
    command: config.backend ? config.backend.command : null,
    runtime: config.backend ? config.backend.runtime || 'python' : 'python',
    previewDir: config.previewDir,
  }
}

export async function startDevServer({
  root,
  port = 4173,
  scenario = 'demo',
  host,
  locale,
  state,
  watch = true,
  open = false,
  verbose = false,
  stdout = process.stdout,
  stderr = process.stderr,
} = {}) {
  const rootPath = resolve(root)
  const log = (line = '') => stdout.write(`${line}\n`)
  const errorLog = (line = '') => stderr.write(`${line}\n`)
  let activeConfig = loadConfig(rootPath)
  let activeDataset = loadDataset(rootPath)
  const dataDir = join(rootPath, '.preview-data')
  const buildFile = join(activeConfig.previewDir, '.build', 'preview.js')

  let closing = false
  let backendManager
  let makeManager = null
  let bundleWatcher
  let devHandler
  let fileWatcher
  let reloadQueue = Promise.resolve()

  function startFileWatcher() {
    if (fileWatcher) fileWatcher.close()
    fileWatcher = createFileWatcher(
      backendTargets(rootPath, activeConfig),
      (kinds) => {
        void enqueueReload(() => handleFileChanges(kinds))
      },
      {
        onError: (error) => errorLog(`[preview] file watcher error: ${error.message}`),
      }
    )
  }

  function enqueueReload(task) {
    reloadQueue = reloadQueue.then(task).catch((error) => {
      errorLog(`[preview] reload failed: ${error.message}`)
    })
    return reloadQueue
  }

  async function handleFileChanges(kinds) {
    if (closing) return
    const configChanged = kinds.has('config')
    const scenariosChanged = kinds.has('scenarios')
    const backendChanged = kinds.has('backend')

    let nextConfig = activeConfig
    let nextDataset = activeDataset
    try {
      if (configChanged) {
        if (verbose) log('[preview] config.json changed')
        nextConfig = loadConfig(rootPath)
      }
      if (configChanged || scenariosChanged) {
        if (verbose && scenariosChanged) log('[preview] scenarios.json changed')
        nextDataset = loadDataset(rootPath)
      }
    } catch (error) {
      errorLog(`[preview] reload skipped: ${error.message}`)
      return
    }

    const previousConfig = activeConfig
    const backendSettingsChanged =
      JSON.stringify(backendKey(previousConfig)) !== JSON.stringify(backendKey(nextConfig))
    activeConfig = nextConfig
    activeDataset = nextDataset

    if (configChanged) {
      devHandler.setConfig(nextConfig)
      const previousTargets = JSON.stringify(backendTargets(rootPath, previousConfig))
      if (previousTargets !== JSON.stringify(backendTargets(rootPath, nextConfig))) {
        startFileWatcher()
      }
      log('[preview] config changed — reloading preview…')
    } else if (scenariosChanged) {
      log('[preview] scenarios.json changed — reloading preview…')
    }
    if (backendChanged && !configChanged && !scenariosChanged) {
      log('[preview] backend changed — restarting backend…')
    }

    let restarted = false
    if (
      backendSettingsChanged &&
      (previousConfig.backend?.runtime || 'python') !== (nextConfig.backend?.runtime || 'python')
    ) {
      await backendManager.close().catch(() => {})
      backendManager = makeManager()
      restarted = await backendManager.restart('config changed')
    } else if (backendChanged || scenariosChanged || backendSettingsChanged) {
      const reason = backendChanged
        ? 'backend changed'
        : scenariosChanged
          ? 'scenarios changed'
          : 'config changed'
      restarted = await backendManager.restart(reason)
    }

    if (configChanged || scenariosChanged) {
      try {
        await bundleWatcher.update({ config: activeConfig, dataset: activeDataset })
      } catch (error) {
        errorLog(`[preview] rebuild failed: ${error.message}`)
        return
      }
    }

    if (backendChanged && restarted && !configChanged && !scenariosChanged) {
      log('[preview] backend restarted — reloading browser')
      devHandler.broadcastReload()
    }
  }

  try {
    log('[preview] seeding sandbox data…')
    makeManager = () => {
      const settings = {
        root: rootPath,
        dataDir,
        scenario,
        getConfig: () => activeConfig,
        stderr,
        log,
        errorLog,
      }
      if (activeConfig.backend && activeConfig.backend.runtime === 'static') {
        return createStaticBackendManager({ ...settings, getDataset: () => activeDataset })
      }
      return createBackendManager(settings)
    }
    backendManager = makeManager()
    const started = await backendManager.start()
    if (verbose) log(`[preview] backend listening on port ${started.port}`)
    devHandler = createDevHandler({
      config: activeConfig,
      buildFile,
      getBackendPort: () => backendManager.port(),
      verbose,
      log,
    })
    log('[preview] building desktop bundle…')
    if (watch) {
      bundleWatcher = await watchPreviewBundle({
        root: rootPath,
        outfile: buildFile,
        staticMode: false,
        config: activeConfig,
        dataset: activeDataset,
        onRebuild: () => {
          log('[preview] rebuilt — reloading browser')
          devHandler.broadcastReload()
        },
        onError: (message) => errorLog(`[preview] bundle error: ${message}`),
      })
    } else {
      await buildPreviewBundle({ root: rootPath, outfile: buildFile, staticMode: false })
      bundleWatcher = {
        update: async () => {
          await buildPreviewBundle({ root: rootPath, outfile: buildFile, staticMode: false })
          devHandler.broadcastReload()
        },
        dispose: async () => {},
      }
    }
    startFileWatcher()
  } catch (error) {
    closing = true
    if (fileWatcher) fileWatcher.close()
    if (bundleWatcher) await bundleWatcher.dispose().catch(() => {})
    if (backendManager) await backendManager.close().catch(() => {})
    throw error
  }

  const server = createServer(devHandler.handler)

  let actualPort
  try {
    actualPort = await listenNear(server, port, host || '127.0.0.1')
  } catch (error) {
    closing = true
    if (fileWatcher) fileWatcher.close()
    await bundleWatcher.dispose().catch(() => {})
    await backendManager.close().catch(() => {})
    throw error
  }

  const query = new URLSearchParams()
  if (locale) query.set('locale', locale)
  if (state) query.set('state', state)
  const queryText = query.toString()
  const displayHost = !host || host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host
  const url = `http://${displayHost}:${actualPort}${queryText ? `?${queryText}` : ''}`
  log('')
  log(`  ${activeConfig.title} preview: ${url}`)
  log(`  Sandbox data: ${dataDir}`)
  const scenarioIds = Object.keys(activeDataset.scenarios || {})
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
      closing = true
      if (fileWatcher) {
        fileWatcher.close()
        fileWatcher = null
      }
      await reloadQueue.catch(() => {})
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

      await bundleWatcher.dispose().catch(() => {})
      await backendManager.close().catch(() => {})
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
