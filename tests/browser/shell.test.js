import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DEFAULT_LOCALES } from '../../src/browser/locales.js'
import { configureSdk, icons } from '../../src/browser/index.js'
import { resolveNavigationIcon } from '../../src/browser/shell/shell.js'

const shellCss = () =>
  readFileSync(new URL('../../src/browser/shell/shell.css', import.meta.url), 'utf8')
const shellJs = () =>
  readFileSync(new URL('../../src/browser/shell/shell.js', import.meta.url), 'utf8')

test('DEFAULT_LOCALES lists the fourteen supported locales', () => {
  assert.equal(DEFAULT_LOCALES.length, 14)
})

test('PreviewShell is exported by the shell module', () => {
  const shell = shellJs()
  assert.match(shell, /export function PreviewShell/)
})

test('navigation icons resolve string names against the SDK icon registry at render time', () => {
  configureSdk({ icons: { Custom: ['M0 0h24v24H0z'] } })
  try {
    assert.equal(resolveNavigationIcon('Layers3'), icons.Layers3)
    assert.equal(resolveNavigationIcon('Custom'), icons.Custom)
    assert.equal(typeof resolveNavigationIcon('Custom'), 'function')
    const component = () => null
    assert.equal(resolveNavigationIcon(component), component)
    assert.equal(resolveNavigationIcon('Missing'), null)
    assert.equal(resolveNavigationIcon(undefined), null)
  } finally {
    configureSdk()
  }
  assert.match(shellJs(), /const ItemIcon = resolveNavigationIcon\(item\.icon\)/)
})

test('viewport size presets animate width and height without lag during drag', () => {
  const css = shellCss()
  const slotRule = css.match(/\.pv-window-slot\s*\{[^}]*\}/)?.[0] || ''
  const windowRule = css.match(/\.pv-window\s*\{[^}]*\}/)?.[0] || ''

  assert.match(slotRule, /transition:[^;]*width[^;]*height/s)
  assert.match(windowRule, /transition:[^;]*width[^;]*height/s)
  assert.match(css, /\.pv-window-slot\.is-resizing[\s\S]*?transition:\s*none/)
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?transition:\s*none/)
})

test('side panels collapse and slide smoothly on desktop and mobile', () => {
  const css = shellCss()
  const shell = shellJs()
  const sidebarRule = css.match(/\.pv-sidebar\s*\{[^}]*\}/)?.[0] || ''
  const controlsRule = css.match(/\.pv-controls\s*\{[^}]*\}/)?.[0] || ''

  assert.match(sidebarRule, /transition:[^;]*width/s)
  assert.match(controlsRule, /transition:[^;]*width/s)
  assert.match(css, /\.pv-sidebar\.is-closed[\s\S]*?width:\s*0/)
  assert.match(css, /\.pv-controls\.is-closed[\s\S]*?width:\s*0/)
  assert.match(css, /translateX\(-100%\)/)
  assert.match(css, /translateX\(100%\)/)
  assert.match(css, /\.pv-drawer-backdrop\.is-open/)
  assert.match(shell, /pv-sidebar\$\{[^}]*is-closed/)
  assert.match(shell, /pv-controls\$\{[^}]*is-closed/)
  assert.match(shell, /pv-drawer-backdrop\$\{[^}]*is-open/)
})

test('panel headers share the canvas toolbar height token', () => {
  const css = shellCss()
  const panelHead = css.match(/\.pv-panel__head\s*\{[^}]*\}/)?.[0] || ''
  const canvasbar = css.match(/\.pv-canvasbar\s*\{[^}]*\}/)?.[0] || ''

  assert.match(css, /--pv-canvasbar-height:\s*43px/)
  assert.match(panelHead, /height:\s*var\(--pv-canvasbar-height\)/)
  assert.match(canvasbar, /min-height:\s*var\(--pv-canvasbar-height\)/)
})
