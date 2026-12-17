import { jsx } from 'react/jsx-runtime'
import { cx } from '../core/utils.js'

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
  RotateCw: ['M21 12a9 9 0 1 0-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5'],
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

export function makeIconFromPaths(name, paths) {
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

export function resetIcons(extraIcons = {}) {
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
