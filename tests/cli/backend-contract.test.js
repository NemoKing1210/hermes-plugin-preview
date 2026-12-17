import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig, loadDataset } from '../../src/cli/project/config.mjs'
import { spawnBackend, stopBackend } from '../../src/cli/dev/backend.mjs'
import { startStaticBackendServer } from '../../src/cli/dev/static-backend-server.mjs'

const FIXTURE = fileURLToPath(new URL('../fixtures/contract-plugin', import.meta.url))
const silent = { write() {} }

function makeClient(baseUrl) {
  return async (method, path, body) => {
    const headers = {}
    let payload
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: payload })
    const text = await response.text()
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = text
    }
    return { status: response.status, body: parsed }
  }
}

test('Python and static backends return the same contract responses', async () => {
  const dataset = loadDataset(FIXTURE)
  const config = loadConfig(FIXTURE)
  const pyData = mkdtempSync(join(tmpdir(), 'hermes-contract-py-'))
  const jsData = mkdtempSync(join(tmpdir(), 'hermes-contract-js-'))
  const backend = await spawnBackend({
    root: FIXTURE,
    config,
    dataDir: pyData,
    scenario: 'demo',
    stderr: silent,
  })
  const staticServer = await startStaticBackendServer({
    root: FIXTURE,
    config,
    dataset,
    dataDir: jsData,
    scenario: 'demo',
  })
  const prefix = config.apiBase
  const py = makeClient(`http://127.0.0.1:${backend.port}`)
  const js = makeClient(staticServer.url)
  try {
    const sequence = [
      ['GET', '/health'],
      ['GET', '/items'],
      ['POST', '/items', { name: 'Beta' }],
      ['GET', '/items'],
      ['DELETE', '/items/missing'],
      ['DELETE', '/items/item-2'],
      ['GET', '/echo?q=1'],
    ]
    for (const [method, path, body] of sequence) {
      const left = await py(method, `${prefix}${path}`, body)
      const right = await js(method, `${prefix}${path}`, body)
      assert.deepEqual(right, left, `${method} ${path} differed`)
    }
    const pyBefore = (await py('GET', `${prefix}/now`)).body.now
    const jsBefore = (await js('GET', `${prefix}/now`)).body.now
    await py('POST', '/__preview/clock', { offsetMs: 60000 })
    await js('POST', '/__preview/clock', { offsetMs: 60000 })
    const pyAfter = (await py('GET', `${prefix}/now`)).body.now
    const jsAfter = (await js('GET', `${prefix}/now`)).body.now
    assert.ok(Date.parse(pyAfter) - Date.parse(pyBefore) >= 55000)
    assert.ok(Date.parse(jsAfter) - Date.parse(jsBefore) >= 55000)

    const pyReset = await py('POST', '/__preview/reset?scenario=empty')
    const jsReset = await js('POST', '/__preview/reset?scenario=empty')
    assert.deepEqual(jsReset, pyReset)
    assert.deepEqual(
      (await py('GET', `${prefix}/items`)).body,
      (await js('GET', `${prefix}/items`)).body
    )
  } finally {
    await staticServer.close()
    await stopBackend(backend.child).catch(() => {})
    rmSync(pyData, { recursive: true, force: true })
    rmSync(jsData, { recursive: true, force: true })
  }
})
