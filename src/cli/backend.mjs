import { spawn } from 'node:child_process'
import { basename, delimiter, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PYTHON_SRC = resolve(fileURLToPath(new URL('../python', import.meta.url)))
const START_TIMEOUT_MS = 15000

function pythonExecutable() {
  return process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
}

function needsNodeEvalSeparator(file, commandArgs) {
  if (!/^node(?:\.exe)?$/i.test(basename(file))) return false
  if (commandArgs.includes('--')) return false
  return commandArgs.some(
    (arg) =>
      arg === '-e' ||
      arg === '--eval' ||
      arg.startsWith('--eval=') ||
      arg === '-p' ||
      arg === '--print'
  )
}

function resolveCommand({ root, config, scenario, dataDir }) {
  const backend = config.backend || {}
  if (Array.isArray(backend.command) && backend.command.length > 0) {
    const file = backend.command[0]
    const commandArgs = backend.command.slice(1)
    const separator = needsNodeEvalSeparator(file, commandArgs) ? ['--'] : []
    return {
      file,
      args: [
        ...commandArgs,
        ...separator,
        '--data-dir',
        dataDir,
        '--port',
        '0',
        '--scenario',
        scenario,
        '--prefix',
        config.apiBase,
      ],
    }
  }

  return {
    file: pythonExecutable(),
    args: [
      '-m',
      'hermes_preview',
      '--plugin-root',
      root,
      '--preview-dir',
      config.previewDir,
      '--adapter',
      backend.adapter || 'preview.backend',
      '--data-dir',
      dataDir,
      '--port',
      '0',
      '--scenario',
      scenario,
      '--prefix',
      config.apiBase,
    ],
  }
}

function backendEnv() {
  const env = { ...process.env }
  const existing = env.PYTHONPATH
  env.PYTHONPATH = existing ? `${PYTHON_SRC}${delimiter}${existing}` : PYTHON_SRC
  return env
}

export async function spawnBackend({
  root,
  config,
  scenario = 'demo',
  dataDir = join(resolve(root), '.preview-data'),
  stderr = process.stderr,
  timeoutMs = START_TIMEOUT_MS,
} = {}) {
  const resolvedRoot = resolve(root)
  const resolvedDataDir = resolve(resolvedRoot, dataDir)
  const { file, args } = resolveCommand({
    root: resolvedRoot,
    config,
    scenario,
    dataDir: resolvedDataDir,
  })

  return await new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(file, args, {
      cwd: resolvedRoot,
      env: backendEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })

    let settled = false
    let stdoutBuffer = ''
    let stderrBuffer = ''
    let stderrPending = ''

    const timer = setTimeout(() => {
      if (settled) return
      const detail = stderrBuffer.trim()
      const error = new Error(
        `Preview backend did not start within ${timeoutMs}ms${detail ? `: ${detail}` : ''}`
      )
      settleError(error)
    }, timeoutMs)

    function forwardStderr(chunk) {
      stderrPending += chunk
      const lines = stderrPending.split(/\r?\n/)
      stderrPending = lines.pop() ?? ''
      for (const line of lines) {
        try {
          stderr.write(`[api] ${line}\n`)
        } catch {
          // forwarding is best-effort
        }
      }
    }

    function flushStderr() {
      if (!stderrPending) return
      const line = stderrPending
      stderrPending = ''
      try {
        stderr.write(`[api] ${line}\n`)
      } catch {
        // forwarding is best-effort
      }
    }

    function settleError(error) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        child.kill()
      } catch {
        // already gone
      }
      rejectPromise(error)
    }

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      if (settled) return
      stdoutBuffer += chunk
      const match = /^PORT (\d+)\s*$/m.exec(stdoutBuffer)
      if (!match) return
      settled = true
      clearTimeout(timer)
      resolvePromise({ child, port: Number(match[1]) })
    })

    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      if (!settled) stderrBuffer += chunk
      forwardStderr(chunk)
    })

    child.on('error', (error) => {
      if (settled) return
      const detail = stderrBuffer.trim()
      const wrapped = new Error(
        `Preview backend failed to start: ${error.message}${detail ? `: ${detail}` : ''}`
      )
      wrapped.cause = error
      settleError(wrapped)
    })

    child.on('exit', (code, signal) => {
      flushStderr()
      if (settled) return
      const detail = stderrBuffer.trim()
      const reason = code !== null ? `exited with code ${code}` : `terminated by signal ${signal}`
      settleError(
        new Error(`Preview backend ${reason} before reporting a port${detail ? `: ${detail}` : ''}`)
      )
    })
  })
}

export function stopBackend(child) {
  if (!child) return Promise.resolve()
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve()

  return new Promise((resolvePromise) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolvePromise()
    }
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL')
      } catch {
        // already gone
      }
      finish()
    }, 5000)
    if (typeof timer.unref === 'function') timer.unref()

    child.once('exit', finish)
    child.once('error', finish)
    try {
      child.kill()
    } catch {
      finish()
    }
  })
}
