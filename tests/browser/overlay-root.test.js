import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveOverlayRoot } from '../../src/browser/sdk/overlay-root.js'

test('resolveOverlayRoot prefers the marked plugin content container', () => {
  const body = { tag: 'body' }
  const content = { tag: 'content' }
  const win = { tag: 'window' }
  const doc = {
    body,
    querySelector(selector) {
      if (selector === '[data-hermes-preview-content]') return content
      if (selector === '.pv-window') return win
      return null
    },
  }
  assert.equal(resolveOverlayRoot(doc), content)
  const noMark = {
    body,
    querySelector(selector) {
      return selector === '.pv-window' ? win : null
    },
  }
  assert.equal(resolveOverlayRoot(noMark), win)
  const plain = { body, querySelector: () => null }
  assert.equal(resolveOverlayRoot(plain), body)
  assert.equal(resolveOverlayRoot(null), null)
})

test('dialog portals use the overlay root and shell marks plugin content', () => {
  const overlays = readFileSync(
    new URL('../../src/browser/sdk/overlays.js', import.meta.url),
    'utf8'
  )
  assert.match(overlays, /resolveOverlayRoot\(\)/)
  const dialogSection = overlays.slice(
    overlays.indexOf('export function DialogContent'),
    overlays.indexOf('// -- dropdown menu')
  )
  assert.match(dialogSection, /createPortal\([\s\S]*resolveOverlayRoot\(\)/)
  assert.match(dialogSection, /resolveOverlayRoot\(\) \|\| document\.body/)
  const shell = readFileSync(new URL('../../src/browser/shell/shell.js', import.meta.url), 'utf8')
  assert.match(shell, /data-hermes-preview-content/)
})
