import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createNetworkLog } from '../../src/browser/runtime/network.js'
import { NetworkPanel, formatRequestEntry } from '../../src/browser/shell/network-panel.js'

test('formatRequestEntry summarizes status, body and error', () => {
  assert.deepEqual(
    formatRequestEntry({ id: '1', method: 'GET', path: '/a', status: 'pending', durationMs: 0 }),
    {
      method: 'GET',
      path: '/a',
      statusLabel: 'pending',
      statusClass: 'is-pending',
      bodyLabel: '',
      errorLabel: '',
    }
  )
  const ok = formatRequestEntry({
    id: '2',
    method: 'POST',
    path: '/b',
    status: 'ok',
    durationMs: 12,
    body: { name: 'x'.repeat(100) },
    result: { ok: true },
  })
  assert.equal(ok.statusLabel, 'ok 12ms')
  assert.equal(ok.statusClass, 'is-ok')
  assert.ok(ok.bodyLabel.length <= 80)
  const failed = formatRequestEntry({
    id: '3',
    method: 'GET',
    path: '/c',
    status: 'error',
    durationMs: 5,
    error: { message: 'boom' },
  })
  assert.equal(failed.statusLabel, 'error')
  assert.equal(failed.statusClass, 'is-error')
  assert.equal(failed.errorLabel, 'boom')
})

test('NetworkPanel renders empty state and request rows', () => {
  const log = createNetworkLog()
  assert.match(
    renderToStaticMarkup(createElement(NetworkPanel, { network: log })),
    /No requests yet/
  )

  let now = 10
  const timed = createNetworkLog({ now: () => now })
  const pending = timed.start({ path: '/overview', method: 'GET', body: { a: 1 } })
  const okId = timed.start({ path: '/settings', method: 'GET' })
  now = 22
  timed.finish(okId, { result: { ok: true } })
  const errorId = timed.start({ path: '/boom', method: 'POST', body: { x: 1 } })
  now = 30
  timed.finish(errorId, { error: new Error('bad thing') })
  const markup = renderToStaticMarkup(createElement(NetworkPanel, { network: timed }))
  assert.match(markup, />Network</)
  assert.match(markup, /GET/)
  assert.match(markup, /\/overview/)
  assert.match(markup, /is-pending/)
  assert.match(markup, /ok 12ms/)
  assert.match(markup, /is-ok/)
  assert.match(markup, /is-error/)
  assert.match(markup, /bad thing/)
  assert.match(markup, />Clear</)
  assert.match(markup, />Replay</)
  assert.match(markup, /aria-label="Clear network log"/)
  assert.match(markup, /aria-label="Replay request"/)
  assert.equal(timed.get(pending).status, 'pending')
})

test('PreviewShell accepts network prop and renders NetworkPanel', async () => {
  const { readFileSync } = await import('node:fs')
  const shell = readFileSync(new URL('../../src/browser/shell/shell.js', import.meta.url), 'utf8')
  assert.match(shell, /network = null/)
  assert.match(shell, /jsx\(NetworkPanel, \{ network \}\)/)
})
