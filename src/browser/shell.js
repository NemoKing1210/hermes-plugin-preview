import { useEffect, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { host, icons, Tip, useValue } from './sdk.js'
import { $locale, $toasts } from './state.js'
import {
  DEFAULT_PREFS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  HEIGHT_PRESETS,
  PREFS_VERSION,
  WIDTH_MAX,
  WIDTH_MIN,
  WIDTH_PRESETS,
  WIDTH_STEP,
  clampHeight,
  clampWidth,
  migrateStoredPrefs,
  nextWidthPreset,
  normalizePrefs,
  prefsFromQuery,
  queryFromPrefs,
  stepZoom,
  zoomLabel,
} from './preferences.js'

const MOBILE_BREAKPOINT = 1020
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT}px)`

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: icons.Sun },
  { value: 'dark', label: 'Dark', icon: icons.Moon },
  { value: 'system', label: 'Auto', icon: icons.Monitor },
]

const BACKGROUND_OPTIONS = [
  { value: 'plain', label: 'Plain' },
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
]

const HEIGHT_OPTIONS = HEIGHT_PRESETS.map((preset) => ({
  value: preset.value,
  label: preset.value === 'fit' ? 'Fit' : String(preset.value),
}))

const SHORTCUTS = [
  { keys: ['B'], label: 'Toggle sidebar' },
  { keys: ['C'], label: 'Toggle controls panel' },
  { keys: ['[', ']'], label: 'Previous / next width preset' },
  { keys: ['−', '+'], label: 'Decrease / increase width by 20 px' },
  { keys: ['T'], label: 'Toggle light and dark theme' },
  { keys: ['F'], label: 'Toggle focus mode' },
  { keys: ['?'], label: 'Show keyboard shortcuts' },
  { keys: ['Esc'], label: 'Close dialog or exit focus mode' },
]

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia(query).matches
  })
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const media = window.matchMedia(query)
    const onChange = () => setMatches(media.matches)
    onChange()
    if (media.addEventListener) media.addEventListener('change', onChange)
    else if (media.addListener) media.addListener(onChange)
    return () => {
      if (media.removeEventListener) media.removeEventListener('change', onChange)
      else if (media.removeListener) media.removeListener(onChange)
    }
  }, [query])
  return matches
}

function readStoredPrefs(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function itemMatches(item, view, section) {
  if (!item || item.view !== view) return false
  if (item.view !== 'settings') return true
  return !item.section || item.section === section
}

function loadInitialPrefs(storageKey, navigation, locales) {
  const stored = migrateStoredPrefs(readStoredPrefs(storageKey))
  const query = prefsFromQuery(typeof window !== 'undefined' ? window.location.search : '')
  const merged = normalizePrefs({ ...stored, ...query })
  if (locales.length && !locales.some(([id]) => id === merged.locale)) merged.locale = locales[0][0]
  const items = navigation.flatMap((group) => group.items || [])
  if (items.length && !items.some((item) => itemMatches(item, merged.view, merged.section))) {
    merged.view = items[0].view
    merged.section = items[0].section || 'general'
  }
  if (typeof window !== 'undefined' && window.innerWidth < MOBILE_BREAKPOINT) {
    const has = (source, key) => Object.prototype.hasOwnProperty.call(source, key)
    if (!has(stored, 'sidebar') && !has(query, 'sidebar')) merged.sidebar = false
    if (!has(stored, 'controls') && !has(query, 'controls')) merged.controls = false
  }
  return merged
}

function findActive(navigation, view, section) {
  for (const group of navigation) {
    for (const item of group.items || []) {
      if (itemMatches(item, view, section)) return { group, item }
    }
  }
  return null
}

function presetIcon(preset) {
  if (preset.value === 'full') return icons.Maximize
  if (preset.value <= 480) return icons.Smartphone
  if (preset.value <= 720) return icons.Tablet
  return icons.Monitor
}

async function writeClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the fallback path
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

function IconButton({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
  className,
  placement = 'bottom-end',
  size = 15,
}) {
  const button = jsx('button', {
    'aria-label': label,
    'aria-pressed': active === undefined ? undefined : Boolean(active),
    className: `pv-iconbtn${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`,
    disabled,
    onClick,
    type: 'button',
    children: jsx(Icon, { size }),
  })
  return label ? jsx(Tip, { label, placement, children: button }) : button
}

function Segmented({ options, value, onChange, label, compact = false }) {
  return jsx('div', {
    'aria-label': label,
    className: `pv-seg${compact ? ' pv-seg--compact' : ''}`,
    role: 'group',
    children: options.map((option) => {
      const active = option.value === value
      const Icon = option.icon
      return jsxs(
        'button',
        {
          'aria-pressed': active,
          className: `pv-seg__item${active ? ' is-active' : ''}`,
          onClick: () => onChange(option.value),
          type: 'button',
          children: [
            Icon ? jsx(Icon, { size: 12 }) : null,
            option.label ? jsx('span', { children: option.label }) : null,
          ].filter(Boolean),
        },
        String(option.value)
      )
    }),
  })
}

function SelectControl({ label, value, options, onChange, disabled = false }) {
  return jsxs('label', {
    className: 'pv-field',
    children: [
      jsx('span', { className: 'pv-field__label', children: label }),
      jsxs('span', {
        className: 'pv-select-shell',
        children: [
          jsx('select', {
            'aria-label': label,
            disabled,
            onChange: (event) => onChange(event.target.value),
            value,
            children: options.map((option) =>
              jsx('option', { value: option.value, children: option.label }, option.value)
            ),
          }),
          jsx('span', {
            className: 'pv-select-shell__chevron',
            children: jsx(icons.ChevronDown, { size: 13 }),
          }),
        ],
      }),
    ],
  })
}

function NumberInput({ value, min, max, suffix, ariaLabel, onCommit }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => {
    setDraft(String(value))
  }, [value])
  const commit = () => {
    const next = Number(draft)
    if (draft.trim() === '' || !Number.isFinite(next)) {
      setDraft(String(value))
      return
    }
    onCommit(next)
    if (String(next) === String(value)) setDraft(String(value))
  }
  return jsxs('span', {
    className: 'pv-number',
    children: [
      jsx('input', {
        'aria-label': ariaLabel,
        className: 'pv-number__input',
        inputMode: 'numeric',
        max,
        min,
        onBlur: commit,
        onChange: (event) => setDraft(event.target.value),
        onKeyDown: (event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          }
          if (event.key === 'Escape') {
            setDraft(String(value))
            event.currentTarget.blur()
          }
        },
        type: 'number',
        value: draft,
      }),
      suffix ? jsx('span', { className: 'pv-number__suffix', children: suffix }) : null,
    ].filter(Boolean),
  })
}

function Toggle({ checked, onChange, label }) {
  return jsx('button', {
    'aria-checked': Boolean(checked),
    'aria-label': label,
    className: `pv-toggle${checked ? ' is-checked' : ''}`,
    onClick: () => onChange(!checked),
    role: 'switch',
    type: 'button',
    children: jsx('span', { className: 'pv-toggle__knob' }),
  })
}

function ShortcutsDialog({ onClose }) {
  return jsx('div', {
    className: 'pv-modal-backdrop',
    onMouseDown: (event) => {
      if (event.target === event.currentTarget) onClose()
    },
    children: jsxs('div', {
      'aria-label': 'Keyboard shortcuts',
      'aria-modal': 'true',
      className: 'pv-modal',
      role: 'dialog',
      children: [
        jsxs('div', {
          className: 'pv-modal__head',
          children: [
            jsx('h2', { className: 'pv-modal__title', children: 'Keyboard shortcuts' }),
            jsx(IconButton, {
              icon: icons.X,
              label: 'Close shortcuts',
              onClick: onClose,
              placement: 'top',
              size: 13,
            }),
          ],
        }),
        jsx('ul', {
          className: 'pv-shortcut-list',
          children: SHORTCUTS.map((entry) =>
            jsxs(
              'li',
              {
                className: 'pv-shortcut',
                children: [
                  jsx('span', { children: entry.label }),
                  jsx('span', {
                    className: 'pv-shortcut__keys',
                    children: entry.keys.map((key) =>
                      jsx('kbd', { className: 'pv-kbd', children: key }, key)
                    ),
                  }),
                ],
              },
              entry.label
            )
          ),
        }),
      ],
    }),
  })
}

export function PreviewShell({
  config,
  navigation = [],
  locales = [],
  scenarios = [],
  scenario = '',
  scenarioBusy = false,
  onScenarioChange,
  onResetScenario,
  onLocaleChange,
  renderStory,
}) {
  const [prefs, setPrefs] = useState(() => loadInitialPrefs(config.storageKey, navigation, locales))
  const [zen, setZen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [resizing, setResizing] = useState(false)
  const [stageSize, setStageSize] = useState({ width: 1280, height: 820 })
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const dragCleanupRef = useRef(null)
  const onLocaleChangeRef = useRef(onLocaleChange)
  onLocaleChangeRef.current = onLocaleChange
  const mobile = useMediaQuery(MOBILE_QUERY)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const toasts = useValue($toasts)

  const setPref = (patch) => {
    setPrefs((current) => normalizePrefs({ ...current, ...patch }))
  }

  const resolvedTheme = prefs.theme === 'system' ? (systemDark ? 'dark' : 'light') : prefs.theme

  useEffect(() => {
    document.title = `${config.title} · ${config.subtitle}`
  }, [config.title, config.subtitle])

  useEffect(() => {
    try {
      localStorage.setItem(
        config.storageKey,
        JSON.stringify({ ...prefs, prefsVersion: PREFS_VERSION })
      )
    } catch {
      // localStorage may be unavailable; the sandbox still works
    }
    const query = queryFromPrefs(prefs)
    const next = `${window.location.pathname}${query}${window.location.hash}`
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next !== current) window.history.replaceState(null, '', next)
  }, [prefs, config.storageKey])

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    document.documentElement.dataset.themePref = prefs.theme
  }, [resolvedTheme, prefs.theme])

  useEffect(() => {
    $locale.set(prefs.locale)
  }, [prefs.locale])

  useEffect(() => {
    if (onLocaleChangeRef.current) onLocaleChangeRef.current(prefs.locale)
  }, [prefs.locale])

  useEffect(() => {
    const node = stageRef.current
    if (!node) return undefined
    const measure = () => {
      const canvas = canvasRef.current
      const style = window.getComputedStyle(canvas || node)
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
      const width = Math.max(WIDTH_MIN, Math.floor(node.clientWidth - padX))
      const height = Math.max(HEIGHT_MIN, Math.floor(node.clientHeight - padY))
      setStageSize((current) =>
        current.width === width && current.height === height ? current : { width, height }
      )
    }
    measure()
    let observer
    if (typeof window.ResizeObserver === 'function') {
      observer = new window.ResizeObserver(measure)
      observer.observe(node)
    }
    window.addEventListener('resize', measure)
    return () => {
      if (observer) observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  useEffect(
    () => () => {
      if (dragCleanupRef.current) dragCleanupRef.current()
    },
    []
  )

  const fitWidth = Math.max(WIDTH_MIN, Math.round(stageSize.width / prefs.zoom))
  const fitHeight = Math.max(HEIGHT_MIN, Math.round(stageSize.height / prefs.zoom))
  const logicalWidth = prefs.width === 'full' ? fitWidth : prefs.width
  const logicalHeight = prefs.height === 'fit' ? fitHeight : prefs.height
  const slotWidth = Math.max(1, Math.round(logicalWidth * prefs.zoom))
  const slotHeight = Math.max(1, Math.round(logicalHeight * prefs.zoom))

  const activeEntry = findActive(navigation, prefs.view, prefs.section)
  const activeScenario = scenarios.find((entry) => entry.id === scenario)

  const selectStory = (item) => {
    setPrefs((current) =>
      normalizePrefs({
        ...current,
        view: item.view,
        section: item.section || 'general',
        ...(mobile ? { sidebar: false } : {}),
      })
    )
  }

  const toggleSidebar = () => {
    setPrefs((current) =>
      normalizePrefs({
        ...current,
        sidebar: !current.sidebar,
        ...(mobile && !current.sidebar ? { controls: false } : {}),
      })
    )
  }

  const toggleControls = () => {
    setPrefs((current) =>
      normalizePrefs({
        ...current,
        controls: !current.controls,
        ...(mobile && !current.controls ? { sidebar: false } : {}),
      })
    )
  }

  const toggleTheme = () => {
    setPref({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })
  }

  const adjustWidth = (delta) => {
    const current = prefs.width === 'full' ? logicalWidth : prefs.width
    setPref({ width: clampWidth(current + delta) })
  }

  const resetPrefs = () => {
    setPrefs((current) =>
      normalizePrefs({
        ...DEFAULT_PREFS,
        locale: current.locale,
        view: current.view,
        section: current.section,
        sidebar: mobile ? current.sidebar : DEFAULT_PREFS.sidebar,
        controls: mobile ? current.controls : DEFAULT_PREFS.controls,
      })
    )
  }

  const copyLink = async () => {
    const ok = await writeClipboard(window.location.href)
    host.notify({
      kind: ok ? 'info' : 'error',
      message: ok ? 'Preview link copied to clipboard' : 'Could not copy preview link',
    })
  }

  const beginResize = (kind) => (event) => {
    if (event.button !== undefined && event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (dragCleanupRef.current) dragCleanupRef.current()
    const startX = event.clientX
    const startY = event.clientY
    const startWidth = logicalWidth
    const startHeight = logicalHeight
    const zoom = prefs.zoom
    const maxWidth = Math.max(WIDTH_MIN, Math.round(stageSize.width / zoom))
    const target = event.currentTarget
    try {
      if (target.setPointerCapture) target.setPointerCapture(event.pointerId)
    } catch {
      // pointer capture is best-effort
    }
    const body = document.body
    const previousCursor = body.style.cursor
    const previousUserSelect = body.style.userSelect
    body.style.cursor =
      kind === 'bottom' ? 'ns-resize' : kind === 'corner' ? 'nwse-resize' : 'ew-resize'
    body.style.userSelect = 'none'
    body.classList.add('pv-is-resizing')
    setResizing(true)
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      try {
        if (target.releasePointerCapture) target.releasePointerCapture(event.pointerId)
      } catch {
        // pointer capture is best-effort
      }
      body.style.cursor = previousCursor
      body.style.userSelect = previousUserSelect
      body.classList.remove('pv-is-resizing')
      dragCleanupRef.current = null
    }
    const onMove = (moveEvent) => {
      const dx = (moveEvent.clientX - startX) / zoom
      const dy = (moveEvent.clientY - startY) / zoom
      if (kind === 'left' || kind === 'right') {
        const delta = (kind === 'right' ? dx : -dx) * 2
        setPrefs((current) =>
          normalizePrefs({ ...current, width: clampWidth(startWidth + delta, maxWidth) })
        )
      } else if (kind === 'bottom') {
        setPrefs((current) => normalizePrefs({ ...current, height: clampHeight(startHeight + dy) }))
      } else {
        const delta = dx * 2
        setPrefs((current) =>
          normalizePrefs({
            ...current,
            width: clampWidth(startWidth + delta, maxWidth),
            height: clampHeight(startHeight + dy),
          })
        )
      }
    }
    const onUp = () => {
      cleanup()
      setResizing(false)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    dragCleanupRef.current = cleanup
  }

  const handleResizeKey = (kind) => (event) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    if (kind === 'bottom') {
      if (event.key === 'ArrowUp') setPref({ height: clampHeight(logicalHeight - WIDTH_STEP) })
      if (event.key === 'ArrowDown') setPref({ height: clampHeight(logicalHeight + WIDTH_STEP) })
      return
    }
    if (event.key === 'ArrowLeft') setPref({ width: clampWidth(logicalWidth - WIDTH_STEP) })
    if (event.key === 'ArrowRight') setPref({ width: clampWidth(logicalWidth + WIDTH_STEP) })
    if (kind === 'corner') {
      if (event.key === 'ArrowUp') setPref({ height: clampHeight(logicalHeight - WIDTH_STEP) })
      if (event.key === 'ArrowDown') setPref({ height: clampHeight(logicalHeight + WIDTH_STEP) })
    }
  }

  const renderHandle = (kind, label, orientation) =>
    jsx('div', {
      'aria-label': label,
      'aria-orientation': orientation,
      'aria-valuenow': kind === 'bottom' ? logicalHeight : logicalWidth,
      className: `pv-resize pv-resize--${kind}`,
      onKeyDown: handleResizeKey(kind),
      onPointerDown: beginResize(kind),
      role: 'separator',
      tabIndex: 0,
    })

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      const tag = target && target.tagName ? target.tagName.toUpperCase() : ''
      if (
        target &&
        (target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')
      ) {
        return
      }
      const key = event.key
      if (key === 'Escape') {
        if (helpOpen) {
          setHelpOpen(false)
          event.preventDefault()
        } else if (zen) {
          setZen(false)
          event.preventDefault()
        } else if (mobile && (prefs.sidebar || prefs.controls)) {
          setPrefs((current) => normalizePrefs({ ...current, sidebar: false, controls: false }))
          event.preventDefault()
        }
        return
      }
      if (helpOpen) {
        if (key === '?') {
          setHelpOpen(false)
          event.preventDefault()
        }
        return
      }
      const handle = () => event.preventDefault()
      if (key === '?') {
        setHelpOpen(true)
        handle()
      } else if (key === 'b' || key === 'B') {
        toggleSidebar()
        handle()
      } else if (key === 'c' || key === 'C') {
        toggleControls()
        handle()
      } else if (key === 'f' || key === 'F') {
        setZen((current) => !current)
        handle()
      } else if (key === 't' || key === 'T') {
        toggleTheme()
        handle()
      } else if (key === '[') {
        setPref({ width: nextWidthPreset(prefs.width, -1) })
        handle()
      } else if (key === ']') {
        setPref({ width: nextWidthPreset(prefs.width, 1) })
        handle()
      } else if (key === '-' || key === '_') {
        adjustWidth(-WIDTH_STEP)
        handle()
      } else if (key === '=' || key === '+') {
        adjustWidth(WIDTH_STEP)
        handle()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const renderTopbar = () =>
    zen
      ? null
      : jsxs('header', {
          className: 'pv-topbar',
          children: [
            jsxs('div', {
              className: 'pv-topbar__left',
              children: [
                jsx(IconButton, {
                  icon: icons.PanelLeft,
                  label: prefs.sidebar ? 'Hide sidebar (B)' : 'Show sidebar (B)',
                  active: prefs.sidebar,
                  onClick: toggleSidebar,
                  placement: 'bottom',
                }),
                jsxs('div', {
                  className: 'pv-brand',
                  children: [
                    jsx('img', { alt: '', height: 22, src: config.icon, width: 22 }),
                    jsxs('div', {
                      className: 'pv-brand__text',
                      children: [
                        jsx('span', { className: 'pv-brand__title', children: config.title }),
                        jsx('span', { className: 'pv-brand__sub', children: config.subtitle }),
                      ],
                    }),
                    jsx('span', { className: 'pv-brand__badge', children: 'Sandbox' }),
                  ],
                }),
              ],
            }),
            jsxs('div', {
              className: 'pv-topbar__right',
              children: [
                jsx(IconButton, {
                  icon: resolvedTheme === 'dark' ? icons.Sun : icons.Moon,
                  label: `Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme (T)`,
                  onClick: toggleTheme,
                }),
                jsx(IconButton, {
                  icon: icons.Keyboard,
                  label: 'Keyboard shortcuts (?)',
                  onClick: () => setHelpOpen(true),
                }),
                jsx(IconButton, {
                  icon: icons.Maximize,
                  label: 'Focus mode (F)',
                  onClick: () => setZen(true),
                }),
                jsx(IconButton, {
                  icon: icons.PanelRight,
                  label: prefs.controls ? 'Hide controls (C)' : 'Show controls (C)',
                  active: prefs.controls,
                  onClick: toggleControls,
                }),
              ],
            }),
          ],
        })

  const renderSidebar = () => {
    const open = !zen && prefs.sidebar
    return jsxs('aside', {
      'aria-hidden': open ? undefined : true,
      'aria-label': 'Preview navigation',
      className: `pv-sidebar${open ? '' : ' is-closed'}`,
      children: [
        jsxs('div', {
          className: 'pv-panel__head',
          children: [
            jsx('span', { className: 'pv-panel__title', children: 'Explorer' }),
            jsx(IconButton, {
              icon: icons.X,
              label: 'Hide sidebar',
              onClick: () => setPref({ sidebar: false }),
              placement: 'bottom-end',
              size: 13,
            }),
          ],
        }),
        jsxs('div', {
          className: 'pv-sidebar__scroll',
          children: [
            ...navigation.map((group) =>
              jsxs(
                'section',
                {
                  className: 'pv-sidebar__group',
                  children: [
                    jsx('h3', { className: 'pv-group__title', children: group.label }),
                    jsx('div', {
                      className: `pv-group__items${group.nested ? ' pv-group__items--nested' : ''}`,
                      children: (group.items || []).map((item) => {
                        const active = Boolean(activeEntry && activeEntry.item.id === item.id)
                        const ItemIcon = item.icon
                        return jsxs(
                          'button',
                          {
                            'aria-current': active ? 'page' : undefined,
                            className: `pv-navitem${active ? ' is-active' : ''}`,
                            onClick: () => selectStory(item),
                            type: 'button',
                            children: [
                              ItemIcon
                                ? jsx('span', {
                                    className: 'pv-navitem__icon',
                                    children: jsx(ItemIcon, { size: 14 }),
                                  })
                                : null,
                              jsx('span', { className: 'pv-navitem__label', children: item.label }),
                            ].filter(Boolean),
                          },
                          item.id
                        )
                      }),
                    }),
                  ],
                },
                group.id
              )
            ),
            scenarios.length
              ? jsxs('section', {
                  className: 'pv-sidebar__group',
                  children: [
                    jsx('h3', { className: 'pv-group__title', children: 'Scenarios' }),
                    jsx('div', {
                      className: 'pv-scenarios',
                      children: scenarios.map((entry) =>
                        jsxs(
                          'button',
                          {
                            'aria-pressed': entry.id === scenario,
                            className: `pv-scenario${entry.id === scenario ? ' is-active' : ''}`,
                            disabled: scenarioBusy,
                            onClick: () => {
                              if (entry.id !== scenario) onScenarioChange?.(entry.id)
                            },
                            type: 'button',
                            children: [
                              jsxs('span', {
                                className: 'pv-scenario__head',
                                children: [
                                  jsx('span', { className: 'pv-scenario__dot' }),
                                  jsx('span', { children: entry.label }),
                                  entry.id === scenario && scenarioBusy
                                    ? jsx('span', { className: 'pv-spinner' })
                                    : null,
                                ].filter(Boolean),
                              }),
                              entry.description
                                ? jsx('span', {
                                    className: 'pv-scenario__desc',
                                    children: entry.description,
                                  })
                                : null,
                            ].filter(Boolean),
                          },
                          entry.id
                        )
                      ),
                    }),
                    jsxs('button', {
                      className: 'pv-btn-soft pv-sidebar__reset',
                      disabled: scenarioBusy,
                      onClick: onResetScenario,
                      type: 'button',
                      children: [
                        jsx(icons.RotateCcw, { size: 13 }),
                        jsx('span', { children: 'Reset scenario data' }),
                      ],
                    }),
                  ],
                })
              : null,
          ].filter(Boolean),
        }),
        jsxs('div', {
          className: 'pv-sidebar__footer',
          children: [
            jsxs('button', {
              className: 'pv-sidebar__hint',
              onClick: () => setHelpOpen(true),
              type: 'button',
              children: [
                jsx('span', { children: 'Keyboard shortcuts' }),
                jsx('span', { className: 'pv-kbd', children: '?' }),
              ],
            }),
          ],
        }),
      ],
    })
  }

  const renderCanvasbar = () => {
    if (zen) return null
    return jsxs('div', {
      className: 'pv-canvasbar',
      children: [
        jsxs('div', {
          className: 'pv-crumbs',
          children: [
            activeEntry
              ? jsx('span', { className: 'pv-crumb', children: activeEntry.group.label })
              : null,
            activeEntry && activeEntry.group.label !== activeEntry.item.label
              ? jsx('span', { className: 'pv-crumb-sep', children: '/' })
              : null,
            activeEntry
              ? jsx('span', {
                  className: 'pv-crumb pv-crumb--strong',
                  children: activeEntry.item.label,
                })
              : null,
            scenario
              ? jsxs('span', {
                  className: 'pv-scenario-pill',
                  children: [
                    scenarioBusy
                      ? jsx('span', { className: 'pv-spinner' })
                      : jsx('span', { className: 'pv-scenario-pill__dot' }),
                    jsx('span', { children: (activeScenario && activeScenario.label) || scenario }),
                  ],
                })
              : null,
          ].filter(Boolean),
        }),
        jsxs('div', {
          className: 'pv-tools',
          children: [
            jsxs('div', {
              className: 'pv-toolgroup',
              children: [
                jsx(IconButton, {
                  icon: icons.Minus,
                  label: 'Decrease width',
                  onClick: () => adjustWidth(-WIDTH_STEP),
                  placement: 'bottom',
                  size: 13,
                }),
                jsx('span', {
                  'aria-label': `Viewport ${logicalWidth} by ${logicalHeight}`,
                  className: 'pv-dims',
                  children: `${logicalWidth} × ${logicalHeight}`,
                }),
                jsx(IconButton, {
                  icon: icons.Plus,
                  label: 'Increase width',
                  onClick: () => adjustWidth(WIDTH_STEP),
                  placement: 'bottom',
                  size: 13,
                }),
              ],
            }),
            jsx('div', {
              className: 'pv-toolgroup pv-preset-icons',
              children: WIDTH_PRESETS.map((preset) =>
                jsx(
                  IconButton,
                  {
                    active: prefs.width === preset.value,
                    icon: presetIcon(preset),
                    label: `${preset.label} — ${preset.value === 'full' ? 'Fit canvas' : `${preset.value}px`}`,
                    onClick: () => setPref({ width: preset.value }),
                    placement: 'bottom',
                    size: 13,
                  },
                  preset.id
                )
              ),
            }),
            jsxs('div', {
              className: 'pv-toolgroup',
              children: [
                jsx(IconButton, {
                  icon: icons.Minus,
                  label: 'Zoom out',
                  onClick: () => setPref({ zoom: stepZoom(prefs.zoom, -1) }),
                  placement: 'bottom',
                  size: 13,
                }),
                jsx('button', {
                  className: 'pv-zoom-readout',
                  onClick: () => setPref({ zoom: 1 }),
                  title: 'Reset zoom to 100%',
                  type: 'button',
                  children: zoomLabel(prefs.zoom),
                }),
                jsx(IconButton, {
                  icon: icons.Plus,
                  label: 'Zoom in',
                  onClick: () => setPref({ zoom: stepZoom(prefs.zoom, 1) }),
                  placement: 'bottom',
                  size: 13,
                }),
              ],
            }),
          ],
        }),
      ],
    })
  }

  const renderControls = () => {
    const open = !zen && prefs.controls
    const localeOptions = locales.map(([id, label]) => ({ value: id, label: `${id} — ${label}` }))
    const scenarioOptions = scenarios.map((entry) => ({ value: entry.id, label: entry.label }))
    return jsxs('aside', {
      'aria-hidden': open ? undefined : true,
      'aria-label': 'Preview controls',
      className: `pv-controls${open ? '' : ' is-closed'}`,
      children: [
        jsxs('div', {
          className: 'pv-panel__head',
          children: [
            jsx('span', { className: 'pv-panel__title', children: 'Controls' }),
            jsx(IconButton, {
              icon: icons.X,
              label: 'Hide controls',
              onClick: () => setPref({ controls: false }),
              placement: 'bottom-end',
              size: 13,
            }),
          ],
        }),
        jsxs('div', {
          className: 'pv-controls__scroll',
          children: [
            jsxs('section', {
              className: 'pv-group',
              children: [
                jsx('h3', { className: 'pv-group__title', children: 'Canvas' }),
                jsxs('div', {
                  className: 'pv-field',
                  children: [
                    jsxs('div', {
                      className: 'pv-field__head',
                      children: [
                        jsx('span', { className: 'pv-field__label', children: 'Width' }),
                        jsx('span', {
                          className: 'pv-field__value',
                          children: prefs.width === 'full' ? 'Fit canvas' : `${logicalWidth} px`,
                        }),
                      ],
                    }),
                    jsxs('div', {
                      className: 'pv-row',
                      children: [
                        jsx(NumberInput, {
                          ariaLabel: 'Width in pixels',
                          max: WIDTH_MAX,
                          min: WIDTH_MIN,
                          onCommit: (next) => setPref({ width: clampWidth(next) }),
                          suffix: 'px',
                          value: logicalWidth,
                        }),
                        jsx('button', {
                          className: `pv-btn-pill${prefs.width === 'full' ? ' is-active' : ''}`,
                          onClick: () => setPref({ width: 'full' }),
                          type: 'button',
                          children: 'Fit',
                        }),
                      ],
                    }),
                    jsx('input', {
                      'aria-label': 'Width slider',
                      className: 'pv-range',
                      max: WIDTH_MAX,
                      min: WIDTH_MIN,
                      onChange: (event) =>
                        setPref({ width: clampWidth(Number(event.target.value)) }),
                      step: 10,
                      type: 'range',
                      value: Math.min(Math.max(logicalWidth, WIDTH_MIN), WIDTH_MAX),
                    }),
                    jsx('div', {
                      className: 'pv-preset-grid',
                      children: WIDTH_PRESETS.map((preset) => {
                        const PresetIcon = presetIcon(preset)
                        return jsxs(
                          'button',
                          {
                            'aria-pressed': prefs.width === preset.value,
                            className: `pv-preset${prefs.width === preset.value ? ' is-active' : ''}`,
                            onClick: () => setPref({ width: preset.value }),
                            type: 'button',
                            children: [
                              jsxs('span', {
                                className: 'pv-preset__name',
                                children: [
                                  jsx(PresetIcon, { size: 11 }),
                                  jsx('span', { children: preset.label }),
                                ],
                              }),
                              jsx('span', {
                                className: 'pv-preset__value',
                                children:
                                  preset.value === 'full' ? 'Fit canvas' : `${preset.value} px`,
                              }),
                            ],
                          },
                          preset.id
                        )
                      }),
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'pv-field',
                  children: [
                    jsxs('div', {
                      className: 'pv-field__head',
                      children: [
                        jsx('span', { className: 'pv-field__label', children: 'Height' }),
                        jsx('span', {
                          className: 'pv-field__value',
                          children: prefs.height === 'fit' ? 'Fit canvas' : `${logicalHeight} px`,
                        }),
                      ],
                    }),
                    jsx(NumberInput, {
                      ariaLabel: 'Height in pixels',
                      max: HEIGHT_MAX,
                      min: HEIGHT_MIN,
                      onCommit: (next) => setPref({ height: clampHeight(next) }),
                      suffix: 'px',
                      value: logicalHeight,
                    }),
                    jsx(Segmented, {
                      compact: true,
                      label: 'Height presets',
                      onChange: (value) => setPref({ height: value }),
                      options: HEIGHT_OPTIONS,
                      value: prefs.height,
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'pv-field',
                  children: [
                    jsxs('div', {
                      className: 'pv-field__head',
                      children: [
                        jsx('span', { className: 'pv-field__label', children: 'Zoom' }),
                        jsx('span', {
                          className: 'pv-field__value',
                          children: zoomLabel(prefs.zoom),
                        }),
                      ],
                    }),
                    jsxs('div', {
                      className: 'pv-row',
                      children: [
                        jsx(IconButton, {
                          icon: icons.Minus,
                          label: 'Zoom out',
                          onClick: () => setPref({ zoom: stepZoom(prefs.zoom, -1) }),
                          placement: 'top',
                          size: 13,
                        }),
                        jsx('span', {
                          className: 'pv-zoom-value',
                          children: zoomLabel(prefs.zoom),
                        }),
                        jsx(IconButton, {
                          icon: icons.Plus,
                          label: 'Zoom in',
                          onClick: () => setPref({ zoom: stepZoom(prefs.zoom, 1) }),
                          placement: 'top',
                          size: 13,
                        }),
                        jsx('button', {
                          className: 'pv-btn-pill',
                          disabled: prefs.zoom === 1,
                          onClick: () => setPref({ zoom: 1 }),
                          type: 'button',
                          children: '100%',
                        }),
                      ],
                    }),
                    jsx('input', {
                      'aria-label': 'Zoom level',
                      className: 'pv-range',
                      max: 200,
                      min: 50,
                      onChange: (event) => setPref({ zoom: Number(event.target.value) / 100 }),
                      step: 5,
                      type: 'range',
                      value: Math.round(prefs.zoom * 100),
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'pv-field',
                  children: [
                    jsx('span', { className: 'pv-field__label', children: 'Background' }),
                    jsx(Segmented, {
                      label: 'Canvas background',
                      onChange: (value) => setPref({ background: value }),
                      options: BACKGROUND_OPTIONS,
                      value: prefs.background,
                    }),
                  ],
                }),
                jsxs('div', {
                  className: 'pv-toggle-row',
                  children: [
                    jsxs('span', {
                      className: 'pv-toggle-row__label',
                      children: [
                        jsx('span', { children: 'Window frame' }),
                        jsx('span', {
                          className: 'pv-toggle-row__hint',
                          children: 'Border, radius and shadow',
                        }),
                      ],
                    }),
                    jsx(Toggle, {
                      checked: prefs.frame,
                      label: 'Window frame',
                      onChange: (checked) => setPref({ frame: checked }),
                    }),
                  ],
                }),
              ],
            }),
            jsxs('section', {
              className: 'pv-group',
              children: [
                jsx('h3', { className: 'pv-group__title', children: 'Appearance' }),
                jsxs('div', {
                  className: 'pv-field',
                  children: [
                    jsx('span', { className: 'pv-field__label', children: 'Theme' }),
                    jsx(Segmented, {
                      label: 'Theme',
                      onChange: (value) => setPref({ theme: value }),
                      options: THEME_OPTIONS,
                      value: prefs.theme,
                    }),
                  ],
                }),
              ],
            }),
            jsxs('section', {
              className: 'pv-group',
              children: [
                jsx('h3', { className: 'pv-group__title', children: 'Content' }),
                jsx(SelectControl, {
                  label: 'Locale',
                  onChange: (value) => setPref({ locale: value }),
                  options: localeOptions,
                  value: prefs.locale,
                }),
                jsx(SelectControl, {
                  disabled: scenarioBusy,
                  label: 'Scenario',
                  onChange: (value) => {
                    if (value !== scenario) onScenarioChange?.(value)
                  },
                  options: scenarioOptions,
                  value: scenario,
                }),
              ],
            }),
            jsxs('section', {
              className: 'pv-group',
              children: [
                jsx('h3', { className: 'pv-group__title', children: 'Actions' }),
                jsxs('div', {
                  className: 'pv-action-stack',
                  children: [
                    jsxs('button', {
                      className: 'pv-btn-soft',
                      disabled: scenarioBusy,
                      onClick: onResetScenario,
                      type: 'button',
                      children: [
                        jsx(icons.RotateCcw, { size: 13 }),
                        jsx('span', { children: 'Reset scenario data' }),
                      ],
                    }),
                    jsxs('button', {
                      className: 'pv-btn-soft',
                      onClick: () => void copyLink(),
                      type: 'button',
                      children: [
                        jsx(icons.Copy, { size: 13 }),
                        jsx('span', { children: 'Copy preview link' }),
                      ],
                    }),
                    jsxs('button', {
                      className: 'pv-btn-soft',
                      onClick: resetPrefs,
                      type: 'button',
                      children: [
                        jsx(icons.RotateCcw, { size: 13 }),
                        jsx('span', { children: 'Reset preferences' }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  }

  const renderStage = () =>
    jsxs('main', {
      className: 'pv-main',
      children: [
        renderCanvasbar(),
        jsxs('div', {
          className: `pv-stage pv-stage--${prefs.background}`,
          ref: stageRef,
          children: [
            jsx('div', {
              className: 'pv-stage__canvas',
              ref: canvasRef,
              children: jsxs('div', {
                className: `pv-window-slot${resizing ? ' is-resizing' : ''}`,
                style: { height: slotHeight, width: slotWidth },
                children: [
                  jsx('div', {
                    className: `pv-window${prefs.frame ? '' : ' pv-window--frameless'}`,
                    style: {
                      height: logicalHeight,
                      transform: `scale(${prefs.zoom})`,
                      width: logicalWidth,
                    },
                    children: renderStory
                      ? renderStory({ view: prefs.view, section: prefs.section })
                      : null,
                  }),
                  renderHandle('left', 'Resize width', 'vertical'),
                  renderHandle('right', 'Resize width', 'vertical'),
                  renderHandle('bottom', 'Resize height', 'horizontal'),
                  renderHandle('corner', 'Resize window', undefined),
                ],
              }),
            }),
            resizing
              ? jsxs('div', {
                  className: 'pv-resize-hud',
                  children: [
                    jsx('span', { children: `${logicalWidth} × ${logicalHeight}` }),
                    jsx('span', { children: zoomLabel(prefs.zoom) }),
                  ],
                })
              : null,
          ].filter(Boolean),
        }),
      ].filter(Boolean),
    })

  const drawerOpen = mobile && !zen && (prefs.sidebar || prefs.controls)

  return jsxs('div', {
    className: `pv-shell${zen ? ' pv-shell--zen' : ''}`,
    children: [
      renderTopbar(),
      mobile && !zen
        ? jsx('button', {
            'aria-hidden': drawerOpen ? undefined : true,
            'aria-label': 'Close panels',
            className: `pv-drawer-backdrop${drawerOpen ? ' is-open' : ''}`,
            onClick: () =>
              setPrefs((current) =>
                normalizePrefs({ ...current, sidebar: false, controls: false })
              ),
            tabIndex: drawerOpen ? 0 : -1,
            type: 'button',
          })
        : null,
      jsxs('div', {
        className: 'pv-body',
        children: [renderSidebar(), renderStage(), renderControls()],
      }),
      zen
        ? jsxs('div', {
            className: 'pv-zen-bar',
            children: [
              jsx('span', { children: 'Focus mode' }),
              jsxs('button', {
                onClick: () => setZen(false),
                type: 'button',
                children: [
                  jsx(icons.Minimize, { size: 12 }),
                  jsx('span', { children: 'Exit' }),
                  jsx('kbd', { className: 'pv-kbd', children: 'F' }),
                ],
              }),
            ],
          })
        : null,
      helpOpen ? jsx(ShortcutsDialog, { onClose: () => setHelpOpen(false) }) : null,
      jsx('div', {
        'aria-live': 'polite',
        className: 'pv-toasts',
        children: toasts.map((toast) =>
          jsx(
            'div',
            { className: `pv-toast pv-toast--${toast.kind}`, children: toast.message },
            toast.id
          )
        ),
      }),
    ].filter(Boolean),
  })
}
