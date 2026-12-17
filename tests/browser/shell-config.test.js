import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_FEATURES,
  FEATURE_KEYS,
  normalizeShellConfig,
  resolveAccents,
  resolveThemeTokens,
  resolveViewportPresets,
} from '../../src/browser/shell/shell-config.js'
import {
  ACCENTS,
  DEFAULT_PREFS,
  HEIGHT_PRESETS,
  WIDTH_MIN,
  WIDTH_PRESETS,
} from '../../src/browser/shell/preferences.js'

test('normalizeShellConfig returns defaults when nothing is configured', () => {
  const config = normalizeShellConfig()
  assert.deepEqual(config.defaults, DEFAULT_PREFS)
  assert.deepEqual(config.features, DEFAULT_FEATURES)
  assert.equal(FEATURE_KEYS.length, 14)
  for (const key of [
    'canvasWidth',
    'canvasHeight',
    'zoom',
    'background',
    'frame',
    'windowRadius',
    'orientation',
    'rtl',
    'reducedMotion',
    'appearance',
    'locale',
    'scenario',
    'scenarioReset',
    'network',
  ]) {
    assert.ok(FEATURE_KEYS.includes(key), `missing feature ${key}`)
    assert.equal(config.features[key], true)
  }
  assert.equal(config.defaults.windowRadius, 15)
  assert.equal(config.defaults.rtl, false)
  assert.equal(config.defaults.reducedMotion, false)
  assert.deepEqual(config.theme, { light: {}, dark: {}, accents: [] })
  assert.deepEqual(config.viewports, { widths: WIDTH_PRESETS, heights: HEIGHT_PRESETS })
  assert.equal(config.pseudoLocale, false)
})

test('normalizeShellConfig normalizes defaults and ignores unknown keys', () => {
  const config = normalizeShellConfig({
    defaults: {
      theme: 'dark',
      width: 720,
      accent: 'purple',
      locale: 'ru',
      windowRadius: 20,
      rtl: true,
      reducedMotion: true,
      widthTypo: 1,
    },
    features: {
      zoom: false,
      windowRadius: false,
      orientation: false,
      rtl: false,
      reducedMotion: false,
      bogus: false,
    },
    pseudoLocale: true,
  })
  assert.equal(config.defaults.theme, 'dark')
  assert.equal(config.defaults.width, 720)
  assert.equal(config.defaults.accent, 'purple')
  assert.equal(config.defaults.locale, 'ru')
  assert.equal(config.defaults.windowRadius, 20)
  assert.equal(config.defaults.rtl, true)
  assert.equal(config.defaults.reducedMotion, true)
  assert.equal(config.defaults.widthTypo, undefined)
  assert.equal(config.features.zoom, false)
  assert.equal(config.features.windowRadius, false)
  assert.equal(config.features.orientation, false)
  assert.equal(config.features.rtl, false)
  assert.equal(config.features.reducedMotion, false)
  assert.equal('bogus' in config.features, false)
  assert.equal(config.pseudoLocale, true)
  assert.equal(normalizeShellConfig({ defaults: { width: 10 } }).defaults.width, WIDTH_MIN)
  assert.equal(normalizeShellConfig({ defaults: { theme: 'neon' } }).defaults.theme, 'system')
  assert.equal(normalizeShellConfig({ pseudoLocale: 'yes' }).pseudoLocale, false)
})

test('resolveThemeTokens merges light and dark tokens with the theme prefix', () => {
  const tokens = resolveThemeTokens(
    {
      light: { '--theme-primary': '#f00', accentSoft: '#0f0' },
      dark: { '--theme-primary': '#0ff' },
    },
    'dark'
  )
  assert.deepEqual(tokens, { '--theme-primary': '#0ff', '--theme-accentSoft': '#0f0' })
  assert.deepEqual(resolveThemeTokens({ light: { '--x': '#111' } }, 'light'), { '--x': '#111' })
  assert.deepEqual(resolveThemeTokens({ light: { '--x': 4 } }, 'light'), {})
})

test('resolveAccents adds valid custom accents and keeps first duplicate', () => {
  const custom = resolveAccents([
    { id: 'brand', label: 'Brand', color: '#123456', light: '#123456', dark: '#abcdef' },
    { id: 'plain', color: '#111111' },
    { id: 'bad id', color: '#222222' },
    { id: 'brand', label: 'Again', color: '#333333' },
    { id: 'blue', label: 'Blue duplicate', color: '#000000' },
  ])
  assert.equal(custom.length, ACCENTS.length + 2)
  const brand = custom.find((accent) => accent.id === 'brand')
  assert.deepEqual(brand, {
    id: 'brand',
    label: 'Brand',
    color: '#123456',
    light: '#123456',
    dark: '#abcdef',
  })
  const plain = custom.find((accent) => accent.id === 'plain')
  assert.equal(plain.label, 'plain')
  assert.equal(plain.light, '#111111')
  assert.equal(custom.filter((accent) => accent.id === 'blue').length, 1)
})

test('resolveViewportPresets validates custom widths and heights with standard fallbacks', () => {
  const custom = resolveViewportPresets({
    widths: [
      { id: 'phone', label: 'Phone', value: 390 },
      { id: 'bad', value: -1 },
    ],
    heights: [{ id: 'fit', value: 'fit' }],
  })
  assert.deepEqual(custom.widths, [{ id: 'phone', label: 'Phone', value: 390 }])
  assert.deepEqual(custom.heights, [{ id: 'fit', label: 'fit', value: 'fit' }])
  const fallback = resolveViewportPresets({ widths: [], heights: [] })
  assert.deepEqual(fallback.widths, WIDTH_PRESETS)
  assert.deepEqual(fallback.heights, HEIGHT_PRESETS)
})
