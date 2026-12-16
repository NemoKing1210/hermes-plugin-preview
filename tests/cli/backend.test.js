import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../../src/cli/project/config.mjs'
import { spawnBackend, stopBackend } from '../../src/cli/dev/backend.mjs'
import { createBackendManager } from '../../src/cli/dev/backend-manager.mjs'

const SAMPLE_PLUGIN = fileURLToPath(new URL('../../examples/sample-plugin', import.meta.url))
const silent = { write() {} }

function tempDataDir() {
  return mkdtempSync(join(tmpdir(), 'hermes-preview-api-'))
}

function customConfig(command) {
  const base = loadConfig(SAMPLE_PLUGIN)
  return { ...base, backend: { ...base.backend, command } }
}

test('spawnBackend starts the fixture Python backend and stops cleanly', async () => {
  const dataDir = tempDataDir()
  let child
  try {
    const backend = await spawnBackend({
      root: SAMPLE_PLUGIN,
      config: loadConfig(SAMPLE_PLUGIN),
      dataDir,
      stderr: silent,
    })
    child = backend.child
    assert.ok(Number.isInteger(backend.port) && backend.port > 0)

    const response = await fetch(`http://127.0.0.1:${backend.port}/__preview/ping`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })

    await stopBackend(child)
    assert.ok(
      child.exitCode !== null || child.signalCode !== null,
      'expected backend child to exit after stopBackend'
    )
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      await stopBackend(child).catch(() => {})
    }
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('spawnBackend resolves a custom backend command from its PORT line', async () => {
  const dataDir = tempDataDir()
  let child
  try {
    const config = customConfig([
      process.execPath,
      '-e',
      "console.log('PORT 4567'); setInterval(() => {}, 1000)",
    ])
    const backend = await spawnBackend({
      root: SAMPLE_PLUGIN,
      config,
      dataDir,
      stderr: silent,
    })
    child = backend.child
    assert.equal(backend.port, 4567)
    await stopBackend(child)
    assert.ok(
      child.exitCode !== null || child.signalCode !== null,
      'expected custom backend child to exit after stopBackend'
    )
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      await stopBackend(child).catch(() => {})
    }
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test('spawnBackend rejects and kills a command that exits before reporting a port', async () => {
  const dataDir = tempDataDir()
  try {
    const config = customConfig([
      process.execPath,
      '-e',
      "console.error('bad start'); process.exit(3)",
    ])
    await assert.rejects(
      () =>
        spawnBackend({
          root: SAMPLE_PLUGIN,
          config,
          dataDir,
          stderr: silent,
        }),
      /exited|code 3|bad start/
    )
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})

async function waitFor(check, message, timeoutMs = 5000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const value = await check()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error(message)
}

test('createBackendManager restarts a backend that exits unexpectedly', async () => {
  const dataDir = tempDataDir()
  const config = customConfig([
    process.execPath,
    '-e',
    "console.log('PORT 4567'); setTimeout(() => process.exit(1), 400)",
  ])
  const logs = []
  const errors = []
  const manager = createBackendManager({
    root: SAMPLE_PLUGIN,
    dataDir,
    scenario: 'demo',
    getConfig: () => config,
    stderr: silent,
    log: (line) => logs.push(line),
    errorLog: (line) => errors.push(line),
    restartDelayMs: 50,
    maxRestartDelayMs: 100,
  })
  try {
    const started = await manager.start()
    assert.equal(started.port, 4567)
    assert.equal(manager.port(), 4567)
    await waitFor(
      () => logs.some((line) => line.includes('[preview] backend restarted')),
      'timed out waiting for backend auto-restart'
    )
    assert.ok(errors.some((line) => line.includes('exited with code 1')))
    assert.equal(manager.port(), 4567)
  } finally {
    await manager.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})
