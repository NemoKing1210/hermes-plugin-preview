import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { codiconDir } from '../../src/cli/framework/assets.mjs'

test('theme tokens replicate Hermes nous light and dark tokens', () => {
  const css = readFileSync(new URL('../../src/browser/styles/preview.css', import.meta.url), 'utf8')
  const darkStart = css.indexOf("[data-theme='dark']")
  const light = css.slice(0, darkStart)
  const dark = css.slice(darkStart)

  assert.doesNotMatch(css, /#6f55f2|#8b75ff/, 'the old placeholder accents must be gone')
  assert.match(light, /--ui-accent:\s*var\(--theme-midground\)/)
  assert.match(
    light,
    /--ui-text-primary:\s*color-mix\(in srgb, var\(--ui-base\) 94%, transparent\)/
  )
  assert.match(light, /--ui-stroke-secondary:\s*color-mix\(/)
  assert.match(light, /--ui-surface-background:\s*var\(--ui-bg-editor\)/)
  assert.match(light, /--ui-sidebar-surface-background:\s*var\(--ui-bg-sidebar\)/)
  assert.match(light, /--radius-scalar:\s*0\.2/)
  assert.match(light, /--ui-bg-elevated/)

  assert.match(light, /--theme-foreground:\s*#1f2328/)
  assert.match(light, /--theme-primary:\s*#0053fd/)
  assert.match(light, /--theme-background-seed:\s*#ffffff/)
  assert.match(light, /--theme-mix-chrome:\s*92%/)
  assert.match(light, /--ui-green:\s*#1f8a65/)
  assert.match(light, /--ui-red:\s*#cf2d56/)
  assert.match(light, /--dt-primary-foreground:\s*#ffffff/)
  assert.match(light, /--dt-destructive:\s*#cf222e/)

  assert.match(dark, /--theme-foreground:\s*#e6edf3/)
  assert.match(dark, /--theme-primary:\s*#4a84fe/)
  assert.match(dark, /--theme-background-seed:\s*#0d1117/)
  assert.match(dark, /--theme-mix-chrome:\s*74%/)
  assert.match(dark, /--theme-mix-card:\s*38%/)
  assert.match(dark, /--ui-green:\s*#55a583/)
  assert.match(dark, /--ui-red:\s*#e75e78/)
  assert.match(dark, /--dt-primary-foreground:\s*#161616/)
  assert.match(dark, /--dt-destructive:\s*#f85149/)
})

test('shell controls use the elevated surface token rather than --ui-bg-input', () => {
  const shell = readFileSync(new URL('../../src/browser/shell/shell.css', import.meta.url), 'utf8')

  assert.match(shell, /background:\s*var\(--ui-bg-elevated\)/)
  assert.doesNotMatch(shell, /background:\s*var\(--ui-bg-input\)/)
})

test('codiconDir points at installed font assets', () => {
  const dir = codiconDir()
  assert.ok(existsSync(join(dir, 'codicon.css')), 'codicon.css must exist')
  assert.ok(existsSync(join(dir, 'codicon.ttf')), 'codicon.ttf must exist')
})
