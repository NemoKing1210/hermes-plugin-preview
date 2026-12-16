import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PREFS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  PREFS_VERSION,
  WIDTH_MAX,
  WIDTH_MIN,
  ZOOM_MAX,
  ZOOM_MIN,
  clampHeight,
  clampWidth,
  migrateStoredPrefs,
  nextWidthPreset,
  normalizePrefs,
  normalizeZoom,
  prefsFromQuery,
  queryFromPrefs,
  stepZoom,
} from '../../src/browser/shell/preferences.js'

test('theme defaults to automatic system detection', () => {
  assert.equal(DEFAULT_PREFS.theme, 'system')
  assert.equal(normalizePrefs().theme, 'system')
  assert.equal(normalizePrefs({ theme: 'neon' }).theme, 'system')
})

test('stored preferences from before auto-theme drop the pinned light/dark value', () => {
  const old = migrateStoredPrefs({ theme: 'light', width: 480 })
  assert.equal(old.theme, undefined)
  assert.equal(old.width, 480)

  const current = migrateStoredPrefs({ prefsVersion: PREFS_VERSION, theme: 'dark', width: 480 })
  assert.equal(current.theme, 'dark')
  assert.equal(current.width, 480)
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
  assert.equal(normalizePrefs({ sidebar: '0' }).sidebar, false)
  assert.equal(normalizePrefs({ controls: 'off' }).controls, false)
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
  assert.equal(normalizeZoom('not-a-number'), 1)
  assert.equal(normalizeZoom(1.236), 1.24)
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

  const invalid = prefsFromQuery('?theme=neon&width=-5&height=auto&zoom=100&background=x&locale=')
  assert.equal(invalid.theme, undefined)
  assert.equal(invalid.width, undefined)
  assert.equal(invalid.height, undefined)
  assert.equal(invalid.zoom, ZOOM_MAX)
  assert.equal(invalid.background, undefined)
  assert.equal(invalid.locale, undefined)

  assert.equal(queryFromPrefs(DEFAULT_PREFS), '')
  const custom = {
    ...DEFAULT_PREFS,
    theme: 'dark',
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
  assert.deepEqual(normalizePrefs({ ...DEFAULT_PREFS, ...prefsFromQuery(query) }), custom)
})
