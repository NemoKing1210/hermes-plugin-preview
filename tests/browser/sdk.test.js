import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as sdk from '../../src/browser/sdk/index.js'
import { computeTooltipPosition } from '../../src/browser/sdk/tooltip-position.js'
import { Codicon, configureSdk, icons, translate } from '../../src/browser/index.js'

const { host } = sdk

const COMPONENTS = [
  'Button',
  'Badge',
  'Tip',
  'Input',
  'Textarea',
  'Switch',
  'SearchField',
  'SegmentedControl',
  'Select',
  'SelectTrigger',
  'SelectValue',
  'SelectContent',
  'SelectItem',
  'Tabs',
  'TabsList',
  'TabsTrigger',
  'Dialog',
  'DialogContent',
  'DialogHeader',
  'DialogTitle',
  'DialogDescription',
  'DialogFooter',
  'ConfirmDialog',
  'DropdownMenu',
  'DropdownMenuTrigger',
  'DropdownMenuContent',
  'DropdownMenuItem',
  'DropdownMenuSeparator',
  'EmptyState',
  'ErrorState',
  'Skeleton',
  'Separator',
  'Loader',
  'Popover',
  'PopoverTrigger',
  'PopoverContent',
  'ScrollArea',
  'RowButton',
  'ListRow',
  'ToggleRow',
  'WorkspacePageHeaderControl',
  'useQuery',
  'useValue',
  'usePluginI18n',
  'useI18n',
]

const VALUES = [
  'COMPOSER_AREAS',
  'PALETTE_AREA',
  'ROUTES_AREA',
  'SIDEBAR_NAV_AREA',
  'TRANSCRIPT_DIRECTIVE_AREA',
  'queryClient',
  'host',
  'icons',
]

const ICON_NAMES = [
  'AlertTriangle',
  'Archive',
  'BarChart3',
  'Check',
  'CheckCircle2',
  'CircleIcon',
  'Clock',
  'Cloud',
  'Copy',
  'CreditCard',
  'Layers3',
  'MoreHorizontal',
  'Pause',
  'Pencil',
  'Play',
  'Plus',
  'RefreshCw',
  'Send',
  'Settings',
  'Trash2',
  'Calendar',
  'Info',
  'Keyboard',
  'Maximize',
  'Minimize',
  'Minus',
  'Monitor',
  'PanelLeft',
  'PanelRight',
  'RotateCcw',
  'Smartphone',
  'Tablet',
  'X',
  'Search',
  'ChevronDown',
  'Moon',
  'Sun',
]

test('tooltip positioning flips and clamps inside the viewport', () => {
  const size = { width: 120, height: 28 }
  const viewport = { viewportWidth: 1000, viewportHeight: 700 }

  const flipped = computeTooltipPosition(
    { left: 960, right: 990, width: 30, top: 5, bottom: 29 },
    size,
    { placement: 'top', ...viewport }
  )
  assert.equal(flipped.side, 'bottom')
  assert.equal(flipped.top, 35)
  assert.equal(flipped.left, 872)

  const above = computeTooltipPosition(
    { left: 100, right: 130, width: 30, top: 200, bottom: 224 },
    size,
    { placement: 'top', ...viewport }
  )
  assert.equal(above.side, 'top')
  assert.equal(above.top, 166)
  assert.equal(above.left, 55)

  const endAligned = computeTooltipPosition(
    { left: 2, right: 32, width: 30, top: 200, bottom: 224 },
    size,
    { placement: 'bottom-end', ...viewport }
  )
  assert.equal(endAligned.side, 'bottom')
  assert.equal(endAligned.top, 230)
  assert.equal(endAligned.left, 8)

  const oversized = computeTooltipPosition(
    { left: 500, right: 530, width: 30, top: 350, bottom: 374 },
    { width: 1200, height: 900 },
    { placement: 'top', ...viewport }
  )
  assert.equal(oversized.left, 8)
  assert.equal(oversized.top, 8)
})

test('Tip renders a portal tooltip only when hovered or focused in the browser', () => {
  const markup = renderToStaticMarkup(
    createElement(sdk.Tip, { label: 'Help text' }, createElement('button', null, 'Hover me'))
  )
  assert.match(markup, /class="pv-tip"/)
  assert.doesNotMatch(markup, /pv-tooltip/)
})

test('Button default size does not add the default variant class', () => {
  const ghost = renderToStaticMarkup(
    createElement(sdk.Button, { variant: 'ghost' }, 'Ghost button')
  )
  assert.match(ghost, /class="pv-btn pv-btn--ghost"/)
  assert.doesNotMatch(ghost, /pv-btn--default/)

  const sized = renderToStaticMarkup(createElement(sdk.Button, { size: 'sm' }, 'Small button'))
  assert.match(sized, /class="pv-btn pv-btn--default pv-btn--sm"/)
})

test('Codicon renders an icon font element with optional size and spin modifier', () => {
  const element = Codicon({ name: 'search', size: 14 })
  assert.equal(element.type, 'i')
  assert.match(element.props.className, /\bcodicon\b/)
  assert.match(element.props.className, /\bcodicon-search\b/)
  assert.equal(element.props.style.fontSize, 14)

  const spinning = Codicon({ name: 'loading', spinning: true })
  assert.match(spinning.props.className, /\bcodicon-modifier-spin\b/)
  assert.equal(spinning.props.style.fontSize, undefined)
})

test('SDK exports every primitive and contribution area used by previews', () => {
  for (const name of COMPONENTS) {
    assert.equal(typeof sdk[name], 'function', `${name} must be a function`)
  }
  for (const name of VALUES) {
    assert.notEqual(sdk[name], undefined, `${name} must be exported`)
  }
  assert.equal(typeof sdk.Codicon, 'function')
  assert.equal(typeof sdk.icons, 'object')
  assert.equal(typeof sdk.host, 'object')
  assert.equal(typeof sdk.COMPOSER_AREAS, 'object')
})

test('icons include the union of both source icon maps', () => {
  for (const name of ICON_NAMES) {
    assert.equal(typeof icons[name], 'function', `icon ${name} must exist`)
    assert.equal(icons[name].displayName, `Icon${name}`)
  }
  assert.equal(sdk.icons.CreditCard, icons.CreditCard)
})

test('index re-exports the SDK helpers consumed by plugins', () => {
  assert.equal(Codicon, sdk.Codicon)
  assert.equal(icons, sdk.icons)
  assert.equal(translate, sdk.translate)
  assert.equal(configureSdk, sdk.configureSdk)
})

test('configureSdk configures translation bundles with en fallback and key fallback', () => {
  configureSdk({
    bundles: {
      en: { greeting: 'Hello', nested: { title: 'Title' } },
      ru: { greeting: 'Привет' },
    },
  })
  try {
    assert.equal(translate('en', 'greeting'), 'Hello')
    assert.equal(translate('ru', 'greeting'), 'Привет')
    assert.equal(translate('de', 'greeting'), 'Hello')
    assert.equal(translate('en', 'nested.title'), 'Title')
    assert.equal(translate('en', 'missing.key'), 'missing.key')
    assert.equal(translate('ru', 'missing.key'), 'missing.key')
  } finally {
    configureSdk()
  }
  assert.equal(translate('en', 'greeting'), 'greeting')
})

test('usePluginI18n uses the configured bundles', () => {
  configureSdk({ bundles: { en: { greeting: 'Hello' } } })
  try {
    function Probe() {
      const t = sdk.usePluginI18n()
      return createElement('span', null, t('greeting'))
    }
    assert.equal(renderToStaticMarkup(createElement(Probe)), '<span>Hello</span>')
  } finally {
    configureSdk()
  }
})

test('configureSdk overrides host methods and configureSdk() resets them', () => {
  const calls = []
  configureSdk({
    host: {
      openExternal: (url) => {
        calls.push(url)
        return 'overridden'
      },
    },
  })
  try {
    assert.equal(typeof host.notify, 'function')
    assert.equal(typeof host.navigate, 'function')
    assert.equal(host.openExternal('https://example.com'), 'overridden')
    assert.deepEqual(calls, ['https://example.com'])
  } finally {
    configureSdk()
  }
  assert.equal(host.openExternal('https://example.com'), false)
  assert.deepEqual(calls, ['https://example.com'])
})

test('configureSdk merges extra icons and resets them on reconfigure', () => {
  configureSdk({ icons: { Custom: ['M0 0h24v24H0z'] } })
  try {
    assert.equal(typeof icons.Custom, 'function')
    const element = icons.Custom({ size: 12 })
    assert.equal(element.type, 'svg')
    assert.equal(element.props.width, 12)
  } finally {
    configureSdk()
  }
  assert.equal(icons.Custom, undefined)
})

test('host journal records notify, navigate and openExternal calls', async () => {
  const { hostLog } = await import('../../src/browser/sdk/host.js')
  configureSdk()
  assert.deepEqual(hostLog.list(), [])
  host.notify({ kind: 'info', message: 'Hi' })
  host.navigate('/settings?ppage=data')
  const opened = host.openExternal('https://x.dev')
  assert.equal(typeof opened, 'boolean')
  const entries = hostLog.list()
  assert.equal(entries.length, 3)
  assert.equal(entries[0].kind, 'notify')
  assert.deepEqual(entries[0].args, [{ kind: 'info', message: 'Hi' }])
  assert.equal(entries[1].kind, 'navigate')
  assert.equal(entries[1].args[0], '/settings?ppage=data')
  assert.equal(entries[2].kind, 'openExternal')
  assert.equal(typeof entries[0].at, 'number')
  let notified = 0
  const off = hostLog.subscribe(() => {
    notified += 1
  })
  hostLog.clear()
  assert.deepEqual(hostLog.list(), [])
  assert.ok(notified >= 1)
  off()
})

test('host overrides are recorded and resetting clears the journal', () => {
  let calls = 0
  configureSdk({
    host: {
      notify: () => {
        calls += 1
        return 'notified'
      },
    },
  })
  const result = host.notify({ kind: 'info', message: 'x' })
  assert.equal(result, 'notified')
  assert.equal(calls, 1)
  const list = sdk.hostLog.list()
  assert.equal(list.length, 1)
  configureSdk()
  assert.equal(list.length, 1)
  assert.deepEqual(sdk.hostLog.list(), [])
})
