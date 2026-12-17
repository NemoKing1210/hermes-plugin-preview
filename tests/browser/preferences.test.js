import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACCENTS,
  DEFAULT_PREFS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  PREFS_VERSION,
  TEXT_SIZE_PRESETS,
  WIDTH_MAX,
  WIDTH_MIN,
  WINDOW_RADIUS_MAX,
  WINDOW_RADIUS_MIN,
  ZOOM_MAX,
  ZOOM_MIN,
  accentById,
  accentColorFor,
  applyDragResize,
  clampHeight,
  clampWidth,
  clampWindowRadius,
  migrateStoredPrefs,
  nextWidthPreset,
  normalizeAccent,
  normalizePrefs,
  normalizeTextSize,
  normalizeZoom,
  prefsFromQuery,
  queryFromPrefs,
  stepZoom,
  swapViewportOrientation,
} from '../../src/browser/shell/preferences.js'

test('theme defaults to automatic system detection', () => {
  assert.equal(DEFAULT_PREFS.theme, 'system')
  assert.equal(normalizePrefs().theme, 'system')
  assert.equal(normalizePrefs({ theme: 'neon' }).theme, 'system')
})

test('accent and text size defaults and normalization match Hermes', () => {
  assert.equal(ACCENTS.length, 8)
  assert.equal(DEFAULT_PREFS.accent, 'blue')
  assert.equal(DEFAULT_PREFS.textSize, 100)
  assert.equal(accentById('purple').color, '#6d28d9')
  assert.equal(accentById('unknown').id, 'blue')
  assert.equal(normalizeAccent(' PURPLE '), 'purple')
  assert.equal(normalizeAccent('neon'), 'blue')
  assert.deepEqual(TEXT_SIZE_PRESETS, [90, 100, 110, 125, 150, 175])
  assert.equal(normalizeTextSize('125'), 125)
  assert.equal(normalizeTextSize('150%'), 150)
  assert.equal(normalizeTextSize(110), 110)
  assert.equal(normalizeTextSize('133'), 100)
  assert.equal(normalizePrefs({ accent: 'green', textSize: '175%' }).textSize, 175)
  assert.equal(normalizePrefs({ accent: 'green', textSize: '175%' }).accent, 'green')
})

function channelToLinear(value) {
  const channel = value / 255
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

function luminance(hex) {
  const value = Number.parseInt(hex.slice(1), 16)
  const red = channelToLinear((value >> 16) & 0xff)
  const green = channelToLinear((value >> 8) & 0xff)
  const blue = channelToLinear(value & 0xff)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(foreground, background) {
  const a = luminance(foreground)
  const b = luminance(background)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

test('accent palettes keep text and surfaces readable in both themes', () => {
  assert.equal(accentColorFor('blue', 'light'), '#0000f2')
  assert.equal(accentColorFor('blue', 'dark'), '#6b8cff')
  assert.equal(accentColorFor('blue'), '#0000f2')
  for (const accent of ACCENTS) {
    assert.ok(
      contrast(accentColorFor(accent.id, 'light'), '#ffffff') >= 4.5,
      `${accent.id} light accent should contrast with white text and light surfaces`
    )
    assert.ok(
      contrast(accentColorFor(accent.id, 'dark'), '#161616') >= 4.5,
      `${accent.id} dark accent should contrast with dark primary foreground`
    )
    assert.ok(
      contrast(accentColorFor(accent.id, 'dark'), '#0d1117') >= 4.5,
      `${accent.id} dark accent text should contrast with dark surfaces`
    )
  }
})

test('stored preferences from before auto-theme drop the pinned light/dark value', () => {
  const old = migrateStoredPrefs({ theme: 'light', width: 480 })
  assert.equal(old.theme, undefined)
  assert.equal(old.width, 480)

  const current = migrateStoredPrefs({ prefsVersion: PREFS_VERSION, theme: 'dark', width: 480 })
  assert.equal(current.theme, 'dark')
  assert.equal(current.width, 480)
  const v2 = migrateStoredPrefs({ prefsVersion: 2, theme: 'dark', windowRadius: 12 })
  assert.equal(v2.theme, 'dark')
  assert.equal(v2.windowRadius, undefined)
  assert.equal(migrateStoredPrefs({ prefsVersion: 2, windowRadius: 18 }).windowRadius, 18)
  assert.deepEqual(migrateStoredPrefs(null), {})
})

test('normalizePrefs fills defaults and sanitizes every value', () => {
  assert.deepEqual(normalizePrefs(), DEFAULT_PREFS)
  assert.equal(normalizePrefs({ theme: 'neon' }).theme, DEFAULT_PREFS.theme)
  assert.equal(normalizePrefs({ background: 'stripes' }).background, DEFAULT_PREFS.background)
  assert.equal(normalizePrefs({ width: 10 }).width, WIDTH_MIN)
  assert.equal(normalizePrefs({ width: 9999 }).width, WIDTH_MAX)
  assert.equal(normalizePrefs({ width: 'full' }).width, 'full')
  assert.equal(normalizePrefs({ width: '720' }).width, 720)
  assert.equal(normalizePrefs({ width: 'huge' }).width, DEFAULT_PREFS.width)
  assert.equal(normalizePrefs({ height: 'fit' }).height, 'fit')
  assert.equal(normalizePrefs({ height: 10 }).height, HEIGHT_MIN)
  assert.equal(normalizePrefs({ height: 9999 }).height, HEIGHT_MAX)
  assert.equal(normalizePrefs({ zoom: 0.1 }).zoom, ZOOM_MIN)
  assert.equal(normalizePrefs({ zoom: 9 }).zoom, ZOOM_MAX)
  assert.equal(normalizePrefs({ zoom: '1.25' }).zoom, 1.25)
  assert.equal(normalizePrefs({ frame: 'false' }).frame, false)
  assert.equal(normalizePrefs({ windowRadius: 18 }).windowRadius, 18)
  assert.equal(normalizePrefs({ windowRadius: '8px' }).windowRadius, DEFAULT_PREFS.windowRadius)
  assert.equal(normalizePrefs({ sidebar: '0' }).sidebar, false)
  assert.equal(normalizePrefs({ controls: 'off' }).controls, false)
  assert.equal(normalizePrefs({ rtl: 'true' }).rtl, true)
  assert.equal(normalizePrefs({ reducedMotion: '1' }).reducedMotion, true)
  assert.equal(normalizePrefs({ rtl: 'nope' }).rtl, false)
  assert.equal(normalizePrefs({ reducedMotion: 0 }).reducedMotion, false)
  assert.equal(normalizePrefs({ locale: '  ru  ' }).locale, 'ru')
  assert.equal(normalizePrefs({ locale: '' }).locale, DEFAULT_PREFS.locale)
})

test('clamp helpers respect the supported bounds', () => {
  assert.equal(clampWidth(0), WIDTH_MIN)
  assert.equal(clampWidth(300.4), 300)
  assert.equal(clampWidth(99999), WIDTH_MAX)
  assert.equal(clampHeight(0), HEIGHT_MIN)
  assert.equal(clampHeight(640), 640)
  assert.equal(clampHeight(99999), HEIGHT_MAX)
  assert.equal(clampWindowRadius(-4), WINDOW_RADIUS_MIN)
  assert.equal(clampWindowRadius(0), 0)
  assert.equal(clampWindowRadius(12.4), 12)
  assert.equal(clampWindowRadius(999), WINDOW_RADIUS_MAX)
  assert.equal(clampWindowRadius('bad'), DEFAULT_PREFS.windowRadius)
  assert.equal(normalizeZoom('not-a-number'), 1)
  assert.equal(normalizeZoom(1.236), 1.24)
})

test('drag resize computes clamped viewport sizes', () => {
  const start = { width: 720, height: 600 }
  const maxWidth = 1000

  assert.deepEqual(applyDragResize('right', start, { dx: 20, dy: 50 }, maxWidth), {
    width: 760,
    height: 600,
  })
  assert.deepEqual(applyDragResize('left', start, { dx: -20, dy: 0 }, maxWidth), {
    width: 760,
    height: 600,
  })
  assert.deepEqual(applyDragResize('left', start, { dx: 20, dy: 0 }, maxWidth), {
    width: 680,
    height: 600,
  })
  assert.deepEqual(applyDragResize('bottom', start, { dx: 99, dy: 50 }, maxWidth), {
    width: 720,
    height: 650,
  })
  assert.deepEqual(applyDragResize('corner', start, { dx: 10, dy: -10 }, maxWidth), {
    width: 740,
    height: 590,
  })

  assert.equal(applyDragResize('right', start, { dx: 500, dy: 0 }, 800).width, 800)
  assert.equal(applyDragResize('left', start, { dx: 900, dy: 0 }, maxWidth).width, WIDTH_MIN)
  assert.equal(applyDragResize('bottom', start, { dx: 0, dy: -9999 }, maxWidth).height, HEIGHT_MIN)
})

test('swapViewportOrientation swaps dimensions and preserves canvas sentinels', () => {
  assert.deepEqual(swapViewportOrientation({ width: 720, height: 480 }), {
    width: 480,
    height: 720,
  })
  assert.deepEqual(swapViewportOrientation({ width: 480, height: 'fit' }), {
    width: 'full',
    height: 480,
  })
  assert.deepEqual(swapViewportOrientation({ width: 'full', height: 720 }), {
    width: 720,
    height: 'fit',
  })
  assert.deepEqual(swapViewportOrientation(DEFAULT_PREFS), {
    width: 'full',
    height: 'fit',
  })
  assert.deepEqual(swapViewportOrientation({ width: 99999, height: 1 }), {
    width: HEIGHT_MIN,
    height: HEIGHT_MAX,
  })
})

test('width and zoom stepping walk the presets in order', () => {
  assert.equal(nextWidthPreset(340, -1), 340)
  assert.equal(nextWidthPreset(340, 1), 480)
  assert.equal(nextWidthPreset(900, 1), 1024)
  assert.equal(nextWidthPreset(900, -1), 720)
  assert.equal(nextWidthPreset(1280, 1), 'full')
  assert.equal(nextWidthPreset('full', 1), 'full')
  assert.equal(nextWidthPreset('full', -1), 1280)
  assert.equal(nextWidthPreset(2000, 1), 'full')
  assert.equal(nextWidthPreset(2000, -1), 1280)

  assert.equal(stepZoom(1, 1), 1.1)
  assert.equal(stepZoom(1, -1), 0.9)
  assert.equal(stepZoom(ZOOM_MAX, 1), ZOOM_MAX)
  assert.equal(stepZoom(ZOOM_MIN, -1), ZOOM_MIN)
  assert.equal(stepZoom(0.95, 1), 1)
  assert.equal(stepZoom(0.95, -1), 0.9)
})

test('query helpers round-trip shareable preferences', () => {
  const empty = prefsFromQuery('')
  assert.deepEqual(empty, {})

  const partial = prefsFromQuery(
    '?theme=dark&width=full&height=720&zoom=1.25&background=grid&locale=ru&view=settings&section=data&sidebar=0'
  )
  assert.equal(partial.theme, 'dark')
  assert.equal(partial.width, 'full')
  assert.equal(partial.height, 720)
  assert.equal(partial.zoom, 1.25)
  assert.equal(partial.background, 'grid')
  assert.equal(partial.locale, 'ru')
  assert.equal(partial.view, 'settings')
  assert.equal(partial.section, 'data')
  assert.equal(partial.sidebar, false)

  const invalid = prefsFromQuery(
    '?theme=neon&width=-5&height=auto&zoom=100&background=x&locale=&accent=neon&textSize=133'
  )
  assert.equal(invalid.theme, undefined)
  assert.equal(invalid.width, undefined)
  assert.equal(invalid.height, undefined)
  assert.equal(invalid.zoom, ZOOM_MAX)
  assert.equal(invalid.background, undefined)
  assert.equal(invalid.locale, undefined)
  assert.equal(invalid.accent, undefined)
  assert.equal(invalid.textSize, undefined)

  const appearance = prefsFromQuery('?accent=purple&textSize=125')
  assert.equal(appearance.accent, 'purple')
  assert.equal(appearance.textSize, 125)

  assert.equal(queryFromPrefs(DEFAULT_PREFS), '')
  const custom = {
    ...DEFAULT_PREFS,
    theme: 'dark',
    accent: 'purple',
    textSize: 125,
    width: 480,
    height: 720,
    zoom: 0.9,
    background: 'dots',
    locale: 'ru',
    view: 'settings',
    section: 'data',
    sidebar: false,
  }
  const query = queryFromPrefs(custom)
  assert.match(query, /(^|&)theme=dark/)
  assert.match(query, /(^|&)accent=purple/)
  assert.match(query, /(^|&)textSize=125/)
  assert.deepEqual(normalizePrefs({ ...DEFAULT_PREFS, ...prefsFromQuery(query) }), custom)
})

test('custom accents and viewport presets flow through preference helpers', async () => {
  const { accentById, accentColorFor, normalizePrefs, nextWidthPreset } =
    await import('../../src/browser/shell/preferences.js')
  const accents = [
    ...ACCENTS,
    { id: 'brand', label: 'Brand', color: '#123456', light: '#123456', dark: '#abcdef' },
  ]
  assert.equal(accentById('brand', accents).label, 'Brand')
  assert.equal(accentColorFor('brand', 'dark', accents), '#abcdef')
  assert.equal(
    normalizePrefs({ accent: 'brand' }, { ...DEFAULT_PREFS, accent: 'blue', accents }).accent,
    'brand'
  )
  const presets = [
    { id: 'phone', label: 'Phone', value: 390 },
    { id: 'desk', label: 'Desk', value: 1280 },
  ]
  assert.equal(nextWidthPreset('full', -1, presets), 1280)
  assert.equal(nextWidthPreset(390, 1, presets), 1280)
})

test('route params normalize and round-trip through URL prefs', async () => {
  const { normalizeParams, normalizePrefs, prefsFromQuery, queryFromPrefs, DEFAULT_PREFS } =
    await import('../../src/browser/shell/preferences.js')
  assert.deepEqual(normalizeParams({ a: 'x', b: 2, bad: { x: 1 }, empty: '' }), { a: 'x', b: '2' })
  assert.deepEqual(normalizePrefs({ params: { a: '1' } }).params, { a: '1' })
  assert.deepEqual(prefsFromQuery('?p_a=one&p_b=2'), { params: { a: 'one', b: '2' } })
  assert.equal(queryFromPrefs({ ...DEFAULT_PREFS, params: { a: 'one' } }), '?p_a=one')
  assert.equal(queryFromPrefs({ ...DEFAULT_PREFS, params: {} }), '')
})

test('RTL and reduced-motion preferences round-trip through URL queries', () => {
  assert.deepEqual(prefsFromQuery('?rtl=1&reducedMotion=true'), {
    rtl: true,
    reducedMotion: true,
  })
  assert.deepEqual(prefsFromQuery('?rtl=0&reducedMotion=no'), {
    rtl: false,
    reducedMotion: false,
  })
  assert.deepEqual(prefsFromQuery('?rtl=&reducedMotion='), {})
  const query = queryFromPrefs({ ...DEFAULT_PREFS, rtl: true, reducedMotion: true })
  assert.match(query, /[?&]rtl=1/)
  assert.match(query, /[?&]reducedMotion=1/)
  assert.deepEqual(normalizePrefs({ ...DEFAULT_PREFS, ...prefsFromQuery(query) }), {
    ...DEFAULT_PREFS,
    rtl: true,
    reducedMotion: true,
  })
  assert.equal(queryFromPrefs({ ...DEFAULT_PREFS, rtl: false, reducedMotion: false }), '')
})

test('window radius preference normalizes and round-trips through URL queries', () => {
  assert.equal(DEFAULT_PREFS.windowRadius, 15)
  assert.deepEqual(prefsFromQuery('?windowRadius=18'), { windowRadius: 18 })
  assert.deepEqual(prefsFromQuery('?windowRadius=999'), { windowRadius: WINDOW_RADIUS_MAX })
  assert.deepEqual(prefsFromQuery('?windowRadius=-5'), { windowRadius: WINDOW_RADIUS_MIN })
  assert.deepEqual(prefsFromQuery('?windowRadius=abc'), {})
  assert.deepEqual(prefsFromQuery('?windowRadius='), {})
  const query = queryFromPrefs({ ...DEFAULT_PREFS, windowRadius: 18 })
  assert.equal(query, '?windowRadius=18')
  assert.deepEqual(normalizePrefs({ ...DEFAULT_PREFS, ...prefsFromQuery(query) }), {
    ...DEFAULT_PREFS,
    windowRadius: 18,
  })
  assert.equal(queryFromPrefs({ ...DEFAULT_PREFS, windowRadius: 15 }), '')
})

test('sidebar and controls panel widths normalize, clamp and round-trip through URL', async () => {
  const {
    CONTROLS_WIDTH_MAX,
    CONTROLS_WIDTH_MIN,
    DEFAULT_PREFS,
    SIDEBAR_WIDTH_MAX,
    SIDEBAR_WIDTH_MIN,
    clampControlsWidth,
    clampSidebarWidth,
    normalizePrefs,
    prefsFromQuery,
    queryFromPrefs,
  } = await import('../../src/browser/shell/preferences.js')
  assert.equal(DEFAULT_PREFS.sidebarWidth, 236)
  assert.equal(DEFAULT_PREFS.controlsWidth, 292)
  assert.equal(clampSidebarWidth(10), SIDEBAR_WIDTH_MIN)
  assert.equal(clampSidebarWidth(9999), SIDEBAR_WIDTH_MAX)
  assert.equal(clampControlsWidth(10), CONTROLS_WIDTH_MIN)
  assert.equal(clampControlsWidth(9999), CONTROLS_WIDTH_MAX)
  assert.equal(normalizePrefs({ sidebarWidth: 320, controlsWidth: 360 }).sidebarWidth, 320)
  assert.equal(normalizePrefs({ sidebarWidth: 'nan' }).sidebarWidth, DEFAULT_PREFS.sidebarWidth)
  assert.equal(prefsFromQuery('?sidebarWidth=300&controlsWidth=400').sidebarWidth, 300)
  assert.equal(prefsFromQuery('?sidebarWidth=300&controlsWidth=400').controlsWidth, 400)
  assert.equal(
    queryFromPrefs({ ...DEFAULT_PREFS, sidebarWidth: 300, controlsWidth: 400 }),
    '?sidebarWidth=300&controlsWidth=400'
  )
})
