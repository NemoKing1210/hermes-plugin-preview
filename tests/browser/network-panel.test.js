import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { createNetworkLog } from '../../src/browser/runtime/network.js'
import { NetworkPanel, formatRequestEntry } from '../../src/browser/shell/network-panel.js'

test('formatRequestEntry summarizes status, timing, sizes, previews and details', () => {
  assert.deepEqual(
    formatRequestEntry({ id: '1', method: 'GET', path: '/a', status: 'pending', durationMs: 0 }),
    {
      method: 'GET',
      path: '/a',
      statusLabel: 'pending',
      statusClass: 'is-pending',
      timeLabel: '',
      bodyLabel: '',
      responseLabel: '',
      errorLabel: '',
      requestSizeLabel: '',
      responseSizeLabel: '',
      requestDetails: '{\n  "method": "GET",\n  "path": "/a"\n}',
      responseDetails: '',
      errorDetails: '',
    }
  )
  const startedAt = Date.UTC(2026, 0, 1, 12, 34, 56, 789)
  const ok = formatRequestEntry({
    id: '2',
    method: 'POST',
    path: '/b?x=1',
    status: 'ok',
    durationMs: 12,
    startedAt,
    body: { name: 'x'.repeat(100) },
    result: { ok: true },
  })
  assert.equal(ok.statusLabel, 'ok 12ms')
  assert.equal(ok.statusClass, 'is-ok')
  assert.equal(ok.timeLabel, '12:34:56.789')
  assert.ok(ok.bodyLabel.length <= 80)
  assert.equal(ok.responseLabel, '{"ok":true}')
  assert.match(ok.requestSizeLabel, /B$/)
  assert.match(ok.responseSizeLabel, /B$/)
  assert.match(ok.requestDetails, /"method": "POST"/)
  assert.match(ok.requestDetails, /"path": "\/b\?x=1"/)
  assert.equal(ok.responseDetails, '{\n  "ok": true\n}')
  assert.equal(ok.errorDetails, '')
  const failed = formatRequestEntry({
    id: '3',
    method: 'GET',
    path: '/c',
    status: 'error',
    durationMs: 5,
    error: {
      message: 'boom',
      code: 'bad_request',
      status: 400,
      params: { field: 'x' },
      detail: 'bad',
    },
  })
  assert.equal(failed.statusClass, 'is-error')
  assert.match(failed.errorLabel, /boom/)
  assert.match(failed.errorLabel, /400/)
  assert.match(failed.errorLabel, /bad_request/)
  assert.match(failed.errorDetails, /"code": "bad_request"/)
  assert.match(failed.errorDetails, /"field": "x"/)
  assert.equal(
    formatRequestEntry({ error: { message: 'boom' }, status: 'error' }).errorLabel,
    'boom'
  )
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
  assert.match(markup, />Details</)
  assert.match(markup, />Request</)
  assert.match(markup, />Response</)
  assert.match(markup, /req \d+ B/)
  assert.match(markup, /res \d+ B/)
  assert.match(markup, /ok&quot;: true/)
  assert.match(markup, /pv-netrow__meta/)
  assert.match(markup, /pv-netrow__foot/)
  assert.equal(timed.get(pending).status, 'pending')
  const css = readFileSync(new URL('../../src/browser/shell/shell.css', import.meta.url), 'utf8')
  assert.match(css, /--pv-muted:\s*var\(--ui-text-tertiary\)/)
  assert.match(css, /--pv-border:\s*var\(--ui-stroke-secondary\)/)
  assert.match(css, /\.pv-netrow__replay[\s\S]*?width:\s*auto/s)
  assert.match(css, /\.pv-network\s*\{[^}]*display:\s*flex[^}]*gap:/s)
  assert.match(css, /\.pv-netrow__detail pre[\s\S]*?background:\s*var\(--pv-surface-2\)/s)
})

test('PreviewShell accepts network prop and renders NetworkPanel', async () => {
  const { readFileSync } = await import('node:fs')
  const shell = readFileSync(new URL('../../src/browser/shell/shell.js', import.meta.url), 'utf8')
  assert.match(shell, /network = null/)
  assert.match(shell, /jsx\(NetworkPanel, \{ network/)
})
