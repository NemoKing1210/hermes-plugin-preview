import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as sdk from '../../src/browser/sdk/index.js'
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
