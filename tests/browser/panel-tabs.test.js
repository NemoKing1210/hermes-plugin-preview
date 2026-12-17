import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PanelTabs } from '../../src/browser/shell/panel-tabs.js'

test('PanelTabs renders an accessible tablist with active state', () => {
  const markup = renderToStaticMarkup(
    createElement(PanelTabs, {
      panel: 'controls',
      label: 'Controls tabs',
      tabs: [
        { id: 'controls', label: 'Controls' },
        { id: 'network', label: 'Network' },
      ],
      activeId: 'controls',
      onSelect: () => {},
    })
  )
  assert.match(markup, /role="tablist"/)
  assert.match(markup, /aria-label="Controls tabs"/)
  assert.match(markup, /id="pv-tab-controls-controls"/)
  assert.match(markup, /aria-selected="true"/)
  assert.match(markup, /aria-selected="false"/)
  assert.match(markup, /aria-controls="pv-tabpanel-controls-controls"/)
  assert.match(markup, /aria-controls="pv-tabpanel-controls-network"/)
  assert.match(markup, /tabindex="0"/)
  assert.match(markup, /tabindex="-1"/)
  assert.match(markup, />Network</)
})

test('PanelTabs supports optional icons and keyboard navigation source hooks', () => {
  const Icon = ({ size }) => createElement('svg', { height: size, width: size })
  const markup = renderToStaticMarkup(
    createElement(PanelTabs, {
      panel: 'sidebar',
      label: 'Sidebar tabs',
      tabs: [{ id: 'explorer', label: 'Explorer', icon: Icon }],
      activeId: 'explorer',
      onSelect: () => {},
    })
  )
  assert.match(markup, /<svg/)
  const source = readFileSync(
    new URL('../../src/browser/shell/panel-tabs.js', import.meta.url),
    'utf8'
  )
  assert.match(source, /ArrowRight/)
  assert.match(source, /ArrowLeft/)
  assert.match(source, /Home/)
  assert.match(source, /End/)
})
