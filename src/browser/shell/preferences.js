/**
 * Pure preference model for the preview shell.
 *
 * Everything here is DOM-free so the sandbox can be unit-tested in Node while
 * the shell stays a thin React layer over these helpers. Copy the preview
 * folder to another Hermes plugin and adjust `preview/config.json` and
 * `preview/main.js`; these preferences stay the same.
 */

export const PREFS_VERSION = 3

export const ACCENTS = [
  { id: 'blue', label: 'Blue', color: '#0000f2', light: '#0000f2', dark: '#6b8cff' },
  { id: 'purple', label: 'Purple', color: '#6d28d9', light: '#6d28d9', dark: '#a78bfa' },
  { id: 'pink', label: 'Pink', color: '#b0124f', light: '#b0124f', dark: '#f472b6' },
  { id: 'red', label: 'Red', color: '#c40d0d', light: '#c40d0d', dark: '#ff6b6b' },
  { id: 'orange', label: 'Orange', color: '#a33f00', light: '#a33f00', dark: '#fb923c' },
  { id: 'yellow', label: 'Yellow', color: '#f2f200', light: '#847200', dark: '#fde047' },
  { id: 'green', label: 'Green', color: '#00f279', light: '#007a42', dark: '#4ade80' },
  { id: 'cyan', label: 'Cyan', color: '#00f2f2', light: '#006d6d', dark: '#22d3ee' },
]

export const TEXT_SIZE_PRESETS = [90, 100, 110, 125, 150, 175]

export const DEFAULT_PREFS = Object.freeze({
  theme: 'system',
  accent: 'blue',
  textSize: 100,
  width: 'full',
  height: 'fit',
  zoom: 1,
  background: 'plain',
  frame: true,
  windowRadius: 15,
  rtl: false,
  reducedMotion: false,
  locale: 'en',
  view: 'page',
  section: 'general',
  params: {},
  sidebar: true,
  controls: true,
  sidebarWidth: 236,
  controlsWidth: 292,
})

export const THEMES = ['light', 'dark', 'system']
export const BACKGROUNDS = ['plain', 'dots', 'grid']

export const WIDTH_MIN = 280
export const WIDTH_MAX = 2400
export const HEIGHT_MIN = 320
export const HEIGHT_MAX = 1600
export const ZOOM_MIN = 0.5
export const ZOOM_MAX = 2
export const WINDOW_RADIUS_MIN = 0
export const WINDOW_RADIUS_MAX = 32
export const WIDTH_STEP = 20
export const SIDEBAR_WIDTH_MIN = 180
export const SIDEBAR_WIDTH_MAX = 420
export const CONTROLS_WIDTH_MIN = 220
export const CONTROLS_WIDTH_MAX = 560
export const PANEL_RESIZE_STEP = 10

export const WIDTH_PRESETS = [
  { id: '340', label: 'Narrow', value: 340, hint: 'Side panel' },
  { id: '480', label: 'Compact', value: 480, hint: 'Small window' },
  { id: '720', label: 'Tablet', value: 720, hint: 'Half screen' },
  { id: '1024', label: 'Laptop', value: 1024, hint: 'Desktop pane' },
  { id: '1280', label: 'Wide', value: 1280, hint: 'Large pane' },
  { id: 'full', label: 'Fit', value: 'full', hint: 'Fill the canvas' },
]

export const HEIGHT_PRESETS = [
  { id: 'fit', label: 'Fit canvas', value: 'fit' },
  { id: '480', label: '480 px', value: 480 },
  { id: '600', label: '600 px', value: 600 },
  { id: '720', label: '720 px', value: 720 },
  { id: '820', label: '820 px', value: 820 },
]

export const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2]

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function normalizeBool(value, fallback) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase()
    if (['1', 'true', 'yes', 'on'].includes(text)) return true
    if (['0', 'false', 'no', 'off'].includes(text)) return false
  }
  return fallback
}

function normalizeString(value, fallback) {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  return trimmed || fallback
}

export function clampWidth(value, max = WIDTH_MAX) {
  const upper = Math.max(WIDTH_MIN, max)
  return clampNumber(Math.round(Number(value)), WIDTH_MIN, upper)
}

export function clampHeight(value, max = HEIGHT_MAX) {
  const upper = Math.max(HEIGHT_MIN, max)
  return clampNumber(Math.round(Number(value)), HEIGHT_MIN, upper)
}

export function clampWindowRadius(value, fallback = DEFAULT_PREFS.windowRadius) {
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return clampNumber(Math.round(number), WINDOW_RADIUS_MIN, WINDOW_RADIUS_MAX)
}

export function clampSidebarWidth(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return DEFAULT_PREFS.sidebarWidth
  return clampNumber(Math.round(number), SIDEBAR_WIDTH_MIN, SIDEBAR_WIDTH_MAX)
}

export function clampControlsWidth(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return DEFAULT_PREFS.controlsWidth
  return clampNumber(Math.round(number), CONTROLS_WIDTH_MIN, CONTROLS_WIDTH_MAX)
}

function normalizePanelWidth(value, fallback, clampFn) {
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return fallback
  return clampFn(number)
}

/**
 * Resolve the next logical viewport size while dragging a resize handle.
 * `delta` is the pointer movement in logical (unzoomed) canvas pixels.
 */
export function applyDragResize(kind, start, delta, maxWidth = WIDTH_MAX) {
  const dx = Number(delta?.dx) || 0
  const dy = Number(delta?.dy) || 0
  if (kind === 'left' || kind === 'right') {
    const widthDelta = (kind === 'right' ? dx : -dx) * 2
    return { width: clampWidth(start.width + widthDelta, maxWidth), height: start.height }
  }
  if (kind === 'bottom') {
    return { width: start.width, height: clampHeight(start.height + dy) }
  }
  return {
    width: clampWidth(start.width + dx * 2, maxWidth),
    height: clampHeight(start.height + dy),
  }
}

/**
 * Rotate the preview viewport by swapping width and height while preserving
 * the canvas-filling sentinels (`full` width / `fit` height).
 */
export function swapViewportOrientation({ width, height } = {}) {
  const currentWidth = normalizeWidth(width)
  const currentHeight = normalizeHeight(height)
  return {
    width: currentHeight === 'fit' ? 'full' : clampWidth(currentHeight),
    height: currentWidth === 'full' ? 'fit' : clampHeight(currentWidth),
  }
}

export function normalizeAccent(value, fallback = DEFAULT_PREFS.accent, accents = ACCENTS) {
  if (typeof value !== 'string') return fallback
  const id = value.trim().toLowerCase()
  const list = Array.isArray(accents) && accents.length ? accents : ACCENTS
  return list.some((accent) => accent.id === id) ? id : fallback
}

export function accentById(id, accents = ACCENTS) {
  const list = Array.isArray(accents) && accents.length ? accents : ACCENTS
  const normalized = normalizeAccent(id, list[0].id, list)
  return list.find((accent) => accent.id === normalized) || list[0]
}

export function accentColorFor(id, theme = 'light', accents = ACCENTS) {
  const accent = accentById(id, accents)
  return theme === 'dark' ? accent.dark : accent.light
}

export function normalizeTextSize(value, fallback = DEFAULT_PREFS.textSize) {
  if (value === null || value === undefined || value === '') return fallback
  const raw = typeof value === 'string' ? value.trim().replace(/%$/, '') : value
  const number = Number(raw)
  if (!Number.isFinite(number)) return fallback
  const rounded = Math.round(number)
  return TEXT_SIZE_PRESETS.includes(rounded) ? rounded : fallback
}

export function normalizeWidth(value, fallback = DEFAULT_PREFS.width) {
  if (value === 'full') return 'full'
  if (typeof value === 'string' && value.trim().toLowerCase() === 'full') return 'full'
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return fallback
  return clampWidth(number)
}

export function normalizeHeight(value, fallback = DEFAULT_PREFS.height) {
  if (value === 'fit') return 'fit'
  if (typeof value === 'string' && value.trim().toLowerCase() === 'fit') return 'fit'
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return fallback
  return clampHeight(number)
}

export function normalizeZoom(value, fallback = DEFAULT_PREFS.zoom) {
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return fallback
  return Math.round(clampNumber(number, ZOOM_MIN, ZOOM_MAX) * 100) / 100
}

export function migrateStoredPrefs(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const next = { ...raw }
  // Older sandboxes saved the default 'light' theme as if it were a choice; drop it so
  // first-run after the upgrade follows the system preference instead.
  if (next.prefsVersion === undefined) delete next.theme
  // Version 2 stored the old 12px window-radius default; let it pick up the new 15px default.
  if (next.prefsVersion === 2 && next.windowRadius === 12) delete next.windowRadius
  return next
}

export function normalizeParams(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  for (const key of Object.keys(raw)) {
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(key)) continue
    const value = raw[key]
    if (value === null || value === undefined || value === '') continue
    if (typeof value === 'object' || typeof value === 'function') continue
    out[key] = String(value)
  }
  return out
}

export function normalizePrefs(raw = {}, base = DEFAULT_PREFS) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const background = source.background ?? source.bg
  const accents = Array.isArray(base.accents) && base.accents.length ? base.accents : ACCENTS
  return {
    theme: THEMES.includes(source.theme) ? source.theme : base.theme,
    accent: normalizeAccent(source.accent, base.accent, accents),
    textSize: normalizeTextSize(source.textSize, base.textSize),
    width: normalizeWidth(source.width, base.width),
    height: normalizeHeight(source.height, base.height),
    zoom: normalizeZoom(source.zoom, base.zoom),
    background: BACKGROUNDS.includes(background) ? background : base.background,
    frame: normalizeBool(source.frame, base.frame),
    windowRadius: clampWindowRadius(source.windowRadius, base.windowRadius),
    rtl: normalizeBool(source.rtl, base.rtl),
    reducedMotion: normalizeBool(source.reducedMotion, base.reducedMotion),
    locale: normalizeString(source.locale, base.locale),
    view: normalizeString(source.view, base.view),
    section: normalizeString(source.section, base.section),
    params: normalizeParams(source.params !== undefined ? source.params : base.params),
    sidebar: normalizeBool(source.sidebar, base.sidebar),
    controls: normalizeBool(source.controls, base.controls),
    sidebarWidth: normalizePanelWidth(source.sidebarWidth, base.sidebarWidth, clampSidebarWidth),
    controlsWidth: normalizePanelWidth(
      source.controlsWidth,
      base.controlsWidth,
      clampControlsWidth
    ),
  }
}

const BOOLEAN_KEYS = ['frame', 'sidebar', 'controls', 'rtl', 'reducedMotion']

export function prefsFromQuery(search) {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''))
  const out = {}
  if (params.has('theme')) {
    const value = params.get('theme')
    if (THEMES.includes(value)) out.theme = value
  }
  if (params.has('width')) {
    const value = params.get('width')
    if (value === 'full') out.width = 'full'
    else {
      const number = Number(value)
      if (value !== '' && Number.isFinite(number) && number > 0) out.width = clampWidth(number)
    }
  }
  if (params.has('height')) {
    const value = params.get('height')
    if (value === 'fit') out.height = 'fit'
    else {
      const number = Number(value)
      if (value !== '' && Number.isFinite(number) && number > 0) out.height = clampHeight(number)
    }
  }
  if (params.has('zoom')) {
    const value = params.get('zoom')
    const number = Number(value)
    if (value !== '' && Number.isFinite(number) && number > 0) out.zoom = normalizeZoom(number)
  }
  if (params.has('background') || params.has('bg')) {
    const value = params.get('background') ?? params.get('bg')
    if (BACKGROUNDS.includes(value)) out.background = value
  }
  if (params.has('accent')) {
    const accent = normalizeAccent(params.get('accent'), null)
    if (accent !== null) out.accent = accent
  }
  if (params.has('textSize')) {
    const textSize = normalizeTextSize(params.get('textSize'), null)
    if (textSize !== null) out.textSize = textSize
  }
  if (params.has('windowRadius')) {
    const raw = params.get('windowRadius')
    const number = Number(raw)
    if (raw !== '' && Number.isFinite(number)) out.windowRadius = clampWindowRadius(number)
  }
  if (params.has('locale')) {
    const value = (params.get('locale') || '').trim()
    if (value) out.locale = value
  }
  if (params.has('sidebarWidth')) {
    const raw = params.get('sidebarWidth')
    const number = Number(raw)
    if (raw !== '' && Number.isFinite(number) && number > 0) {
      out.sidebarWidth = clampSidebarWidth(number)
    }
  }
  if (params.has('controlsWidth')) {
    const raw = params.get('controlsWidth')
    const number = Number(raw)
    if (raw !== '' && Number.isFinite(number) && number > 0) {
      out.controlsWidth = clampControlsWidth(number)
    }
  }
  if (params.has('view')) {
    const value = (params.get('view') || '').trim()
    if (value) out.view = value
  }
  if (params.has('section')) {
    const value = (params.get('section') || '').trim()
    if (value) out.section = value
  }
  const routeParams = {}
  for (const [key, value] of params.entries()) {
    if (!key.startsWith('p_')) continue
    const name = key.slice(2)
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name) || !value) continue
    routeParams[name] = value
  }
  if (Object.keys(routeParams).length) out.params = routeParams
  for (const key of BOOLEAN_KEYS) {
    if (!params.has(key)) continue
    const value = params.get(key)
    if (value !== null && value !== '') out[key] = normalizeBool(value, undefined)
    if (out[key] === undefined) delete out[key]
  }
  return out
}

export function queryFromPrefs(prefs, base = DEFAULT_PREFS) {
  const normalized = normalizePrefs(prefs, base)
  const params = new URLSearchParams()
  if (normalized.view !== base.view) params.set('view', normalized.view)
  if (normalized.section !== base.section) params.set('section', normalized.section)
  const baseParams = normalizeParams(base.params)
  for (const key of Object.keys(normalized.params).sort()) {
    if (normalized.params[key] === baseParams[key]) continue
    params.set(`p_${key}`, normalized.params[key])
  }
  if (normalized.locale !== base.locale) params.set('locale', normalized.locale)
  if (normalized.theme !== base.theme) params.set('theme', normalized.theme)
  if (normalized.accent !== base.accent) params.set('accent', normalized.accent)
  if (normalized.textSize !== base.textSize) {
    params.set('textSize', String(normalized.textSize))
  }
  if (normalized.width !== base.width) params.set('width', String(normalized.width))
  if (normalized.height !== base.height) params.set('height', String(normalized.height))
  if (normalized.zoom !== base.zoom) params.set('zoom', String(normalized.zoom))
  if (normalized.background !== base.background) params.set('background', normalized.background)
  if (normalized.frame !== base.frame) params.set('frame', normalized.frame ? '1' : '0')
  if (normalized.windowRadius !== base.windowRadius) {
    params.set('windowRadius', String(normalized.windowRadius))
  }
  if (normalized.sidebar !== base.sidebar) params.set('sidebar', normalized.sidebar ? '1' : '0')
  if (normalized.controls !== base.controls) params.set('controls', normalized.controls ? '1' : '0')
  if (normalized.sidebarWidth !== base.sidebarWidth) {
    params.set('sidebarWidth', String(normalized.sidebarWidth))
  }
  if (normalized.controlsWidth !== base.controlsWidth) {
    params.set('controlsWidth', String(normalized.controlsWidth))
  }
  if (normalized.rtl !== base.rtl) params.set('rtl', normalized.rtl ? '1' : '0')
  if (normalized.reducedMotion !== base.reducedMotion) {
    params.set('reducedMotion', normalized.reducedMotion ? '1' : '0')
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

export function nextWidthPreset(current, direction, presets = WIDTH_PRESETS) {
  const list = Array.isArray(presets) && presets.length ? presets : WIDTH_PRESETS
  const values = list.map((preset) => preset.value)
  const numeric = current === 'full' ? Infinity : Number(current)
  if (direction > 0) {
    for (const value of values) {
      if (value !== 'full' && value > numeric) return value
    }
    return 'full'
  }
  if (current === 'full') {
    const numbers = values.filter((value) => typeof value === 'number')
    return numbers.length ? numbers[numbers.length - 1] : 1280
  }
  const numbers = values.filter((value) => typeof value === 'number')
  for (let index = numbers.length - 1; index >= 0; index -= 1) {
    if (numbers[index] < numeric) return numbers[index]
  }
  return numbers[0] || 1280
}

export function stepZoom(current, direction) {
  const value = normalizeZoom(current)
  if (direction > 0) {
    return ZOOM_STEPS.find((step) => step > value + 0.0001) ?? ZOOM_MAX
  }
  const descending = [...ZOOM_STEPS].reverse()
  return descending.find((step) => step < value - 0.0001) ?? ZOOM_MIN
}

export function zoomLabel(zoom) {
  return `${Math.round(normalizeZoom(zoom) * 100)}%`
}
