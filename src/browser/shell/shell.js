import { useEffect, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useMediaQuery } from '../core/hooks.js'
import { ControlsPanel } from './control-fields.js'
import { normalizeShellConfig, resolveAccents, resolveThemeTokens } from './shell-config.js'
import { NetworkPanel } from './network-panel.js'
import { ErrorOverlay } from './error-overlay.js'
import { evaluateNavigation } from './navigation.js'
import {
  GroupBody,
  GroupHeader,
  normalizeCollapsedGroups,
  toggleCollapsedGroup,
} from './group-section.js'
import { PanelTabs } from './panel-tabs.js'
import { host, icons, useValue } from '../sdk/index.js'
import { $locale, $toasts } from '../core/state.js'
import { runtimeErrors } from '../core/errors.js'
import {
  DEFAULT_PREFS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  PREFS_VERSION,
  WIDTH_MAX,
  WIDTH_MIN,
  WIDTH_STEP,
  WINDOW_RADIUS_MAX,
  WINDOW_RADIUS_MIN,
  CONTROLS_WIDTH_MAX,
  CONTROLS_WIDTH_MIN,
  PANEL_RESIZE_STEP,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  clampControlsWidth,
  clampSidebarWidth,
  accentById,
  accentColorFor,
  applyDragResize,
  clampHeight,
  clampWidth,
  migrateStoredPrefs,
  nextWidthPreset,
  normalizePrefs,
  prefsFromQuery,
  queryFromPrefs,
  stepZoom,
  swapViewportOrientation,
  zoomLabel,
} from './preferences.js'
import {
  AccentSwatches,
  BACKGROUND_OPTIONS,
  IconButton,
  NumberInput,
  Segmented,
  SelectControl,
  ShortcutsDialog,
  Slider,
  TEXT_SIZE_OPTIONS,
  ThemePreviewPicker,
  Toggle,
  presetIcon,
  writeClipboard,
} from './controls.js'

function toChildren(value) {
  if (Array.isArray(value)) return value
  return value === null || value === undefined ? [] : [value]
}

const MOBILE_BREAKPOINT = 1020
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT}px)`

function readStoredPanelTabs(storageKey) {
  try {
    const raw = localStorage.getItem(`${storageKey}:panel-tabs`)
    const parsed = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out = {}
    if (typeof parsed.sidebar === 'string' && parsed.sidebar) out.sidebar = parsed.sidebar
    if (typeof parsed.controls === 'string' && parsed.controls) out.controls = parsed.controls
    return out
  } catch {
    return {}
  }
}

function readCollapsedGroups(storageKey) {
  try {
    const raw = localStorage.getItem(`${storageKey}:collapsed-groups`)
    return raw ? normalizeCollapsedGroups(JSON.parse(raw)) : {}
  } catch {
    return {}
  }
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

export function resolveNavigationIcon(icon) {
  if (typeof icon === 'string') return icons[icon] || null
  return icon || null
}

function loadInitialPrefs(
  storageKey,
  navigation,
  locales,
  basePrefs = DEFAULT_PREFS,
  visibleNavigation = navigation
) {
  const stored = migrateStoredPrefs(readStoredPrefs(storageKey))
  const query = prefsFromQuery(typeof window !== 'undefined' ? window.location.search : '')
  const merged = normalizePrefs({ ...stored, ...query }, basePrefs)
  if (locales.length && !locales.some(([id]) => id === merged.locale)) merged.locale = locales[0][0]
  const items = (visibleNavigation || navigation).flatMap((group) => group.items || [])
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
  controls = [],
  controlValues = {},
  onControlChange,
  onResetControls,
  states = [],
  activeState = null,
  onSelectState,
  routeRequest = null,
  queryExtra = '',
  network = null,
  shell: shellSlots = null,
  slotContext = {},
}) {
  const shellConfigRef = useRef(null)
  if (!shellConfigRef.current) shellConfigRef.current = normalizeShellConfig(config)
  const shellConfig = shellConfigRef.current
  const accents = resolveAccents(shellConfig.theme.accents)
  const widthPresets = shellConfig.viewports.widths
  const heightOptions = shellConfig.viewports.heights.map((preset) => ({
    value: preset.value,
    label: preset.label,
  }))
  const basePrefs = {
    ...normalizePrefs(shellConfig.defaults, { ...DEFAULT_PREFS, accents }),
    accents,
  }
  const initialNavigation = evaluateNavigation(navigation, { controls: controlValues, scenario })
  const [prefs, setPrefs] = useState(() =>
    loadInitialPrefs(config.storageKey, navigation, locales, basePrefs, initialNavigation)
  )
  const [controlErrors, setControlErrors] = useState({})
  const [collapsedGroups, setCollapsedGroups] = useState(() =>
    readCollapsedGroups(config.storageKey)
  )
  const [panelTabs, setPanelTabs] = useState(() => readStoredPanelTabs(config.storageKey))
  const [zen, setZen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [resizing, setResizing] = useState(false)
  const [stageSize, setStageSize] = useState({ width: 1280, height: 820 })
  const rootRef = useRef(null)
  const stageRef = useRef(null)
  const canvasRef = useRef(null)
  const slotRef = useRef(null)
  const windowRef = useRef(null)
  const dimsRef = useRef(null)
  const hudSizeRef = useRef(null)
  const dragCleanupRef = useRef(null)
  const onLocaleChangeRef = useRef(onLocaleChange)
  onLocaleChangeRef.current = onLocaleChange
  const mobile = useMediaQuery(MOBILE_QUERY)
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const toasts = useValue($toasts)
  const runtimeErrorList = useValue(runtimeErrors.atom)

  const setPref = (patch) => {
    setPrefs((current) => normalizePrefs({ ...current, ...patch }, basePrefs))
  }

  useEffect(() => {
    try {
      localStorage.setItem(`${config.storageKey}:collapsed-groups`, JSON.stringify(collapsedGroups))
    } catch {
      // localStorage may be unavailable; collapsed state still works in memory
    }
  }, [collapsedGroups, config.storageKey])

  useEffect(() => {
    try {
      localStorage.setItem(`${config.storageKey}:panel-tabs`, JSON.stringify(panelTabs))
    } catch {
      // localStorage may be unavailable; active tabs still work in memory
    }
  }, [panelTabs, config.storageKey])

  const selectPanelTab = (panel, tabId) => {
    setPanelTabs((current) => ({ ...current, [panel]: tabId }))
  }

  const toggleGroup = (groupId) =>
    setCollapsedGroups((current) => toggleCollapsedGroup(current, groupId))
  const isGroupCollapsed = (groupId) => Boolean(collapsedGroups[groupId])
  const renderGroupHeader = (groupId, title) =>
    jsx(GroupHeader, {
      groupId,
      title,
      collapsed: isGroupCollapsed(groupId),
      onToggle: toggleGroup,
    })

  const slotEntries = (name) =>
    shellSlots && Array.isArray(shellSlots[name]) ? shellSlots[name] : []
  const renderSlots = (name) =>
    slotEntries(name).map((entry) =>
      jsx(
        entry.component,
        {
          ...slotContext,
          config,
          scenario,
          route: { view: prefs.view, section: prefs.section, params: prefs.params },
          setLocale: (locale) => setPref({ locale }),
        },
        entry.id
      )
    )

  const tabContext = () => ({
    ...slotContext,
    config,
    scenario,
    route: { view: prefs.view, section: prefs.section, params: prefs.params },
    controls: controlValues,
    setLocale: (locale) => setPref({ locale }),
  })
  const normalizePluginTabs = (tabs) =>
    (Array.isArray(tabs) ? tabs : [])
      .map((tab, index) => ({
        ...tab,
        order: Number.isFinite(Number(tab.order)) ? Number(tab.order) : 10,
        index,
      }))
      .sort((left, right) => left.order - right.order || left.index - right.index)
  const resolveTabLabel = (tab) =>
    typeof tab.label === 'function' ? tab.label(tabContext()) : String(tab.label ?? tab.id)
  const sidebarPluginTabs = normalizePluginTabs(shellSlots?.sidebarTabs)
  const controlsPluginTabs = normalizePluginTabs(shellSlots?.controlsTabs)
  const sidebarTabItems = normalizePluginTabs([
    { id: 'explorer', label: 'Explorer', order: 0 },
    ...(shellConfig.features.scenario && scenarios.length
      ? [{ id: 'scenarios', label: 'Scenarios', order: 100 }]
      : []),
    ...sidebarPluginTabs,
  ]).map((tab) => ({
    id: tab.id,
    label: resolveTabLabel(tab),
    icon: resolveNavigationIcon(tab.icon),
    component: tab.component,
  }))
  const controlsTabItems = normalizePluginTabs([
    { id: 'controls', label: 'Controls', order: 0 },
    ...(network && shellConfig.features.network !== false
      ? [{ id: 'network', label: 'Network', order: 100 }]
      : []),
    ...controlsPluginTabs,
  ]).map((tab) => ({
    id: tab.id,
    label: resolveTabLabel(tab),
    icon: resolveNavigationIcon(tab.icon),
    component: tab.component,
  }))
  const sidebarActiveId = sidebarTabItems.some((tab) => tab.id === panelTabs.sidebar)
    ? panelTabs.sidebar
    : sidebarTabItems[0]?.id || 'explorer'
  const controlsActiveId = controlsTabItems.some((tab) => tab.id === panelTabs.controls)
    ? panelTabs.controls
    : controlsTabItems[0]?.id || 'controls'
  const renderPluginTab = (tabs, activeId) => {
    const tab = tabs.find((item) => item.id === activeId)
    if (!tab || !tab.component) return null
    return jsx(tab.component, {
      ...tabContext(),
      tab: { id: tab.id, label: resolveTabLabel(tab) },
    })
  }

  const handleControlChange = (id, value) => {
    const result = onControlChange?.(id, value)
    if (result && result.ok === false) {
      setControlErrors((current) => ({
        ...current,
        [id]: result.error || 'Invalid value',
      }))
    } else {
      setControlErrors((current) => {
        if (!current[id]) return current
        const next = { ...current }
        delete next[id]
        return next
      })
    }
    return result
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
    const baseQuery = queryFromPrefs(prefs, basePrefs)
    const extra = String(queryExtra || '').replace(/^\?/, '')
    const query = baseQuery
      ? extra
        ? `${baseQuery}&${extra}`
        : baseQuery
      : extra
        ? `?${extra}`
        : ''
    const next = `${window.location.pathname}${query}${window.location.hash}`
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (next !== current) window.history.replaceState(null, '', next)
  }, [prefs, config.storageKey, queryExtra])

  useEffect(() => {
    if (!routeRequest || !routeRequest.view) return
    setPrefs((current) =>
      normalizePrefs(
        {
          ...current,
          view: routeRequest.view,
          section: routeRequest.section || 'general',
        },
        basePrefs
      )
    )
  }, [routeRequest])

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    document.documentElement.dataset.themePref = prefs.theme
  }, [resolvedTheme, prefs.theme])

  useEffect(() => {
    const root = document.documentElement
    const accent = accentById(prefs.accent, accents)
    const color = accentColorFor(accent.id, resolvedTheme, accents)
    root.dataset.accent = accent.id
    root.style.setProperty('--theme-primary', color)
    root.style.setProperty('--theme-midground', color)
    root.style.setProperty('--theme-warm', color)
    root.style.setProperty('--theme-secondary', `color-mix(in srgb, ${color} 16%, transparent)`)
    root.style.setProperty('--theme-accent-soft', `color-mix(in srgb, ${color} 12%, transparent)`)
    root.style.setProperty('--theme-bubble-seed', `color-mix(in srgb, ${color} 14%, transparent)`)
    const tokens = resolveThemeTokens(shellConfig.theme, resolvedTheme)
    for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value)
  }, [prefs.accent, resolvedTheme])

  useEffect(() => {
    document.documentElement.style.fontSize = `${prefs.textSize}%`
  }, [prefs.textSize])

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

  const navigationView = evaluateNavigation(navigation, {
    controls: controlValues,
    scenario,
    route: { view: prefs.view, section: prefs.section, params: prefs.params },
  })
  const activeEntry = findActive(navigationView, prefs.view, prefs.section)
  const activeScenario = scenarios.find((entry) => entry.id === scenario)

  const selectStory = (item) => {
    setPrefs((current) =>
      normalizePrefs(
        {
          ...current,
          view: item.view,
          section: item.section || 'general',
          params: item.params || {},
          ...(mobile ? { sidebar: false } : {}),
        },
        basePrefs
      )
    )
  }

  const toggleSidebar = () => {
    setPrefs((current) =>
      normalizePrefs(
        {
          ...current,
          sidebar: !current.sidebar,
          ...(mobile && !current.sidebar ? { controls: false } : {}),
        },
        basePrefs
      )
    )
  }

  const toggleControls = () => {
    setPrefs((current) =>
      normalizePrefs(
        {
          ...current,
          controls: !current.controls,
          ...(mobile && !current.controls ? { sidebar: false } : {}),
        },
        basePrefs
      )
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
      normalizePrefs(
        {
          ...basePrefs,
          locale: current.locale,
          view: current.view,
          section: current.section,
          sidebar: mobile ? current.sidebar : basePrefs.sidebar,
          controls: mobile ? current.controls : basePrefs.controls,
        },
        basePrefs
      )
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
    const startSize = { width: logicalWidth, height: logicalHeight }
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

    let frame = null
    let pendingSize = null
    let movedSize = null

    const paint = () => {
      frame = null
      if (!pendingSize) return
      const { width, height } = pendingSize
      if (slotRef.current) {
        slotRef.current.style.width = `${Math.max(1, Math.round(width * zoom))}px`
        slotRef.current.style.height = `${Math.max(1, Math.round(height * zoom))}px`
      }
      if (windowRef.current) {
        windowRef.current.style.width = `${width}px`
        windowRef.current.style.height = `${height}px`
      }
      if (dimsRef.current) dimsRef.current.textContent = `${width} × ${height}`
      if (hudSizeRef.current) hudSizeRef.current.textContent = `${width} × ${height}`
    }

    const cleanup = () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame)
        frame = null
      }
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
      const next = applyDragResize(kind, startSize, { dx, dy }, maxWidth)
      movedSize = next
      pendingSize = next
      if (frame === null) frame = window.requestAnimationFrame(paint)
    }
    const onUp = () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame)
        frame = null
      }
      if (movedSize) {
        const patch =
          kind === 'bottom'
            ? { height: movedSize.height }
            : kind === 'left' || kind === 'right'
              ? { width: movedSize.width }
              : { height: movedSize.height, width: movedSize.width }
        setPrefs((current) => normalizePrefs({ ...current, ...patch }, basePrefs))
      }
      cleanup()
      setResizing(false)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    dragCleanupRef.current = cleanup
  }

  const beginPanelResize = (panel) => (event) => {
    if (event.button !== undefined && event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (dragCleanupRef.current) dragCleanupRef.current()
    const startX = event.clientX
    const isSidebar = panel === 'sidebar'
    const startWidth = isSidebar ? prefs.sidebarWidth : prefs.controlsWidth
    const clampWidthFn = isSidebar ? clampSidebarWidth : clampControlsWidth
    let finalWidth = startWidth
    let frame = null
    let pendingWidth = null
    const target = event.currentTarget
    try {
      if (target.setPointerCapture) target.setPointerCapture(event.pointerId)
    } catch {
      // pointer capture is best-effort
    }
    const body = document.body
    const previousCursor = body.style.cursor
    const previousUserSelect = body.style.userSelect
    body.style.cursor = 'ew-resize'
    body.style.userSelect = 'none'
    body.classList.add('pv-is-resizing', 'pv-is-resizing-panel')

    const paint = () => {
      frame = null
      if (pendingWidth === null) return
      const root = rootRef.current
      if (!root) return
      root.style.setProperty(
        isSidebar ? '--pv-sidebar-width' : '--pv-controls-width',
        `${pendingWidth}px`
      )
    }
    const cleanup = () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame)
        frame = null
      }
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
      body.classList.remove('pv-is-resizing', 'pv-is-resizing-panel')
      dragCleanupRef.current = null
    }
    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX
      const next = clampWidthFn(startWidth + (isSidebar ? dx : -dx))
      finalWidth = next
      pendingWidth = next
      if (frame === null) frame = window.requestAnimationFrame(paint)
    }
    const onUp = () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame)
        frame = null
      }
      cleanup()
      setPrefs((current) =>
        normalizePrefs(
          { ...current, [isSidebar ? 'sidebarWidth' : 'controlsWidth']: finalWidth },
          basePrefs
        )
      )
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    dragCleanupRef.current = cleanup
  }

  const handlePanelResizeKey = (panel) => (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
    const isSidebar = panel === 'sidebar'
    const delta = isSidebar
      ? event.key === 'ArrowRight'
        ? PANEL_RESIZE_STEP
        : -PANEL_RESIZE_STEP
      : event.key === 'ArrowLeft'
        ? PANEL_RESIZE_STEP
        : -PANEL_RESIZE_STEP
    if (isSidebar) {
      setPref({ sidebarWidth: clampSidebarWidth(prefs.sidebarWidth + delta) })
    } else {
      setPref({ controlsWidth: clampControlsWidth(prefs.controlsWidth + delta) })
    }
  }

  const renderPanelHandle = (panel) => {
    const isSidebar = panel === 'sidebar'
    const width = isSidebar ? prefs.sidebarWidth : prefs.controlsWidth
    const min = isSidebar ? SIDEBAR_WIDTH_MIN : CONTROLS_WIDTH_MIN
    const max = isSidebar ? SIDEBAR_WIDTH_MAX : CONTROLS_WIDTH_MAX
    return jsx('div', {
      'aria-label': isSidebar ? 'Resize sidebar' : 'Resize controls',
      'aria-orientation': 'vertical',
      'aria-valuemax': max,
      'aria-valuemin': min,
      'aria-valuenow': width,
      className: `pv-panel-resize pv-panel-resize--${panel}`,
      onDoubleClick: () =>
        setPref(
          isSidebar
            ? { sidebarWidth: basePrefs.sidebarWidth }
            : { controlsWidth: basePrefs.controlsWidth }
        ),
      onKeyDown: handlePanelResizeKey(panel),
      onPointerDown: beginPanelResize(panel),
      role: 'separator',
      tabIndex: 0,
      title: 'Drag to resize, double-click to reset',
    })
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

  const onKeyDownRef = useRef(null)
  onKeyDownRef.current = (event) => {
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
        setPrefs((current) =>
          normalizePrefs({ ...current, sidebar: false, controls: false }, basePrefs)
        )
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
      setPref({ width: nextWidthPreset(prefs.width, -1, widthPresets) })
      handle()
    } else if (key === ']') {
      setPref({ width: nextWidthPreset(prefs.width, 1, widthPresets) })
      handle()
    } else if (key === '-' || key === '_') {
      adjustWidth(-WIDTH_STEP)
      handle()
    } else if (key === '=' || key === '+') {
      adjustWidth(WIDTH_STEP)
      handle()
    }
  }

  useEffect(() => {
    const onKeyDown = (event) => onKeyDownRef.current?.(event)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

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
            jsx(PanelTabs, {
              panel: 'sidebar',
              label: 'Sidebar tabs',
              tabs: sidebarTabItems,
              activeId: sidebarActiveId,
              onSelect: (id) => selectPanelTab('sidebar', id),
            }),
            jsx(IconButton, {
              icon: icons.X,
              label: 'Hide sidebar',
              onClick: () => setPref({ sidebar: false }),
              placement: 'bottom-end',
              size: 13,
            }),
          ],
        }),
        jsx('div', {
          className: 'pv-sidebar__scroll',
          children: jsxs('div', {
            className: 'pv-panel-tabpanel',
            id: `pv-tabpanel-sidebar-${sidebarActiveId}`,
            role: 'tabpanel',
            'aria-labelledby': `pv-tab-sidebar-${sidebarActiveId}`,
            children: toChildren(
              sidebarActiveId === 'explorer'
                ? [
                    ...navigationView.map((group) =>
                      jsxs(
                        'section',
                        {
                          className: `pv-sidebar__group${isGroupCollapsed(`sidebar:${group.id}`) ? ' is-collapsed' : ''}`,
                          children: [
                            renderGroupHeader(`sidebar:${group.id}`, group.label),
                            jsx(GroupBody, {
                              collapsed: isGroupCollapsed(`sidebar:${group.id}`),
                              children: [
                                jsx('div', {
                                  className: `pv-group__items${group.nested ? ' pv-group__items--nested' : ''}`,
                                  children: (group.items || []).map((item) => {
                                    const active = Boolean(
                                      activeEntry && activeEntry.item.id === item.id
                                    )
                                    const ItemIcon = resolveNavigationIcon(item.icon)
                                    const disabled = Boolean(item.disabled)
                                    return jsxs(
                                      'button',
                                      {
                                        'aria-current': active ? 'page' : undefined,
                                        className: `pv-navitem${active ? ' is-active' : ''}`,
                                        disabled,
                                        onClick: () => {
                                          if (!disabled) selectStory(item)
                                        },
                                        type: 'button',
                                        children: [
                                          ItemIcon
                                            ? jsx('span', {
                                                className: 'pv-navitem__icon',
                                                children: jsx(ItemIcon, { size: 14 }),
                                              })
                                            : null,
                                          jsx('span', {
                                            className: 'pv-navitem__label',
                                            children: item.label,
                                          }),
                                          item.badge !== undefined && item.badge !== null
                                            ? jsx('span', {
                                                className: 'pv-navitem__badge',
                                                children: String(item.badge),
                                              })
                                            : null,
                                          item.description
                                            ? jsx('span', {
                                                className: 'pv-navitem__desc',
                                                children: item.description,
                                              })
                                            : null,
                                        ].filter(Boolean),
                                      },
                                      item.id
                                    )
                                  }),
                                }),
                              ],
                            }),
                          ],
                        },
                        group.id
                      )
                    ),
                  ].filter(Boolean)
                : sidebarActiveId === 'scenarios'
                  ? [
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
                      shellConfig.features.scenarioReset
                        ? jsxs('button', {
                            className: 'pv-btn-soft pv-sidebar__reset',
                            disabled: scenarioBusy,
                            onClick: onResetScenario,
                            type: 'button',
                            children: [
                              jsx(icons.RotateCcw, { size: 13 }),
                              jsx('span', { children: 'Reset scenario data' }),
                            ],
                          })
                        : null,
                    ].filter(Boolean)
                  : renderPluginTab(sidebarPluginTabs, sidebarActiveId)
            ),
          }),
        }),
        open ? renderPanelHandle('sidebar') : null,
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
            ...renderSlots('sidebarFooter'),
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
                  ref: dimsRef,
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
              children: widthPresets.map((preset) =>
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
            shellConfig.features.zoom
              ? jsxs('div', {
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
                })
              : null,
            ...renderSlots('toolbar'),
          ],
        }),
      ],
    })
  }

  const renderControls = () => {
    const open = !zen && prefs.controls
    const localeOptions = locales.map(([id, label]) => ({ value: id, label, flag: id }))
    const scenarioOptions = scenarios.map((entry) => ({ value: entry.id, label: entry.label }))
    return jsxs('aside', {
      'aria-hidden': open ? undefined : true,
      'aria-label': 'Preview controls',
      className: `pv-controls${open ? '' : ' is-closed'}`,
      children: [
        jsxs('div', {
          className: 'pv-panel__head',
          children: [
            jsx(PanelTabs, {
              panel: 'controls',
              label: 'Controls tabs',
              tabs: controlsTabItems,
              activeId: controlsActiveId,
              onSelect: (id) => selectPanelTab('controls', id),
            }),
            jsx(IconButton, {
              icon: icons.X,
              label: 'Hide controls',
              onClick: () => setPref({ controls: false }),
              placement: 'bottom-end',
              size: 13,
            }),
          ],
        }),
        open ? renderPanelHandle('controls') : null,
        jsx('div', {
          className: 'pv-controls__scroll',
          children: jsxs('div', {
            className: 'pv-panel-tabpanel',
            id: `pv-tabpanel-controls-${controlsActiveId}`,
            role: 'tabpanel',
            'aria-labelledby': `pv-tab-controls-${controlsActiveId}`,
            children: toChildren(
              controlsActiveId === 'controls'
                ? [
                    ...renderSlots('controlsBefore'),
                    jsxs('section', {
                      className: `pv-group${isGroupCollapsed('controls:canvas') ? ' is-collapsed' : ''}`,
                      children: [
                        renderGroupHeader('controls:canvas', 'Canvas'),
                        jsx(GroupBody, {
                          collapsed: isGroupCollapsed('controls:canvas'),
                          children: [
                            shellConfig.features.canvasWidth
                              ? jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    shellConfig.features.canvasWidth
                                      ? jsxs('div', {
                                          className: 'pv-field__head',
                                          children: [
                                            jsx('span', {
                                              className: 'pv-field__label',
                                              children: 'Width',
                                            }),
                                            jsx('span', {
                                              className: 'pv-field__value',
                                              children:
                                                prefs.width === 'full'
                                                  ? 'Fit canvas'
                                                  : `${logicalWidth} px`,
                                            }),
                                          ],
                                        })
                                      : null,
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
                                    jsx(Slider, {
                                      ariaLabel: 'Width slider',
                                      max: WIDTH_MAX,
                                      min: WIDTH_MIN,
                                      onChange: (value) => setPref({ width: clampWidth(value) }),
                                      step: 10,
                                      value: Math.min(Math.max(logicalWidth, WIDTH_MIN), WIDTH_MAX),
                                    }),
                                    jsx('div', {
                                      className: 'pv-preset-grid',
                                      children: widthPresets.map((preset) => {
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
                                                  preset.value === 'full'
                                                    ? 'Fit canvas'
                                                    : `${preset.value} px`,
                                              }),
                                            ],
                                          },
                                          preset.id
                                        )
                                      }),
                                    }),
                                  ],
                                })
                              : null,
                            shellConfig.features.canvasHeight
                              ? jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    shellConfig.features.canvasHeight
                                      ? jsxs('div', {
                                          className: 'pv-field__head',
                                          children: [
                                            jsx('span', {
                                              className: 'pv-field__label',
                                              children: 'Height',
                                            }),
                                            jsx('span', {
                                              className: 'pv-field__value',
                                              children:
                                                prefs.height === 'fit'
                                                  ? 'Fit canvas'
                                                  : `${logicalHeight} px`,
                                            }),
                                          ],
                                        })
                                      : null,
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
                                      options: heightOptions,
                                      value: prefs.height,
                                    }),
                                  ],
                                })
                              : null,
                            shellConfig.features.orientation
                              ? (() => {
                                  const swapped = swapViewportOrientation(prefs)
                                  const unchanged =
                                    swapped.width === prefs.width && swapped.height === prefs.height
                                  return jsxs('button', {
                                    'aria-label': 'Swap width and height',
                                    className: 'pv-btn-soft',
                                    disabled: unchanged,
                                    onClick: () => setPref(swapped),
                                    type: 'button',
                                    children: [
                                      jsx(icons.RotateCw, { size: 13 }),
                                      jsx('span', { children: 'Swap orientation' }),
                                    ],
                                  })
                                })()
                              : null,
                            shellConfig.features.zoom
                              ? jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    shellConfig.features.zoom
                                      ? jsxs('div', {
                                          className: 'pv-field__head',
                                          children: [
                                            jsx('span', {
                                              className: 'pv-field__label',
                                              children: 'Zoom',
                                            }),
                                            jsx('span', {
                                              className: 'pv-field__value',
                                              children: zoomLabel(prefs.zoom),
                                            }),
                                          ],
                                        })
                                      : null,
                                    jsxs('div', {
                                      className: 'pv-row',
                                      children: [
                                        jsx(IconButton, {
                                          icon: icons.Minus,
                                          label: 'Zoom out',
                                          onClick: () =>
                                            setPref({ zoom: stepZoom(prefs.zoom, -1) }),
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
                                    jsx(Slider, {
                                      ariaLabel: 'Zoom level',
                                      max: 200,
                                      min: 50,
                                      onChange: (value) => setPref({ zoom: value / 100 }),
                                      step: 5,
                                      value: Math.round(prefs.zoom * 100),
                                    }),
                                  ],
                                })
                              : null,
                            shellConfig.features.background
                              ? jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    jsx('span', {
                                      className: 'pv-field__label',
                                      children: 'Background',
                                    }),
                                    jsx(Segmented, {
                                      label: 'Canvas background',
                                      onChange: (value) => setPref({ background: value }),
                                      options: BACKGROUND_OPTIONS,
                                      value: prefs.background,
                                    }),
                                  ],
                                })
                              : null,
                            shellConfig.features.frame
                              ? jsxs('div', {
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
                                })
                              : null,
                            shellConfig.features.windowRadius
                              ? jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    jsxs('div', {
                                      className: 'pv-field__head',
                                      children: [
                                        jsx('span', {
                                          className: 'pv-field__label',
                                          children: 'Window border radius',
                                        }),
                                        jsx('span', {
                                          className: 'pv-field__value',
                                          children: `${prefs.windowRadius} px`,
                                        }),
                                      ],
                                    }),
                                    jsx(NumberInput, {
                                      ariaLabel: 'Window border radius in pixels',
                                      max: WINDOW_RADIUS_MAX,
                                      min: WINDOW_RADIUS_MIN,
                                      onCommit: (next) => setPref({ windowRadius: next }),
                                      suffix: 'px',
                                      value: prefs.windowRadius,
                                    }),
                                    jsx(Slider, {
                                      ariaLabel: 'Window border radius slider',
                                      max: WINDOW_RADIUS_MAX,
                                      min: WINDOW_RADIUS_MIN,
                                      onChange: (value) => setPref({ windowRadius: value }),
                                      step: 1,
                                      value: prefs.windowRadius,
                                    }),
                                  ],
                                })
                              : null,
                            shellConfig.features.reducedMotion
                              ? jsxs('div', {
                                  className: 'pv-toggle-row',
                                  children: [
                                    jsxs('span', {
                                      className: 'pv-toggle-row__label',
                                      children: [
                                        jsx('span', { children: 'Reduced motion' }),
                                        jsx('span', {
                                          className: 'pv-toggle-row__hint',
                                          children: 'Disable animations and transitions',
                                        }),
                                      ],
                                    }),
                                    jsx(Toggle, {
                                      checked: prefs.reducedMotion,
                                      label: 'Reduced motion',
                                      onChange: (checked) => setPref({ reducedMotion: checked }),
                                    }),
                                  ],
                                })
                              : null,
                          ],
                        }),
                      ],
                    }),
                    shellConfig.features.appearance
                      ? jsxs('section', {
                          className: `pv-group${isGroupCollapsed('controls:appearance') ? ' is-collapsed' : ''}`,
                          children: [
                            renderGroupHeader('controls:appearance', 'Appearance'),
                            jsx(GroupBody, {
                              collapsed: isGroupCollapsed('controls:appearance'),
                              children: [
                                jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    jsx('span', {
                                      className: 'pv-field__label',
                                      children: 'Color mode',
                                    }),
                                    jsx(ThemePreviewPicker, {
                                      onChange: (value) => setPref({ theme: value }),
                                      value: prefs.theme,
                                    }),
                                  ],
                                }),
                                jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    jsx('span', {
                                      className: 'pv-field__label',
                                      children: 'Accent',
                                    }),
                                    jsx(AccentSwatches, {
                                      onChange: (value) => setPref({ accent: value }),
                                      theme: resolvedTheme,
                                      value: prefs.accent,
                                    }),
                                  ],
                                }),
                                jsxs('div', {
                                  className: 'pv-field',
                                  children: [
                                    jsx('span', {
                                      className: 'pv-field__label',
                                      children: 'Text size',
                                    }),
                                    jsx(Segmented, {
                                      compact: true,
                                      label: 'Text size',
                                      onChange: (value) => setPref({ textSize: Number(value) }),
                                      options: TEXT_SIZE_OPTIONS,
                                      value: prefs.textSize,
                                    }),
                                  ],
                                }),
                              ],
                            }),
                          ],
                        })
                      : null,
                    jsxs('section', {
                      className: `pv-group${isGroupCollapsed('controls:content') ? ' is-collapsed' : ''}`,
                      children: [
                        renderGroupHeader('controls:content', 'Content'),
                        jsx(GroupBody, {
                          collapsed: isGroupCollapsed('controls:content'),
                          children: [
                            shellConfig.features.locale
                              ? jsx(SelectControl, {
                                  label: 'Locale',
                                  onChange: (value) => setPref({ locale: value }),
                                  options: localeOptions,
                                  value: prefs.locale,
                                })
                              : null,
                            shellConfig.features.rtl
                              ? jsxs('div', {
                                  className: 'pv-toggle-row',
                                  children: [
                                    jsxs('span', {
                                      className: 'pv-toggle-row__label',
                                      children: [
                                        jsx('span', { children: 'Right-to-left' }),
                                        jsx('span', {
                                          className: 'pv-toggle-row__hint',
                                          children: 'Mirror the preview layout',
                                        }),
                                      ],
                                    }),
                                    jsx(Toggle, {
                                      checked: prefs.rtl,
                                      label: 'Right-to-left layout',
                                      onChange: (checked) => setPref({ rtl: checked }),
                                    }),
                                  ],
                                })
                              : null,
                            shellConfig.features.scenario
                              ? jsx(SelectControl, {
                                  disabled: scenarioBusy,
                                  label: 'Scenario',
                                  onChange: (value) => {
                                    if (value !== scenario) onScenarioChange?.(value)
                                  },
                                  options: scenarioOptions,
                                  value: scenario,
                                })
                              : null,
                          ],
                        }),
                      ],
                    }),
                    states.length
                      ? jsxs('section', {
                          className: `pv-group${isGroupCollapsed('controls:states') ? ' is-collapsed' : ''}`,
                          children: [
                            renderGroupHeader('controls:states', 'States'),
                            jsx(GroupBody, {
                              collapsed: isGroupCollapsed('controls:states'),
                              children: [
                                jsx('div', {
                                  className: 'pv-states',
                                  children: states.map((state) =>
                                    jsxs(
                                      'button',
                                      {
                                        'aria-pressed': activeState === state.id ? 'true' : 'false',
                                        className: `pv-scenario${activeState === state.id ? ' is-active' : ''}`,
                                        onClick: () => onSelectState?.(state.id),
                                        type: 'button',
                                        children: [
                                          jsxs('span', {
                                            className: 'pv-scenario__head',
                                            children: [
                                              jsx('span', { className: 'pv-scenario__dot' }),
                                              jsx('span', { children: state.label }),
                                            ],
                                          }),
                                          state.description
                                            ? jsx('span', {
                                                className: 'pv-scenario__desc',
                                                children: state.description,
                                              })
                                            : null,
                                        ],
                                      },
                                      state.id
                                    )
                                  ),
                                }),
                              ],
                            }),
                          ],
                        })
                      : null,
                    controls.length
                      ? jsx(ControlsPanel, {
                          controls,
                          values: controlValues,
                          errors: controlErrors,
                          onChange: handleControlChange,
                          onReset: () => {
                            setControlErrors({})
                            onResetControls?.()
                          },
                          context: {
                            scenario,
                            route: { view: prefs.view, section: prefs.section },
                          },
                          collapsedGroups,
                          onToggleGroup: toggleGroup,
                        })
                      : null,

                    jsxs('section', {
                      className: `pv-group${isGroupCollapsed('controls:actions') ? ' is-collapsed' : ''}`,
                      children: [
                        renderGroupHeader('controls:actions', 'Actions'),
                        jsx(GroupBody, {
                          collapsed: isGroupCollapsed('controls:actions'),
                          children: [
                            jsxs('div', {
                              className: 'pv-action-stack',
                              children: [
                                shellConfig.features.scenarioReset
                                  ? jsxs('button', {
                                      className: 'pv-btn-soft',
                                      disabled: scenarioBusy,
                                      onClick: onResetScenario,
                                      type: 'button',
                                      children: [
                                        jsx(icons.RotateCcw, { size: 13 }),
                                        jsx('span', { children: 'Reset scenario data' }),
                                      ],
                                    })
                                  : null,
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
                    ...renderSlots('controlsAfter'),
                  ].filter(Boolean)
                : controlsActiveId === 'network'
                  ? network
                    ? jsx(NetworkPanel, { network, showHeader: false })
                    : null
                  : renderPluginTab(controlsPluginTabs, controlsActiveId)
            ),
          }),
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
                ref: slotRef,
                style: { height: slotHeight, width: slotWidth },
                children: [
                  jsx('div', {
                    className: `pv-window${prefs.frame ? '' : ' pv-window--frameless'}${prefs.reducedMotion ? ' is-reduced-motion' : ''}`,
                    'data-hermes-preview-content': '',
                    dir: prefs.rtl ? 'rtl' : 'ltr',
                    ref: windowRef,
                    style: {
                      height: logicalHeight,
                      transform: `scale(${prefs.zoom})`,
                      width: logicalWidth,
                    },
                    children: renderStory
                      ? renderStory({
                          view: prefs.view,
                          section: prefs.section,
                          params: prefs.params,
                        })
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
                    jsx('span', {
                      ref: hudSizeRef,
                      children: `${logicalWidth} × ${logicalHeight}`,
                    }),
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
    ref: rootRef,
    style: {
      '--pv-sidebar-width': `${prefs.sidebarWidth}px`,
      '--pv-controls-width': `${prefs.controlsWidth}px`,
      '--pv-window-radius': `${prefs.windowRadius}px`,
    },
    children: [
      renderTopbar(),
      mobile && !zen
        ? jsx('button', {
            'aria-hidden': drawerOpen ? undefined : true,
            'aria-label': 'Close panels',
            className: `pv-drawer-backdrop${drawerOpen ? ' is-open' : ''}`,
            onClick: () =>
              setPrefs((current) =>
                normalizePrefs({ ...current, sidebar: false, controls: false }, basePrefs)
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
      jsx(ErrorOverlay, {
        errors: runtimeErrorList,
        onDismiss: () => runtimeErrors.dismiss(),
        onReload: () => window.location.reload(),
      }),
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
