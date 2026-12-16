import { spawnBackend, stopBackend } from './backend.mjs'

/**
 * Own the lifecycle of the dev backend process: startup, manual restarts (with serialization),
 * unexpected-exit detection and bounded retry backoff.
 */
export function createBackendManager({
  root,
  dataDir,
  scenario = 'demo',
  getConfig,
  stderr = process.stderr,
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

  function scheduleRestart(delay = restartDelayMs) {
    if (closing || restartTimer) return
    restartTimer = setTimeout(() => {
      restartTimer = null
      void restart('unexpected exit').catch(() => {})
    }, delay)
  }

  async function launch() {
    const started = await spawnBackend({
      root,
      config: getConfig(),
      scenario,
      dataDir,
      stderr,
    })
    if (closing) {
      await stopBackend(started.child).catch(() => {})
      return null
    }
    current = started
    attempts = 0
    const child = started.child
    child.once('exit', (code, signal) => {
      if (closing || current !== started) return
      current = null
      const reason = code !== null ? `exited with code ${code}` : `terminated by signal ${signal}`
      errorLog(`[preview] backend ${reason} unexpectedly — restarting…`)
      scheduleRestart()
    })
    return started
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
      if (previous) await stopBackend(previous.child).catch(() => {})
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
    if (previous) await stopBackend(previous.child).catch(() => {})
  }

  return {
    start,
    restart,
    close,
    port: () => (current ? current.port : null),
  }
}
