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
  assert.match(light, /--radius-scalar:\s*0\.6/)
  assert.match(light, /--ui-bg-elevated/)

  assert.match(light, /--theme-foreground:\s*#1f2328/)
  assert.match(light, /--theme-primary:\s*#0053fd/)
  assert.match(light, /--theme-background-seed:\s*#ffffff/)
  assert.match(light, /--theme-mix-chrome:\s*92%/)
  assert.match(light, /--ui-green:\s*#1f8a65/)
  assert.match(light, /--ui-red:\s*#cf2d56/)
  assert.match(light, /--dt-primary-foreground:\s*#ffffff/)
  assert.match(light, /--dt-destructive:\s*#cf222e/)
  assert.match(light, /--dt-border:\s*#d0d7de/)
  assert.match(light, /--dt-input:\s*#ffffff/)
  assert.match(light, /--dt-muted:\s*#f6f6f6/)
  assert.match(light, /--dt-muted-foreground:\s*#656d76/)
  assert.match(light, /--dt-primary-solid:\s*#0053fd/)
  assert.match(light, /--dt-primary-solid-foreground:\s*#fcfcfc/)
  assert.match(light, /--dt-midground-foreground:\s*#ffffff/)
  assert.match(light, /--dt-secondary-foreground:\s*var\(--theme-foreground\)/)
  assert.match(light, /--dt-accent-foreground:\s*var\(--theme-foreground\)/)
  assert.match(light, /--ui-success:\s*#00b5aa/)
  assert.match(light, /--ui-selection-background:\s*#ffd24a8c/)
  assert.match(light, /'SF Pro Display'/)
  assert.match(light, /'Noto Sans Thai'/)

  assert.match(dark, /--theme-foreground:\s*#e6edf3/)
  assert.match(dark, /--theme-primary:\s*#4a84fe/)
  assert.match(dark, /--theme-background-seed:\s*#0d1117/)
  assert.match(dark, /--theme-mix-chrome:\s*74%/)
  assert.match(dark, /--theme-mix-card:\s*38%/)
  assert.match(dark, /--ui-green:\s*#55a583/)
  assert.match(dark, /--ui-red:\s*#e75e78/)
  assert.match(dark, /--dt-primary-foreground:\s*#161616/)
  assert.match(dark, /--dt-destructive:\s*#f85149/)
  assert.match(dark, /--dt-border:\s*#30363d/)
  assert.match(dark, /--dt-input:\s*#0d1117/)
  assert.match(dark, /--dt-muted:\s*#1a1e24/)
  assert.match(dark, /--dt-muted-foreground:\s*#7d8590/)
  assert.match(dark, /--dt-primary-solid:\s*#3b6acb/)
  assert.match(dark, /--dt-midground-foreground:\s*#161616/)
  assert.match(dark, /--dt-sidebar-border:\s*#30363d/)
  assert.match(dark, /--ui-success:\s*#00b5ab/)
  assert.match(dark, /--ui-selection-background:\s*#ffd24a61/)
})

test('shell controls use the elevated surface token rather than --ui-bg-input', () => {
  const shell = readFileSync(new URL('../../src/browser/shell/shell.css', import.meta.url), 'utf8')

  assert.match(shell, /background:\s*var\(--ui-bg-elevated\)/)
  assert.doesNotMatch(shell, /background:\s*var\(--ui-bg-input\)/)
})

test('previewed plugin UI receives the Hermes Tailwind preflight reset', () => {
  const css = readFileSync(new URL('../../src/browser/styles/preview.css', import.meta.url), 'utf8')
  const layerStart = css.indexOf('@layer base')
  assert.ok(layerStart >= 0, 'preflight must live in the base layer')
  const base = css.slice(layerStart)
  const scope = ':is(.pv-window, .pv-dialog-backdrop, .pv-tooltip)'

  assert.match(
    css,
    /@layer base\s*\{[\s\S]*?box-sizing:\s*border-box;[\s\S]*?border:\s*0 solid;[\s\S]*?margin:\s*0;[\s\S]*?padding:\s*0;/
  )
  assert.match(
    base,
    /:is\(h1, h2, h3, h4, h5, h6\)\s*\{[^}]*font-size:\s*inherit;[^}]*font-weight:\s*inherit;/
  )
  assert.match(base, /:is\(ol, ul, menu\)\s*\{[^}]*list-style:\s*none;/)
  assert.match(base, /\)\s+a\s*\{[^}]*color:\s*inherit;[^}]*text-decoration:\s*inherit;/)
  assert.match(
    base,
    /:is\(img, svg, video, canvas, audio, iframe, embed, object\)\s*\{[^}]*display:\s*block;[^}]*vertical-align:\s*middle;/
  )
  assert.match(base, /:is\(button, input, select, optgroup, textarea\)\s*\{[^}]*font:\s*inherit;/)
  assert.match(
    base,
    /\[hidden\]:where\(:not\(\[hidden='until-found'\]\)\)\s*\{[^}]*display:\s*none !important;/
  )
  assert.ok(base.includes(scope), 'reset must cover preview window and SDK portals')
  assert.match(base, /\) \* \{\s*box-sizing:\s*border-box;\s*border-color:\s*var\(--dt-border\);/)
  assert.match(
    base,
    /::selection\s*\{[^}]*background:\s*var\(--ui-selection-background\);[^}]*color:\s*inherit;/
  )
  assert.match(
    base,
    /button:not\(:disabled\):not\(\[aria-disabled='true'\]\)[\s\S]*?cursor:\s*pointer;/
  )
  assert.match(base, /text-underline-offset:\s*0\.25rem;/)

  const components = css.slice(css.indexOf('@layer components'))
  assert.ok(components.length > 0, 'Hermes scrollbar styles must live in the components layer')
  assert.match(components, /::-webkit-scrollbar\s*\{[^}]*width:\s*0\.5rem;[^}]*height:\s*0\.5rem;/)
  assert.match(components, /::-webkit-scrollbar-thumb\s*\{[^}]*border-radius:\s*9999rem;/)
  assert.match(components, /::-webkit-scrollbar-button\s*\{[^}]*display:\s*none;/)

  assert.match(css, /--dt-border:\s*#d0d7de;/)
  assert.match(css, /--dt-line-height:\s*1\.5;/)
  assert.match(css, /--dt-font-sans:\s*var\(--font-sans\);/)
  assert.match(css, /--ui-row-open-background:/)
  assert.match(css, /--ui-selection-background:\s*#ffd24a8c;/)
  assert.match(css, /--ui-selection-background:\s*#ffd24a61;/)

  const baseTypography = css.match(
    /\.pv-window,\s*\.pv-dialog-backdrop,\s*\.pv-tooltip\s*\{[^}]*\}/
  )?.[0]
  assert.match(baseTypography || '', /font-size:\s*0\.8125rem;/)
  assert.match(baseTypography || '', /line-height:\s*1\.5;/)
  assert.match(baseTypography || '', /-webkit-font-smoothing:\s*antialiased;/)
  assert.match(baseTypography || '', /user-select:\s*none;/)
})

test('codiconDir points at installed font assets', () => {
  const dir = codiconDir()
  assert.ok(existsSync(join(dir, 'codicon.css')), 'codicon.css must exist')
  assert.ok(existsSync(join(dir, 'codicon.ttf')), 'codicon.ttf must exist')
})
