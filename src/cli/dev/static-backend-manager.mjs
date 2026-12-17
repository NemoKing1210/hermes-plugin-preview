import { startStaticBackendServer } from './static-backend-server.mjs'

export function createStaticBackendManager({
  root,
  dataDir,
  scenario = 'demo',
  getConfig,
  getDataset,
  log = () => {},
  errorLog = () => {},
  restartDelayMs = 300,
  maxRestartDelayMs = 5000,
} = {}) {
  let current = null
  let closing = false
  let restartTimer = null
  let attempts = 0
  let queue = Promise.resolve()

  async function launch() {
    const config = getConfig()
    const dataset = typeof getDataset === 'function' ? getDataset() : { scenarios: {} }
    const started = await startStaticBackendServer({
      root,
      config,
      dataset,
      dataDir,
      scenario,
    })
    if (closing) {
      await started.close().catch(() => {})
      return null
    }
    current = started
    attempts = 0
    return { port: started.port }
  }

  function scheduleRestart(delay = restartDelayMs) {
    if (closing || restartTimer) return
    restartTimer = setTimeout(() => {
      restartTimer = null
      void restart('unexpected failure').catch(() => {})
    }, delay)
  }

  async function restart(reason = '') {
    if (closing) return false
    if (restartTimer) {
      clearTimeout(restartTimer)
      restartTimer = null
    }
    const run = async () => {
      if (closing) return false
      const previous = current
      current = null
      if (previous) await previous.close().catch(() => {})
      try {
        const started = await launch()
        if (!started) return false
        log(`[preview] backend restarted on port ${started.port}${reason ? ` (${reason})` : ''}`)
        return true
      } catch (error) {
        attempts += 1
        const delay = Math.min(maxRestartDelayMs, restartDelayMs * 2 ** Math.min(attempts - 1, 4))
        errorLog(`[preview] backend restart failed: ${error.message}`)
        scheduleRestart(delay)
        return false
      }
    }
    queue = queue.then(run, run)
    return queue
  }

  async function start() {
    const started = await launch()
    if (!started) throw new Error('Preview backend was stopped during startup')
    return started
  }

  async function close() {
    closing = true
    if (restartTimer) {
      clearTimeout(restartTimer)
      restartTimer = null
    }
    await queue.catch(() => {})
    const previous = current
    current = null
    if (previous) await previous.close().catch(() => {})
  }

  return {
    start,
    restart,
    close,
    port: () => (current ? current.port : null),
  }
}
