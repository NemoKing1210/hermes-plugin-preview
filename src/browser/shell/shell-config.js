import { isValidControlId } from '../core/controls.js'
import {
  ACCENTS,
  DEFAULT_PREFS,
  HEIGHT_PRESETS,
  WIDTH_PRESETS,
  normalizePrefs,
} from './preferences.js'

export const FEATURE_KEYS = Object.freeze([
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
])

export const DEFAULT_FEATURES = Object.freeze(
  Object.fromEntries(FEATURE_KEYS.map((key) => [key, true]))
)

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeAccentEntry(raw) {
  if (!isPlainObject(raw) || typeof raw.id !== 'string' || !isValidControlId(raw.id)) return null
  const color = typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim() : null
  const light = typeof raw.light === 'string' && raw.light.trim() ? raw.light.trim() : color
  const dark = typeof raw.dark === 'string' && raw.dark.trim() ? raw.dark.trim() : color || light
  if (!light || !dark) return null
  return {
    id: raw.id,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : raw.id,
    color: color || light,
    light,
    dark,
  }
}

function normalizeAccentList(raw) {
  if (!Array.isArray(raw)) return []
  const seen = new Set(ACCENTS.map((accent) => accent.id))
  const out = []
  for (const item of raw) {
    const accent = normalizeAccentEntry(item)
    if (!accent || seen.has(accent.id)) continue
    seen.add(accent.id)
    out.push(Object.freeze(accent))
  }
  return out
}

export function resolveAccents(custom) {
  const extras = Array.isArray(custom) ? custom : []
  const list = normalizeAccentList(extras)
  return [...ACCENTS, ...list].map((accent) => ({ ...accent }))
}

function normalizeTokenMap(raw) {
  if (!isPlainObject(raw)) return {}
  const out = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string' || !value.trim()) continue
    const name = key.startsWith('--') ? key : `--theme-${key}`
    out[name] = value
  }
  return out
}

export function resolveThemeTokens(theme, resolvedTheme = 'light') {
  const source = isPlainObject(theme) ? theme : {}
  const light = normalizeTokenMap(source.light)
  const dark = normalizeTokenMap(source.dark)
  if (resolvedTheme === 'dark') return { ...light, ...dark }
  return { ...light }
}

export function resolveViewportPresets(viewports) {
  const source = isPlainObject(viewports) ? viewports : {}
  const normalizeList = (raw, standard, { allowFit }) => {
    if (!Array.isArray(raw)) return standard
    const out = []
    const seen = new Set()
    for (const item of raw) {
      if (!isPlainObject(item)) continue
      if (typeof item.id !== 'string' || !isValidControlId(item.id) || seen.has(item.id)) continue
      const value = item.value
      const validValue =
        (allowFit && value === 'fit') ||
        (typeof value === 'number' && Number.isFinite(value) && value > 0) ||
        (allowFit && value === 'full')
      if (!validValue) continue
      seen.add(item.id)
      const preset = {
        id: item.id,
        label:
          typeof item.label === 'string' && item.label.trim() ? item.label.trim() : String(value),
        value,
      }
      if (typeof item.hint === 'string' && item.hint.trim()) preset.hint = item.hint.trim()
      out.push(preset)
    }
    return out.length ? out : standard
  }
  return {
    widths: normalizeList(source.widths, WIDTH_PRESETS, { allowFit: false }),
    heights: normalizeList(source.heights, HEIGHT_PRESETS, { allowFit: true }),
  }
}

function normalizeDefaults(raw, customAccents = []) {
  const source = isPlainObject(raw) ? raw : {}
  const filtered = {}
  for (const key of Object.keys(DEFAULT_PREFS)) {
    if (Object.prototype.hasOwnProperty.call(source, key)) filtered[key] = source[key]
  }
  return normalizePrefs(filtered, { ...DEFAULT_PREFS, accents: resolveAccents(customAccents) })
}

export function normalizeShellConfig(raw = {}) {
  const source = isPlainObject(raw) ? raw : {}
  const features = {}
  const rawFeatures = isPlainObject(source.features) ? source.features : {}
  for (const key of FEATURE_KEYS) {
    features[key] = typeof rawFeatures[key] === 'boolean' ? rawFeatures[key] : true
  }
  const rawTheme = isPlainObject(source.theme) ? source.theme : {}
  const accents = normalizeAccentList(rawTheme.accents)
  const theme = {
    light: normalizeTokenMap(rawTheme.light),
    dark: normalizeTokenMap(rawTheme.dark),
    accents,
  }
  return {
    defaults: normalizeDefaults(source.defaults, accents),
    features,
    theme,
    viewports: resolveViewportPresets(source.viewports),
    pseudoLocale: source.pseudoLocale === true,
  }
}
