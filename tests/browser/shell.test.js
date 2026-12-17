import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DEFAULT_LOCALES } from '../../src/browser/locales.js'
import { configureSdk, icons } from '../../src/browser/index.js'
import {
  AccentSwatches,
  SelectControl,
  Slider,
  TEXT_SIZE_OPTIONS,
  ThemePreviewPicker,
} from '../../src/browser/shell/controls.js'
import { LocaleFlag, flagForLocale } from '../../src/browser/shell/flags.js'
import { resolveNavigationIcon, PreviewShell } from '../../src/browser/shell/shell.js'
import { normalizeControls } from '../../src/browser/core/controls.js'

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

test('resize drag paints through requestAnimationFrame and commits on release', () => {
  const shell = shellJs()
  assert.match(shell, /applyDragResize\(kind, startSize, \{ dx, dy \}, maxWidth\)/)
  assert.match(shell, /requestAnimationFrame\(paint\)/)
  assert.match(shell, /cancelAnimationFrame\(frame\)/)
  const moveBlock = shell.slice(shell.indexOf('const onMove'), shell.indexOf('const onUp'))
  assert.doesNotMatch(moveBlock, /setPrefs|normalizePrefs/)
  const releaseBlock = shell.slice(shell.indexOf('const onUp'))
  assert.match(releaseBlock, /setPrefs\(/)
  assert.match(shell, /windowRef\.current\.style\.width/)
  assert.match(shell, /slotRef\.current\.style\.height/)
})

test('keyboard shortcuts subscribe once and read latest state through a ref', () => {
  const shell = shellJs()
  assert.match(shell, /const onKeyDownRef = useRef\(null\)/)
  assert.match(
    shell,
    /useEffect\(\(\) => \{\s*const onKeyDown = \(event\) => onKeyDownRef\.current\?\.\(event\)[\s\S]*?\}, \[\]\)/
  )
})

test('route story is memoized so shell state changes do not re-render plugin UI', () => {
  const entrySource = readFileSync(new URL('../../src/browser/entry.js', import.meta.url), 'utf8')
  assert.match(entrySource, /const RouteStory = memo\(function RouteStory/)
  assert.match(
    entrySource,
    /jsx\(RouteStory, \{\s*view,\s*section,\s*definition,\s*services: runtime\.services,\s*runtime,/
  )
})

test('appearance pickers match Hermes color modes, accents and text sizes', () => {
  const themeMarkup = renderToStaticMarkup(
    createElement(ThemePreviewPicker, { onChange: () => {}, value: 'system' })
  )
  for (const label of ['Auto', 'Light', 'Dark']) {
    assert.match(themeMarkup, new RegExp(`>${label}<`))
  }
  assert.match(themeMarkup, /pv-theme-card is-active/)
  assert.match(themeMarkup, /pv-theme-card__preview--system/)

  const accentMarkup = renderToStaticMarkup(
    createElement(AccentSwatches, { onChange: () => {}, value: 'purple' })
  )
  assert.equal((accentMarkup.match(/class="pv-accent-swatch(?:\s|")/g) || []).length, 8)
  assert.equal((accentMarkup.match(/aria-label="Accent:/g) || []).length, 8)
  assert.match(accentMarkup, /--pv-swatch:#0000f2/)

  assert.deepEqual(
    TEXT_SIZE_OPTIONS.map((option) => option.value),
    [90, 100, 110, 125, 150, 175]
  )
  assert.equal(TEXT_SIZE_OPTIONS[0].label, '90%')
})

test('locale select shows a flag and the full language name', () => {
  for (const [id] of DEFAULT_LOCALES) {
    assert.ok(flagForLocale(id), `missing flag for locale ${id}`)
  }
  assert.equal(flagForLocale('zh-hant'), 'zh-hant')
  assert.equal(flagForLocale('unknown'), null)

  const flagMarkup = renderToStaticMarkup(createElement(LocaleFlag, { locale: 'ru' }))
  assert.match(flagMarkup, /class="pv-flag"/)
  assert.match(flagMarkup, /<svg/)

  const markup = renderToStaticMarkup(
    createElement(SelectControl, {
      label: 'Locale',
      onChange: () => {},
      options: [
        { flag: 'en', label: 'English', value: 'en' },
        { flag: 'ru', label: 'Русский', value: 'ru' },
      ],
      value: 'ru',
    })
  )
  assert.match(markup, /class="pv-select-shell__trigger"/)
  assert.match(markup, /aria-label="Locale"/)
  assert.match(markup, /pv-select-shell__flag/)
  assert.match(markup, /Русский/)
  assert.doesNotMatch(markup, /<select/)

  const shell = shellJs()
  assert.match(shell, /label, flag: id/)
  assert.doesNotMatch(shell, / — \$\{label\}/)
})

test('range sliders use the custom Slider control with a styled track and thumb', () => {
  const markup = renderToStaticMarkup(
    createElement(Slider, {
      ariaLabel: 'Zoom level',
      max: 200,
      min: 50,
      onChange: () => {},
      step: 5,
      value: 125,
    })
  )
  assert.match(markup, /class="pv-range"/)
  assert.match(markup, /aria-label="Zoom level"/)
  assert.match(markup, /--pv-range-progress:50%/)

  const shell = shellJs()
  assert.match(shell, /jsx\(Slider, \{/)
  assert.doesNotMatch(shell, /type: 'range'/)

  const css = shellCss()
  assert.match(css, /--pv-range-progress/)
  assert.match(css, /::-webkit-slider-runnable-track/)
  assert.match(css, /::-webkit-slider-thumb/)
  assert.match(css, /::-moz-range-progress/)
  assert.match(css, /::-moz-range-thumb/)
  assert.doesNotMatch(css, /accent-color:\s*var\(--ui-accent\)/)
})

test('accent and text size preferences apply Hermes theme tokens and root font size', () => {
  const shell = shellJs()
  assert.match(shell, /root\.dataset\.accent = accent\.id/)
  assert.match(shell, /const color = accentColorFor\(accent\.id, resolvedTheme, accents\)/)
  assert.match(shell, /root\.style\.setProperty\('--theme-midground', color\)/)
  assert.match(shell, /root\.style\.setProperty\('--theme-primary', color\)/)
  assert.match(shell, /jsx\(AccentSwatches, \{\s*onChange:.*\n\s*theme: resolvedTheme,/)
  assert.match(shell, /document\.documentElement\.style\.fontSize = `\$\{prefs\.textSize\}%`/)
  assert.match(shell, /jsx\(ThemePreviewPicker,/)
  assert.match(shell, /jsx\(AccentSwatches,/)
  assert.match(shell, /options: TEXT_SIZE_OPTIONS/)
})

test('controls panel scroll area keeps bottom breathing room', () => {
  const css = shellCss()
  const tabpanelRule = css.match(/(?:^|\n)\.pv-panel-tabpanel\s*\{[^}]*\}/)?.[0] || ''
  assert.match(tabpanelRule, /flex-shrink:\s*0/)
  assert.match(
    css,
    /\.pv-controls__scroll\s*>\s*\.pv-panel-tabpanel\s*\{[^}]*padding-bottom:\s*44px/s
  )
})

test('panel headers share the canvas toolbar height token', () => {
  const css = shellCss()
  const panelHead = css.match(/\.pv-panel__head\s*\{[^}]*\}/)?.[0] || ''
  const canvasbar = css.match(/\.pv-canvasbar\s*\{[^}]*\}/)?.[0] || ''

  assert.match(css, /--pv-canvasbar-height:\s*43px/)
  assert.match(panelHead, /height:\s*var\(--pv-canvasbar-height\)/)
  assert.match(canvasbar, /min-height:\s*var\(--pv-canvasbar-height\)/)
})

test('window border radius control sets the preview window radius variable', () => {
  const baseProps = {
    navigation: [
      { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
    ],
    locales: [['en', 'English']],
    scenarios: [{ id: 'demo', label: 'Demo' }],
    scenario: 'demo',
    renderStory: () => null,
  }
  const defaults = renderToStaticMarkup(
    createElement(PreviewShell, {
      ...baseProps,
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
    })
  )
  assert.match(defaults, />Window border radius</)
  assert.match(defaults, />15 px</)
  assert.match(defaults, /aria-label="Window border radius in pixels"/)
  assert.match(defaults, /--pv-window-radius:15px/)

  const custom = renderToStaticMarkup(
    createElement(PreviewShell, {
      ...baseProps,
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        defaults: { windowRadius: 20 },
      },
    })
  )
  assert.match(custom, />20 px</)
  assert.match(custom, /--pv-window-radius:20px/)

  const hidden = renderToStaticMarkup(
    createElement(PreviewShell, {
      ...baseProps,
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        features: { windowRadius: false },
      },
    })
  )
  assert.doesNotMatch(hidden, /Window border radius/)

  const css = shellCss()
  assert.match(css, /border-radius:\s*var\(--pv-window-radius,\s*15px\)/)
  assert.match(shellJs(), /'--pv-window-radius': `\$\{prefs\.windowRadius\}px`/)
})

test('orientation, RTL and reduced motion controls render and apply to the preview window', () => {
  const baseProps = {
    navigation: [
      { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
    ],
    locales: [['en', 'English']],
    scenarios: [{ id: 'demo', label: 'Demo' }],
    scenario: 'demo',
    renderStory: () => null,
  }
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      ...baseProps,
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        defaults: { width: 720, height: 480, rtl: true, reducedMotion: true },
      },
    })
  )
  assert.match(markup, /aria-label="Swap width and height"/)
  assert.match(markup, />Swap orientation</)
  assert.match(markup, />Right-to-left</)
  assert.match(markup, />Reduced motion</)
  assert.match(markup, /dir="rtl"/)
  assert.match(markup, /class="pv-window is-reduced-motion"/)

  const defaults = renderToStaticMarkup(
    createElement(PreviewShell, {
      ...baseProps,
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
    })
  )
  assert.match(defaults, /dir="ltr"/)
  assert.doesNotMatch(defaults, /is-reduced-motion/)

  const hidden = renderToStaticMarkup(
    createElement(PreviewShell, {
      ...baseProps,
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        features: { orientation: false, rtl: false, reducedMotion: false },
      },
    })
  )
  assert.doesNotMatch(hidden, /Swap orientation/)
  assert.doesNotMatch(hidden, /Right-to-left/)
  assert.doesNotMatch(hidden, /Reduced motion/)

  const shell = shellJs()
  assert.match(shell, /swapViewportOrientation\(prefs\)/)
  assert.match(shell, /prefs\.rtl \? 'rtl' : 'ltr'/)
  assert.match(shell, /prefs\.reducedMotion \? ' is-reduced-motion' : ''/)
  const css = shellCss()
  assert.match(css, /\.pv-window\.is-reduced-motion \*/)
  assert.match(css, /animation-duration:\s*0\.01ms\s*!important/)
})

test('shell renders plugin controls and state presets in the controls panel', () => {
  const controls = normalizeControls([
    {
      id: 'loading',
      type: 'select',
      label: 'Loading target',
      group: 'Loading states',
      options: ['none', 'app'],
    },
  ])
  const states = [
    {
      id: 'loading-app',
      label: 'App loading',
      description: 'Overview pending',
      controls: { loading: 'app' },
    },
  ]
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      controls,
      controlValues: { loading: 'none' },
      states,
      activeState: null,
      onSelectState: () => {},
      onControlChange: () => {},
      onResetControls: () => {},
      renderStory: () => null,
    })
  )
  assert.match(markup, />Loading states</)
  assert.match(markup, /Loading target/)
  assert.match(markup, />States</)
  assert.match(markup, /App loading/)
  assert.match(markup, /Overview pending/)
})

test('shell syncs route requests into preferences and merges extra control query', () => {
  const shell = shellJs()
  assert.match(shell, /routeRequest/)
  assert.match(shell, /setPrefs\(\(current\) => normalizePrefs\(\{[\s\S]*?view: routeRequest\.view/)
  assert.match(shell, /const extra = String\(queryExtra/)
  assert.match(shell, /`\$\{baseQuery\}&\$\{extra\}`/)
})

test('shell applies configured defaults and feature flags', () => {
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        defaults: { width: 720 },
        features: { zoom: false, appearance: false },
      },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      renderStory: () => null,
    })
  )
  assert.match(markup, />Width</)
  assert.doesNotMatch(markup, />Zoom</)
  assert.doesNotMatch(markup, />Appearance</)
})

test('shell reads shell config for defaults, features, theme and viewports', () => {
  const shell = shellJs()
  assert.match(shell, /normalizeShellConfig\(config\)/)
  assert.match(shell, /normalizePrefs\([^)]*basePrefs/)
  assert.match(shell, /queryFromPrefs\(prefs, basePrefs\)/)
  assert.match(shell, /resolveThemeTokens\(shellConfig\.theme, resolvedTheme\)/)
  assert.match(shell, /features\.canvasWidth/)
  assert.match(shell, /features\.zoom/)
  assert.match(shell, /features\.appearance/)
  assert.match(shell, /features\.locale/)
  assert.match(shell, /features\.scenario/)
  assert.match(shell, /features\.scenarioReset/)
})

test('selecting a nav item applies its params and renderStory receives params', () => {
  const shell = shellJs()
  assert.match(shell, /params: item\.params \|\| \{\}/)
  assert.match(
    shell,
    /renderStory\(\{\s*view: prefs\.view,\s*section: prefs\.section,\s*params: prefs\.params/
  )
})

test('shell evaluates dynamic navigation metadata with current controls', () => {
  const shell = shellJs()
  assert.match(shell, /evaluateNavigation\(navigation, \{/)
  assert.match(shell, /controls: controlValues/)
})

test('shell renders plugin slots with slot context', () => {
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      controls: normalizeControls([{ id: 'loading', type: 'text', label: 'Loading' }]),
      controlValues: { loading: 'app' },
      slotContext: { controls: { loading: 'app' } },
      shell: {
        toolbar: [
          { id: 't', component: () => createElement('button', { 'data-slot': 'toolbar' }, 'Hi') },
        ],
        controlsAfter: [
          {
            id: 'a',
            component: ({ controls }) =>
              createElement('div', { 'data-slot': 'after' }, controls.loading),
          },
        ],
      },
      renderStory: () => null,
    })
  )
  assert.match(markup, /data-slot="toolbar"/)
  assert.match(markup, /data-slot="after"[^>]*>app/)
})

test('feature flags hide full fields, scenarios sidebar and scenario reset action', () => {
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        features: {
          canvasWidth: false,
          canvasHeight: false,
          zoom: false,
          scenario: false,
          scenarioReset: false,
        },
      },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      renderStory: () => null,
    })
  )
  assert.doesNotMatch(markup, /Width in pixels/)
  assert.doesNotMatch(markup, /Height in pixels/)
  assert.doesNotMatch(markup, /Zoom out/)
  assert.doesNotMatch(markup, />Scenarios</)
  assert.doesNotMatch(markup, /Reset scenario data/)
})

test('dynamic navigation renders disabled, badge and description and falls back from hidden URL routes', () => {
  const previousWindow = globalThis.window
  globalThis.window = {
    location: { search: '?view=hidden', pathname: '/', hash: '', reload() {} },
    innerWidth: 1400,
    addEventListener() {},
    removeEventListener() {},
  }
  let rendered = null
  try {
    renderToStaticMarkup(
      createElement(PreviewShell, {
        config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
        navigation: [
          {
            id: 'views',
            label: 'Views',
            items: [
              { id: 'page', label: 'Page', view: 'page', badge: 'new', description: 'Main page' },
              {
                id: 'hidden',
                label: 'Hidden',
                view: 'hidden',
                visibleWhen: { control: 'show', equals: true },
              },
              {
                id: 'off',
                label: 'Off',
                view: 'off',
                disabledWhen: { control: 'lock', equals: true },
              },
            ],
          },
        ],
        locales: [['en', 'English']],
        scenarios: [{ id: 'demo', label: 'Demo' }],
        scenario: 'demo',
        controls: normalizeControls([
          { id: 'show', type: 'boolean', label: 'Show' },
          { id: 'lock', type: 'boolean', label: 'Lock' },
        ]),
        controlValues: { show: false, lock: true },
        renderStory: ({ view }) => {
          rendered = view
          return null
        },
      })
    )
    assert.equal(rendered, 'page')
  } finally {
    globalThis.window = previousWindow
  }
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
      navigation: [
        {
          id: 'views',
          label: 'Views',
          items: [
            { id: 'page', label: 'Page', view: 'page', badge: 'new', description: 'Main page' },
            {
              id: 'off',
              label: 'Off',
              view: 'off',
              disabledWhen: { control: 'lock', equals: true },
            },
          ],
        },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      controls: normalizeControls([{ id: 'lock', type: 'boolean', label: 'Lock' }]),
      controlValues: { lock: true },
      renderStory: () => null,
    })
  )
  assert.match(markup, /disabled=""/)
  assert.match(markup, />new</)
  assert.match(markup, /Main page/)
})

test('sidebar and controls panels expose resize handles and dynamic widths', () => {
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      renderStory: () => null,
    })
  )
  assert.match(markup, /aria-label="Resize sidebar"/)
  assert.match(markup, /aria-label="Resize controls"/)
  assert.match(markup, /class="pv-panel-resize pv-panel-resize--sidebar"/)
  assert.match(markup, /class="pv-panel-resize pv-panel-resize--controls"/)
  assert.match(markup, /--pv-sidebar-width:236px/)
  assert.match(markup, /--pv-controls-width:292px/)
  const shell = shellJs()
  assert.match(shell, /beginPanelResize/)
  assert.match(shell, /handlePanelResizeKey/)
  assert.match(shell, /clampSidebarWidth/)
  assert.match(shell, /clampControlsWidth/)
  const css = shellCss()
  assert.match(css, /\.pv-panel-resize\s*\{/)
  assert.match(css, /body\.pv-is-resizing-panel \.pv-sidebar/)
  assert.match(css, /@media \(max-width: 1020px\)[\s\S]*?\.pv-panel-resize\s*\{\s*display:\s*none/)
})

test('side panel groups are collapsible and collapsed state loads from storage', async () => {
  const { GroupHeader, normalizeCollapsedGroups, toggleCollapsedGroup } =
    await import('../../src/browser/shell/group-section.js')
  assert.deepEqual(normalizeCollapsedGroups({ a: true, b: false, c: 1 }), { a: true })
  assert.deepEqual(normalizeCollapsedGroups('nope'), {})
  assert.deepEqual(toggleCollapsedGroup({ a: true }, 'a'), {})
  assert.deepEqual(toggleCollapsedGroup({}, 'x'), { x: true })

  const headerCollapsed = renderToStaticMarkup(
    createElement(GroupHeader, {
      groupId: 'controls:canvas',
      title: 'Canvas',
      collapsed: true,
      onToggle: () => {},
    })
  )
  assert.match(headerCollapsed, /aria-expanded="false"/)
  assert.match(headerCollapsed, /Canvas/)
  assert.match(headerCollapsed, /pv-group__toggle/)

  const previousStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem(key) {
      if (key.endsWith(':collapsed-groups')) return JSON.stringify({ 'controls:canvas': true })
      return null
    },
    setItem() {},
  }
  try {
    const markup = renderToStaticMarkup(
      createElement(PreviewShell, {
        config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
        navigation: [
          { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
        ],
        locales: [['en', 'English']],
        scenarios: [{ id: 'demo', label: 'Demo' }],
        scenario: 'demo',
        renderStory: () => null,
      })
    )
    assert.match(markup, /pv-group is-collapsed/)
    assert.match(markup, /pv-group__body is-collapsed/)
    assert.match(markup, /aria-expanded="false"[^>]*>.*?Canvas/s)
  } finally {
    globalThis.localStorage = previousStorage
  }
  const shell = shellJs()
  assert.match(shell, /GroupHeader/)
  assert.match(shell, /toggleCollapsedGroup/)
  assert.match(shell, /collapsed-groups/)
  const css = shellCss()
  assert.match(css, /\.pv-group__toggle\s*\{/)
  assert.match(css, /\.pv-group__body\s*\{/)
  assert.match(css, /\.pv-group__body\.is-collapsed\s*\{[^}]*grid-template-rows:\s*0fr/s)
  assert.match(css, /grid-template-rows 220ms/)
  assert.match(css, /\.pv-group__content\s*\{/)
})

test('shell renders sidebar and controls tabs with Network isolated to its own tab', async () => {
  const { createNetworkLog } = await import('../../src/browser/runtime/network.js')
  const network = createNetworkLog()
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      network,
      renderStory: () => null,
    })
  )
  assert.match(markup, /aria-label="Explorer panel tabs"|aria-label="Sidebar tabs"/)
  assert.match(markup, /id="pv-tab-sidebar-explorer"/)
  assert.match(markup, /id="pv-tab-sidebar-scenarios"/)
  assert.match(markup, /id="pv-tab-controls-controls"/)
  assert.match(markup, /id="pv-tab-controls-network"/)
  assert.match(markup, />Canvas</)
  assert.doesNotMatch(markup, /No requests yet/)

  const previousStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem(key) {
      if (key.endsWith(':panel-tabs')) {
        return JSON.stringify({ sidebar: 'scenarios', controls: 'network' })
      }
      return null
    },
    setItem() {},
  }
  try {
    const active = renderToStaticMarkup(
      createElement(PreviewShell, {
        config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
        navigation: [
          { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
        ],
        locales: [['en', 'English']],
        scenarios: [{ id: 'demo', label: 'Demo' }],
        scenario: 'demo',
        network,
        renderStory: () => null,
      })
    )
    assert.match(active, /No requests yet/)
    assert.doesNotMatch(active, />Canvas</)
    assert.match(active, /Reset scenario data/)
  } finally {
    globalThis.localStorage = previousStorage
  }
})

test('shell renders plugin-declared side panel tabs', async () => {
  const previousStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem(key) {
      if (key.endsWith(':panel-tabs')) {
        return JSON.stringify({ sidebar: 'extra', controls: 'debug' })
      }
      return null
    },
    setItem() {},
  }
  try {
    const markup = renderToStaticMarkup(
      createElement(PreviewShell, {
        config: { title: 'Demo', subtitle: 'Preview', storageKey: 'demo-preview' },
        navigation: [
          { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
        ],
        locales: [['en', 'English']],
        scenarios: [{ id: 'demo', label: 'Demo' }],
        scenario: 'demo',
        slotContext: { marker: 'slot' },
        shell: {
          sidebarTabs: [
            {
              id: 'extra',
              label: 'Extra',
              component: ({ marker }) =>
                createElement('div', { 'data-plugin-tab': 'sidebar' }, marker),
            },
          ],
          controlsTabs: [
            {
              id: 'debug',
              label: 'Debug',
              component: ({ controls }) =>
                createElement('div', { 'data-plugin-tab': 'controls' }, String(controls?.loading)),
            },
          ],
        },
        controls: normalizeControls([{ id: 'loading', type: 'text', label: 'Loading' }]),
        controlValues: { loading: 'app' },
        renderStory: () => null,
      })
    )
    assert.match(markup, /id="pv-tab-sidebar-extra"/)
    assert.match(markup, /id="pv-tab-controls-debug"/)
    assert.match(markup, /data-plugin-tab="sidebar">slot</)
    assert.match(markup, /data-plugin-tab="controls">app</)
  } finally {
    globalThis.localStorage = previousStorage
  }
})

test('network feature flag hides the Network tab', async () => {
  const { createNetworkLog } = await import('../../src/browser/runtime/network.js')
  const markup = renderToStaticMarkup(
    createElement(PreviewShell, {
      config: {
        title: 'Demo',
        subtitle: 'Preview',
        storageKey: 'demo-preview',
        features: { network: false },
      },
      navigation: [
        { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
      ],
      locales: [['en', 'English']],
      scenarios: [{ id: 'demo', label: 'Demo' }],
      scenario: 'demo',
      network: createNetworkLog(),
      renderStory: () => null,
    })
  )
  assert.doesNotMatch(markup, /id="pv-tab-controls-network"/)
})

test('state presets use the same spacing as scenario buttons', () => {
  const css = shellCss()
  assert.match(css, /\.pv-scenarios,\s*\.pv-states\s*\{[^}]*display:\s*flex[^}]*gap:\s*4px/s)
})
