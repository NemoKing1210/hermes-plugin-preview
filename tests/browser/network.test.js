import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createNetworkLog } from '../../src/browser/runtime/network.js'

test('network log records pending, ok and error entries', () => {
  let now = 100
  const log = createNetworkLog({ now: () => now })
  const first = log.start({ path: '/items', method: 'GET', body: undefined })
  assert.equal(typeof first, 'string')
  assert.equal(log.list().length, 1)
  let entry = log.list()[0]
  assert.equal(entry.path, '/items')
  assert.equal(entry.method, 'GET')
  assert.equal(entry.status, 'pending')
  assert.equal(entry.durationMs, 0)
  assert.equal(entry.startedAt, 100)

  now = 125
  log.finish(first, { result: { ok: true } })
  entry = log.list()[0]
  assert.equal(entry.status, 'ok')
  assert.equal(entry.durationMs, 25)
  assert.deepEqual(entry.result, { ok: true })

  const second = log.start({ path: '/boom', method: 'POST', body: { a: 1 } })
  const error = new Error('boom')
  log.finish(second, { error })
  entry = log.get(second)
  assert.equal(entry.status, 'error')
  assert.equal(entry.error, error)
  assert.equal(entry.method, 'POST')
})

test('network log enforces limit, clears and replays', async () => {
  const log = createNetworkLog({ limit: 2 })
  const a = log.start({ path: '/a', method: 'GET' })
  log.start({ path: '/b', method: 'GET' })
  log.start({ path: '/c', method: 'GET' })
  assert.deepEqual(
    log.list().map((entry) => entry.path),
    ['/b', '/c']
  )
  assert.equal(log.get(a), undefined)

  const replayed = []
  log.setReplay(async (request) => {
    replayed.push(request)
    return 'ok'
  })
  const b = log.list()[0].id
  await log.replay(b)
  assert.deepEqual(replayed, [{ path: '/b', method: 'GET', body: undefined }])
  assert.equal(log.replay('missing'), undefined)
  log.clear()
  assert.deepEqual(log.list(), [])

  let notified = 0
  const off = log.atom.subscribe(() => {
    notified += 1
  })
  log.start({ path: '/d', method: 'GET' })
  assert.ok(notified >= 1)
  off()
})
