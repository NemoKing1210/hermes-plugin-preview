import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { jsx, jsxs } from 'react/jsx-runtime'
import { $locale, $route, atom, pushToast } from './state.js'

export { atom }

export function useValue(store) {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}

// -- icons ------------------------------------------------------------------

const ICON_PATHS = {
  AlertTriangle: [
    'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
    'M12 9v4',
    'M12 17h.01',
  ],
  Archive: ['M3 3h18v4H3z', 'M5 7v13h14V7', 'M10 12h4'],
  BarChart3: ['M3 3v18h18', 'M8 17v-5', 'M13 17V7', 'M18 17v-9'],
  Check: ['M20 6 9 17l-5-5'],
  CheckCircle2: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'],
  CircleIcon: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
  Clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 6v6l4 2'],
  Cloud: ['M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'],
  Copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  CreditCard: ['M2 5h20v14H2z', 'M2 10h20'],
  Layers3: ['M12 2 2 7l10 5 10-5-10-5Z', 'm2 17 10 5 10-5', 'm2 12 10 5 10-5'],
  MoreHorizontal: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  Pause: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
  Pencil: ['M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
  Play: ['m5 3 14 9-14 9Z'],
  Plus: ['M12 5v14', 'M5 12h14'],
  RefreshCw: [
    'M3 12a9 9 0 0 1 15-6.7L21 8',
    'M21 3v5h-5',
    'M21 12a9 9 0 0 1-15 6.7L3 16',
    'M3 21v-5h5',
  ],
  Send: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
  Settings: [
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
  ],
  Trash2: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'],
  // Preview shell chrome
  Calendar: [
    'M8 2v4',
    'M16 2v4',
    'M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  ],
  Info: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', 'M12 16v-4', 'M12 8h.01'],
  Keyboard: [
    'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z',
    'M6 10h.01',
    'M10 10h.01',
    'M14 10h.01',
    'M18 10h.01',
    'M6 14h.01',
    'M18 14h.01',
    'M10 14h4',
  ],
  Maximize: [
    'M8 3H5a2 2 0 0 0-2 2v3',
    'M21 8V5a2 2 0 0 0-2-2h-3',
    'M3 16v3a2 2 0 0 0 2 2h3',
    'M16 21h3a2 2 0 0 0 2-2v-3',
  ],
  Minimize: [
    'M8 3v3a2 2 0 0 1-2 2H3',
    'M21 8h-3a2 2 0 0 1-2-2V3',
    'M3 16h3a2 2 0 0 1 2 2v3',
    'M16 21v-3a2 2 0 0 1 2-2h3',
  ],
  Minus: ['M5 12h14'],
  Monitor: ['M2 4h20v12H2z', 'M8 20h8', 'M12 16v4'],
  PanelLeft: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', 'M9 3v18'],
  PanelRight: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', 'M15 3v18'],
  RotateCcw: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  Smartphone: [
    'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z',
    'M12 18h.01',
  ],
  Tablet: ['M5 2h14a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z', 'M12 18h.01'],
  X: ['M18 6 6 18', 'm6 6 12 12'],
  // Preview shell chrome
  Search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm21 21-4.35-4.35'],
  ChevronDown: ['m6 9 6 6 6-6'],
  Moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
  Sun: [
    'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
    'M12 1v2',
    'M12 21v2',
    'M4.22 4.22l1.42 1.42',
    'M18.36 18.36l1.42 1.42',
    'M1 12h2',
    'M21 12h2',
    'M4.22 19.78l1.42-1.42',
    'M18.36 5.64l1.42-1.42',
  ],
}

function makeIconFromPaths(name, paths) {
  function Icon({ size = 16, className, style, ...rest }) {
    return jsx('svg', {
      'aria-hidden': 'true',
      className,
      fill: 'none',
      height: size,
      stroke: 'currentColor',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      strokeWidth: 1.8,
      style,
      viewBox: '0 0 24 24',
      width: size,
      xmlns: 'http://www.w3.org/2000/svg',
      ...rest,
      children: paths.map((d) => jsx('path', { d }, d)),
    })
  }
  Icon.displayName = `Icon${name}`
  return Icon
}

function makeIcon(name) {
  return makeIconFromPaths(name, ICON_PATHS[name] || ICON_PATHS.CircleIcon)
}

export const icons = Object.fromEntries(
  Object.keys(ICON_PATHS).map((name) => [name, makeIcon(name)])
)

const BASE_ICONS = { ...icons }

export function Codicon({ name, size, spinning = false, className, style, ...rest }) {
  return jsx('i', {
    'aria-hidden': 'true',
    className: cx('codicon', `codicon-${name}`, spinning && 'codicon-modifier-spin', className),
    style: { ...(size != null && size !== '' ? { fontSize: size } : {}), ...style },
    ...rest,
  })
}

// -- query layer ------------------------------------------------------------

const queryCache = new Map()
const activeQueries = new Map()

function publishQuery(key, next) {
  queryCache.set(key, next)
  const entries = activeQueries.get(key)
  if (!entries) return
  for (const entry of entries) entry.listener(next)
}

function keyMatches(queryKey, prefix) {
  if (prefix === undefined) return true
  const target = Array.isArray(prefix) ? prefix : [prefix]
  if (!Array.isArray(queryKey) || queryKey.length < target.length) return false
  for (let index = 0; index < target.length; index += 1) {
    if (JSON.stringify(queryKey[index]) !== JSON.stringify(target[index])) return false
  }
  return true
}

export const queryClient = {
  invalidateQueries(filters = {}) {
    const prefix =
      filters && Object.prototype.hasOwnProperty.call(filters, 'queryKey')
        ? filters.queryKey
        : undefined
    const calls = []
    for (const [rawKey, entries] of activeQueries.entries()) {
      let parsed
      try {
        parsed = JSON.parse(rawKey)
      } catch {
        continue
      }
      if (!keyMatches(parsed, prefix)) continue
      const first = entries.values().next().value
      if (first) calls.push(first.refetch())
    }
    return Promise.all(calls)
  },
  setQueryData(key, updater) {
    const rawKey = JSON.stringify(key)
    const previous = queryCache.get(rawKey)?.data
    const next = typeof updater === 'function' ? updater(previous) : updater
    publishQuery(rawKey, { data: next, error: null, isPending: false })
    return next
  },
}

export function useQuery({ queryKey, queryFn, enabled = true, refetchInterval }) {
  const key = JSON.stringify(queryKey)
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const fnRef = useRef(queryFn)
  fnRef.current = queryFn
  const intervalRef = useRef(refetchInterval)
  intervalRef.current = refetchInterval

  const [state, setState] = useState(() => {
    const cached = queryCache.get(key)
    return cached
      ? { key, ...cached }
      : { key, data: undefined, error: null, isPending: Boolean(enabled) }
  })

  const refetch = useCallback(async () => {
    if (!enabledRef.current) return undefined
    try {
      const data = await fnRef.current()
      const next = { data, error: null, isPending: false }
      publishQuery(key, next)
      return data
    } catch (error) {
      const previous = queryCache.get(key) || { data: undefined, isPending: false }
      publishQuery(key, { ...previous, error, isPending: false })
      return undefined
    }
  }, [key])

  useEffect(() => {
    const entry = { listener: (next) => setState({ key, ...next }), refetch }
    if (!activeQueries.has(key)) activeQueries.set(key, new Set())
    activeQueries.get(key).add(entry)
    const cached = queryCache.get(key)
    if (cached) setState({ key, ...cached })
    return () => {
      const entries = activeQueries.get(key)
      if (!entries) return
      entries.delete(entry)
      if (!entries.size) activeQueries.delete(key)
    }
  }, [key, refetch])

  useEffect(() => {
    if (!enabled) return undefined
    if (!queryCache.has(key)) {
      setState((current) => ({ ...current, key, isPending: true }))
    }
    let cancelled = false
    let timer = null
    const schedule = () => {
      if (cancelled) return
      const interval =
        typeof intervalRef.current === 'function'
          ? intervalRef.current({ state: { data: queryCache.get(key)?.data } })
          : intervalRef.current
      if (interval) {
        timer = setTimeout(async () => {
          if (cancelled) return
          await refetch()
          schedule()
        }, interval)
      }
    }
    const run = async () => {
      if (cancelled) return
      await refetch()
      schedule()
    }
    void run()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [key, enabled, refetch])

  const current =
    state.key === key
      ? state
      : queryCache.has(key)
        ? { key, ...queryCache.get(key) }
        : { key, data: undefined, error: null, isPending: Boolean(enabled) }

  return {
    data: current.data,
    error: current.error,
    isPending: Boolean(current.isPending),
    refetch,
  }
}

// -- i18n -------------------------------------------------------------------

function lookup(catalog, key) {
  let cursor = catalog
  for (const part of String(key).split('.')) {
    if (
      cursor &&
      typeof cursor === 'object' &&
      Object.prototype.hasOwnProperty.call(cursor, part)
    ) {
      cursor = cursor[part]
    } else {
      return undefined
    }
  }
  return typeof cursor === 'string' ? cursor : undefined
}

let configuredBundles = {}

export function translate(locale, key) {
  return lookup(configuredBundles[locale], key) ?? lookup(configuredBundles.en, key) ?? key
}

export function usePluginI18n() {
  const locale = useValue($locale)
  return useMemo(() => (key) => translate(locale, key), [locale])
}

export function useI18n() {
  const locale = useValue($locale)
  return { locale }
}

// -- host -------------------------------------------------------------------

export function pluginSettingsHref(pluginId, page) {
  const params = new URLSearchParams({ tab: 'plugins', plugin: String(pluginId || '') })
  if (page) params.set('ppage', String(page))
  return `/settings?${params.toString()}`
}

const defaultHost = {
  notify({ kind, message } = {}) {
    pushToast(kind, message)
  },
  navigate(path) {
    const url = new URL(String(path || '/'), 'http://preview.local')
    if (url.pathname.startsWith('/settings')) {
      const section = url.searchParams.get('ppage') || 'account'
      $route.set({ view: 'settings', section })
      return
    }
    $route.set({ view: 'page', section: 'general' })
  },
  openExternal(url) {
    if (!url) return false
    try {
      window.open(String(url), '_blank', 'noopener,noreferrer')
    } catch {
      return false
    }
    return true
  },
}

export const host = { ...defaultHost }

function resetHost(overrides = {}) {
  for (const key of Object.keys(host)) {
    if (!Object.prototype.hasOwnProperty.call(defaultHost, key)) delete host[key]
  }
  Object.assign(host, defaultHost)
  if (overrides && typeof overrides === 'object') {
    for (const [key, value] of Object.entries(overrides)) {
      if (value !== undefined) host[key] = value
    }
  }
}

function resetIcons(extraIcons = {}) {
  for (const key of Object.keys(icons)) {
    if (!Object.prototype.hasOwnProperty.call(BASE_ICONS, key)) delete icons[key]
  }
  Object.assign(icons, BASE_ICONS)
  if (extraIcons && typeof extraIcons === 'object') {
    for (const [name, spec] of Object.entries(extraIcons)) {
      if (typeof spec === 'function') {
        icons[name] = spec
      } else if (Array.isArray(spec)) {
        icons[name] = makeIconFromPaths(name, spec)
      } else if (spec && Array.isArray(spec.paths)) {
        icons[name] = makeIconFromPaths(name, spec.paths)
      }
    }
  }
}

export function configureSdk({
  bundles = {},
  host: hostOverrides = {},
  icons: extraIcons = {},
} = {}) {
  configuredBundles = bundles && typeof bundles === 'object' ? bundles : {}
  resetHost(hostOverrides)
  resetIcons(extraIcons)
}

// -- buttons / badges / controls -------------------------------------------

export function Button({
  variant = 'default',
  size = 'default',
  className,
  children,
  type = 'button',
  loading = false,
  asChild = false,
  ...rest
}) {
  if (asChild && isValidElement(children)) {
    return cloneElement(children, { className: cx(children.props.className, className) })
  }
  return jsxs('button', {
    ...rest,
    className: cx(
      'pv-btn',
      `pv-btn--${variant}`,
      `pv-btn--${size}`,
      loading && 'is-loading',
      className
    ),
    type,
    children: [children, loading ? jsx('span', { className: 'pv-spinner' }) : null],
  })
}

export function Badge({ variant = 'default', size = 'default', className, children, ...rest }) {
  return jsx('span', {
    ...rest,
    className: cx('pv-badge', `pv-badge--${variant}`, `pv-badge--${size}`, className),
    children,
  })
}

export function Tip({ label, children, placement = 'top' }) {
  if (!label) return children
  return jsx('span', {
    className: cx('pv-tip', placement !== 'top' && `pv-tip--${placement}`),
    'data-tip': label,
    children,
  })
}

export function Input({ className, ...rest }) {
  return jsx('input', { ...rest, className: cx('pv-input', className) })
}

export function Textarea({ className, ...rest }) {
  return jsx('textarea', { ...rest, className: cx('pv-textarea', className) })
}

export function Switch({ checked, onCheckedChange, size = 'default', className, ...rest }) {
  return jsx('button', {
    ...rest,
    'aria-checked': Boolean(checked),
    className: cx(
      'pv-switch',
      size === 'xs' && 'pv-switch--xs',
      checked && 'is-checked',
      className
    ),
    onClick: (event) => {
      rest.onClick?.(event)
      onCheckedChange?.(!checked)
    },
    role: 'switch',
    type: 'button',
    children: jsx('span', { className: 'pv-switch__knob' }),
  })
}

export function SearchField({
  value,
  onChange,
  onClear,
  placeholder,
  containerClassName,
  inputRef,
  ...rest
}) {
  return jsxs('div', {
    className: cx('pv-search', containerClassName),
    children: [
      jsx(Codicon, { name: 'search', size: 14, className: 'pv-search__icon' }),
      jsx('input', {
        ...rest,
        'aria-label': rest['aria-label'] || placeholder,
        className: 'pv-search__input',
        onChange: (event) => onChange?.(event.target.value),
        placeholder,
        ref: inputRef,
        type: 'search',
        value: value || '',
      }),
      value
        ? jsx(Button, {
            'aria-label': 'Clear',
            className: 'pv-search__clear',
            onClick: () => onClear?.(),
            size: 'icon-xs',
            variant: 'ghost',
            children: '×',
          })
        : null,
    ].filter(Boolean),
  })
}

export function SegmentedControl({ options = [], value, onChange, className, disabled = false }) {
  return jsx('div', {
    className: cx('pv-segmented', disabled && 'is-disabled', className),
    role: 'group',
    children: options.map((option) => {
      const Icon = option.icon
      const active = String(option.id) === String(value)
      return jsxs(
        'button',
        {
          'aria-pressed': active,
          className: cx('pv-segmented__item', active && 'is-active'),
          disabled,
          onClick: () => onChange?.(option.id),
          type: 'button',
          children: [
            Icon ? jsx(Icon, { size: 12 }) : null,
            jsx('span', { children: option.label }),
          ].filter(Boolean),
        },
        option.id
      )
    }),
  })
}

// -- select -----------------------------------------------------------------

function collectSelectItems(node, out = []) {
  Children.forEach(node, (child) => {
    if (!child) return
    if (Array.isArray(child)) {
      collectSelectItems(child, out)
      return
    }
    if (!isValidElement(child)) return
    if (child.type === SelectItem) {
      out.push({ value: child.props.value, label: child.props.children })
      return
    }
    if (child.props && child.props.children !== undefined) {
      collectSelectItems(child.props.children, out)
    }
  })
  return out
}

const SelectContext = createContext(null)

export function Select({ value, onValueChange, children, disabled = false }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const options = useMemo(() => collectSelectItems(children), [children])
  const selected = options.find((option) => String(option.value) === String(value))
  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return jsx(SelectContext.Provider, {
    value: { selected, open, setOpen, options, onValueChange, disabled },
    children: jsxs('div', {
      className: 'pv-select',
      ref: rootRef,
      children: [
        children,
        open
          ? jsx('div', {
              className: 'pv-select__menu',
              role: 'listbox',
              children: options.map((option) =>
                jsx(
                  'button',
                  {
                    'aria-selected': String(option.value) === String(value),
                    className: cx(
                      'pv-select__option',
                      String(option.value) === String(value) && 'is-selected'
                    ),
                    onClick: () => {
                      onValueChange?.(option.value)
                      setOpen(false)
                    },
                    role: 'option',
                    type: 'button',
                    children: option.label,
                  },
                  String(option.value)
                )
              ),
            })
          : null,
      ].filter(Boolean),
    }),
  })
}

export function SelectTrigger({ className, children }) {
  const ctx = useContext(SelectContext)
  return jsx('button', {
    'aria-expanded': Boolean(ctx?.open),
    'aria-haspopup': 'listbox',
    className: cx('pv-select__trigger', className),
    disabled: ctx?.disabled,
    onClick: () => ctx?.setOpen(!ctx.open),
    type: 'button',
    children: jsxs('span', {
      className: 'pv-select__value-wrap',
      children: [children, jsx(icons.ChevronDown, { size: 13, className: 'pv-select__chevron' })],
    }),
  })
}

export function SelectValue() {
  const ctx = useContext(SelectContext)
  return jsx('span', { className: 'pv-select__value', children: ctx?.selected?.label ?? '' })
}

export function SelectContent() {
  return null
}

export function SelectItem() {
  return null
}

// -- tabs -------------------------------------------------------------------

const TabsContext = createContext({ value: '', onValueChange: () => {} })

export function Tabs({ value, onValueChange, className, children }) {
  return jsx(TabsContext.Provider, {
    value: { value, onValueChange: onValueChange || (() => {}) },
    children: jsx('div', { className: cx('pv-tabs', className), children }),
  })
}

export function TabsList({ className, children }) {
  return jsx('div', { className: cx('pv-tabs-list', className), role: 'tablist', children })
}

export function TabsTrigger({ value, className, children }) {
  const ctx = useContext(TabsContext)
  const active = ctx.value === value
  return jsx('button', {
    'aria-selected': active,
    className: cx('pv-tabs-trigger', active && 'is-active', className),
    'data-state': active ? 'active' : 'inactive',
    onClick: () => ctx.onValueChange(value),
    role: 'tab',
    type: 'button',
    children,
  })
}

// -- dialogs ----------------------------------------------------------------

const DialogContext = createContext({ open: false, setOpen: () => {} })

export function Dialog({ open, onOpenChange, children }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onOpenChange?.(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])
  return jsx(DialogContext.Provider, {
    value: { open, setOpen: (value) => onOpenChange?.(value) },
    children,
  })
}

export function DialogContent({ className, children }) {
  const ctx = useContext(DialogContext)
  if (!ctx.open) return null
  return createPortal(
    jsx('div', {
      className: 'pv-dialog-backdrop',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) ctx.setOpen(false)
      },
      children: jsx('div', {
        'aria-modal': 'true',
        className: cx('pv-dialog', className),
        role: 'dialog',
        children,
      }),
    }),
    document.body
  )
}

export function DialogHeader({ children }) {
  return jsx('div', { className: 'pv-dialog__header', children })
}

export function DialogTitle({ children }) {
  return jsx('h2', { className: 'pv-dialog__title', children })
}

export function DialogDescription({ children }) {
  return jsx('p', { className: 'pv-dialog__description', children })
}

export function DialogFooter({ children }) {
  return jsx('div', { className: 'pv-dialog__footer', children })
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  busyLabel,
  destructive = false,
  onClose,
  onConfirm,
  children,
}) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  useEffect(() => {
    if (open) {
      setBusy(false)
      setFailure('')
    }
  }, [open])
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])
  if (!open) return null
  const submit = async () => {
    setBusy(true)
    setFailure('')
    try {
      await onConfirm?.()
      onClose?.()
    } catch (err) {
      setFailure(err?.message || 'Request failed')
    } finally {
      setBusy(false)
    }
  }
  return createPortal(
    jsx('div', {
      className: 'pv-dialog-backdrop',
      onMouseDown: (event) => {
        if (event.target === event.currentTarget && !busy) onClose?.()
      },
      children: jsxs('div', {
        'aria-modal': 'true',
        className: 'pv-dialog pv-dialog--confirm',
        role: 'alertdialog',
        children: [
          jsx('div', {
            className: 'pv-dialog__header',
            children: jsx('h2', { className: 'pv-dialog__title', children: title }),
          }),
          description
            ? jsx('p', { className: 'pv-dialog__description', children: description })
            : null,
          children ? jsx('div', { className: 'pv-dialog__body', children }) : null,
          failure ? jsx('p', { className: 'hg-error', role: 'alert', children: failure }) : null,
          jsxs('div', {
            className: 'pv-dialog__footer',
            children: [
              jsx(Button, {
                disabled: busy,
                onClick: onClose,
                variant: 'ghost',
                children: 'Cancel',
              }),
              jsx(Button, {
                disabled: busy,
                onClick: () => void submit(),
                variant: destructive ? 'destructive' : 'default',
                children: busy ? busyLabel || confirmLabel : confirmLabel,
              }),
            ],
          }),
        ].filter(Boolean),
      }),
    }),
    document.body
  )
}

// -- dropdown menu ----------------------------------------------------------

const DropdownContext = createContext({ open: false, setOpen: () => {} })

export function DropdownMenu({ children }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return jsx(DropdownContext.Provider, {
    value: { open, setOpen },
    children: jsx('div', { className: 'pv-dropdown', ref: rootRef, children }),
  })
}

export function DropdownMenuTrigger({ asChild, children }) {
  const ctx = useContext(DropdownContext)
  if (asChild && isValidElement(children)) {
    return cloneElement(children, {
      'aria-expanded': Boolean(ctx.open),
      'aria-haspopup': 'menu',
      onClick: (event) => {
        children.props.onClick?.(event)
        ctx.setOpen(!ctx.open)
      },
    })
  }
  return jsx('button', {
    'aria-expanded': Boolean(ctx.open),
    'aria-haspopup': 'menu',
    onClick: () => ctx.setOpen(!ctx.open),
    type: 'button',
    children,
  })
}

export function DropdownMenuContent({ className, children, align = 'start' }) {
  const ctx = useContext(DropdownContext)
  if (!ctx.open) return null
  return jsx('div', {
    className: cx('pv-menu', align === 'end' && 'pv-menu--end', className),
    role: 'menu',
    children,
  })
}

export function DropdownMenuItem({ onSelect, className, children, disabled }) {
  const ctx = useContext(DropdownContext)
  return jsx('button', {
    className: cx('pv-menu__item', className),
    disabled,
    onClick: (event) => {
      onSelect?.(event)
      ctx.setOpen(false)
    },
    role: 'menuitem',
    type: 'button',
    children,
  })
}

export function DropdownMenuSeparator() {
  return jsx('div', { className: 'pv-menu__separator', role: 'separator' })
}

// -- states / layout --------------------------------------------------------

export function EmptyState({ title, description }) {
  return jsxs('div', {
    className: 'pv-empty',
    children: [
      jsx('div', { className: 'pv-empty__title', children: title }),
      description
        ? jsx('div', { className: 'pv-empty__description', children: description })
        : null,
    ].filter(Boolean),
  })
}

export function ErrorState({ title, description, children }) {
  return jsxs('div', {
    className: 'pv-error-state',
    children: [
      jsx(icons.AlertTriangle, { size: 28, className: 'pv-error-state__icon' }),
      jsx('h2', { className: 'pv-error-state__title', children: title }),
      description
        ? jsx('p', { className: 'pv-error-state__description', children: description })
        : null,
      children ? jsx('div', { className: 'pv-error-state__actions', children }) : null,
    ].filter(Boolean),
  })
}

export function Skeleton({ style, className }) {
  return jsx('div', { className: cx('pv-skeleton', className), style })
}

export function Separator() {
  return jsx('hr', { className: 'pv-separator' })
}

export function Loader({ className, label }) {
  return jsx('span', {
    'aria-label': label,
    'aria-hidden': label ? undefined : 'true',
    className: cx('pv-spinner', className),
    role: label ? 'status' : undefined,
  })
}

const PopoverContext = createContext({ open: false, setOpen: () => {} })

export function Popover({ children }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return jsx(PopoverContext.Provider, {
    value: { open, setOpen },
    children: jsx('div', { className: 'pv-dropdown', ref: rootRef, children }),
  })
}

export function PopoverTrigger({ asChild, children }) {
  const ctx = useContext(PopoverContext)
  if (asChild && isValidElement(children)) {
    return cloneElement(children, {
      'aria-expanded': Boolean(ctx.open),
      'aria-haspopup': 'dialog',
      onClick: (event) => {
        children.props.onClick?.(event)
        ctx.setOpen(!ctx.open)
      },
    })
  }
  return jsx('button', {
    'aria-expanded': Boolean(ctx.open),
    'aria-haspopup': 'dialog',
    onClick: () => ctx.setOpen(!ctx.open),
    type: 'button',
    children,
  })
}

export function PopoverContent({ className, children, align = 'start' }) {
  const ctx = useContext(PopoverContext)
  if (!ctx.open) return null
  return jsx('div', {
    className: cx('pv-menu pv-popover', align === 'end' && 'pv-menu--end', className),
    role: 'dialog',
    children,
  })
}

export function ScrollArea({ children, style, className }) {
  return jsx('div', { className: cx('pv-scroll', className), style, children })
}

export function RowButton({ className, children, type = 'button', ...rest }) {
  return jsx('button', { ...rest, className: cx('pv-row-button', className), type, children })
}

export function ListRow({ title, description, hint, action, below, wide = false, className }) {
  return jsx('div', {
    className: cx('pv-list-row', wide && 'pv-list-row--wide', className),
    children: jsxs('div', {
      className: 'pv-list-row__grid',
      children: [
        jsxs('div', {
          className: 'pv-list-row__main',
          children: [
            jsxs('div', {
              className: 'pv-list-row__title-row',
              children: [
                jsx('span', { className: 'pv-list-row__title', children: title }),
                wide && action
                  ? jsx('div', { className: 'pv-list-row__action-wide', children: action })
                  : null,
              ].filter(Boolean),
            }),
            description
              ? jsx('div', { className: 'pv-list-row__description', children: description })
              : null,
            hint ? jsx('div', { className: 'pv-list-row__hint', children: hint }) : null,
            below || null,
          ].filter(Boolean),
        }),
        !wide && action ? jsx('div', { className: 'pv-list-row__action', children: action }) : null,
      ].filter(Boolean),
    }),
  })
}

export function ToggleRow({ checked, description, label, onChange, disabled, hint, id }) {
  return jsx(ListRow, {
    title: label,
    description,
    hint,
    id,
    action: jsx(Switch, {
      'aria-label': label,
      checked,
      disabled,
      onCheckedChange: onChange,
    }),
  })
}

export function WorkspacePageHeaderControl({ children }) {
  return jsx('div', {
    className: 'pv-page-header-host',
    'data-panel-page-header': '',
    children: jsx('div', { 'data-slot': 'pane-tab', children }),
  })
}

// -- contribution areas (for index.js compatibility) ------------------------

export const COMPOSER_AREAS = { actions: 'composer.actions' }
export const PALETTE_AREA = 'palette'
export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'sidebarNav'
export const TRANSCRIPT_DIRECTIVE_AREA = 'transcript.directive'
