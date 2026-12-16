import { jsx, jsxs } from 'react/jsx-runtime'
import { cx } from '../core/utils.js'

function starPath(cx, cy, outer, inner) {
  const points = []
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5
    const radius = index % 2 === 0 ? outer : inner
    const x = (cx + Math.cos(angle) * radius).toFixed(2)
    const y = (cy + Math.sin(angle) * radius).toFixed(2)
    points.push(`${x} ${y}`)
  }
  return `M${points.join(' L')} Z`
}

const TURKISH_STAR = starPath(15.1, 8, 1.7, 0.68)
const CHINESE_STARS = [
  starPath(4.8, 4.2, 2.2, 0.9),
  starPath(8.4, 2.2, 0.75, 0.3),
  starPath(9.2, 4.6, 0.75, 0.3),
  starPath(8.6, 6.9, 0.75, 0.3),
  starPath(7, 8.4, 0.75, 0.3),
]

const FLAGS = {
  en: () => [
    jsx('rect', { fill: '#012169', height: 16, width: 24 }),
    jsx('path', { d: 'M0 0 L24 16 M24 0 L0 16', stroke: '#ffffff', strokeWidth: 3.2 }),
    jsx('path', { d: 'M0 0 L24 16 M24 0 L0 16', stroke: '#c8102e', strokeWidth: 1.4 }),
    jsx('path', { d: 'M12 0 V16 M0 8 H24', stroke: '#ffffff', strokeWidth: 5.2 }),
    jsx('path', { d: 'M12 0 V16 M0 8 H24', stroke: '#c8102e', strokeWidth: 2.8 }),
  ],
  ru: () => [
    jsx('rect', { fill: '#ffffff', height: 5.34, width: 24 }),
    jsx('rect', { fill: '#0039a6', height: 5.33, width: 24, y: 5.34 }),
    jsx('rect', { fill: '#d52b1e', height: 5.33, width: 24, y: 10.67 }),
  ],
  uk: () => [
    jsx('rect', { fill: '#0057b7', height: 16, width: 24 }),
    jsx('rect', { fill: '#ffd700', height: 8, width: 24, y: 8 }),
  ],
  es: () => [
    jsx('rect', { fill: '#aa151b', height: 16, width: 24 }),
    jsx('rect', { fill: '#f1bf00', height: 8, width: 24, y: 4 }),
  ],
  pt: () => [
    jsx('rect', { fill: '#006600', height: 16, width: 9.6 }),
    jsx('rect', { fill: '#ff0000', height: 16, width: 14.4, x: 9.6 }),
    jsx('circle', { cx: 9.6, cy: 8, fill: '#ffcc00', r: 3.2 }),
    jsx('rect', { fill: '#ffffff', height: 4.8, rx: 1, width: 2.6, x: 8.3, y: 5.6 }),
    jsx('rect', { fill: '#003399', height: 3.2, width: 1.4, x: 8.9, y: 6.4 }),
  ],
  de: () => [
    jsx('rect', { fill: '#111111', height: 5.34, width: 24 }),
    jsx('rect', { fill: '#dd0000', height: 5.33, width: 24, y: 5.34 }),
    jsx('rect', { fill: '#ffce00', height: 5.33, width: 24, y: 10.67 }),
  ],
  fr: () => [
    jsx('rect', { fill: '#002395', height: 16, width: 8 }),
    jsx('rect', { fill: '#ffffff', height: 16, width: 8, x: 8 }),
    jsx('rect', { fill: '#ed2939', height: 16, width: 8, x: 16 }),
  ],
  it: () => [
    jsx('rect', { fill: '#009246', height: 16, width: 8 }),
    jsx('rect', { fill: '#ffffff', height: 16, width: 8, x: 8 }),
    jsx('rect', { fill: '#ce2b37', height: 16, width: 8, x: 16 }),
  ],
  tr: () => [
    jsx('rect', { fill: '#e30a17', height: 16, width: 24 }),
    jsx('circle', { cx: 9.2, cy: 8, fill: '#ffffff', r: 3.4 }),
    jsx('circle', { cx: 10.4, cy: 8, fill: '#e30a17', r: 2.7 }),
    jsx('path', { d: TURKISH_STAR, fill: '#ffffff' }),
  ],
  zh: () => [
    jsx('rect', { fill: '#de2910', height: 16, width: 24 }),
    jsx('path', { d: CHINESE_STARS[0], fill: '#ffde00' }),
    ...CHINESE_STARS.slice(1).map((d) => jsx('path', { d, fill: '#ffde00' })),
  ],
  'zh-hant': () => [
    jsx('rect', { fill: '#fe0000', height: 16, width: 24 }),
    jsx('rect', { fill: '#000095', height: 8, width: 12 }),
    jsx('circle', { cx: 6, cy: 4, fill: '#ffffff', r: 2.4 }),
  ],
  ja: () => [
    jsx('rect', { fill: '#ffffff', height: 16, width: 24 }),
    jsx('circle', { cx: 12, cy: 8, fill: '#bc002d', r: 4.2 }),
  ],
  ko: () => [
    jsx('rect', { fill: '#ffffff', height: 16, width: 24 }),
    jsx('circle', { cx: 12, cy: 8, fill: '#cd2e3a', r: 4 }),
    jsx('path', { d: 'M8 8 A4 4 0 0 0 16 8 Z', fill: '#0047a0' }),
    jsx('path', {
      d: 'M2.5 3 H6.5 M2.5 4.4 H6.5 M2.5 5.8 H6.5 M17.5 10.2 H21.5 M17.5 11.6 H21.5 M17.5 13 H21.5',
      stroke: '#1f2328',
      strokeWidth: 0.8,
    }),
  ],
  ar: () => [
    jsx('rect', { fill: '#006c35', height: 16, width: 24 }),
    jsx('path', {
      d: 'M4 6.2 C5.5 5.2 6.5 7.2 8 6.2 C9.5 5.2 10.5 7.2 12 6.2 C13.5 5.2 14.5 7.2 16 6.2 C17.2 5.4 18 5.8 19.5 6.2 M5 9.2 H18',
      fill: 'none',
      stroke: '#ffffff',
      strokeLinecap: 'round',
      strokeWidth: 1,
    }),
    jsx('path', {
      d: 'M5 12 H19 M5 12 L3.6 11.2 M5 12 L3.6 12.8',
      stroke: '#ffffff',
      strokeWidth: 1.1,
    }),
  ],
}

function renderFallback() {
  return [
    jsx('rect', { fill: '#475569', height: 16, width: 24 }),
    jsx('circle', { cx: 12, cy: 8, fill: 'none', r: 5, stroke: '#ffffff', strokeWidth: 1.3 }),
    jsx('ellipse', {
      cx: 12,
      cy: 8,
      fill: 'none',
      rx: 2.2,
      ry: 5,
      stroke: '#ffffff',
      strokeWidth: 1,
    }),
    jsx('path', { d: 'M7 8 H17', stroke: '#ffffff', strokeWidth: 1 }),
  ]
}

export function flagForLocale(locale) {
  const id = String(locale || '').toLowerCase()
  if (FLAGS[id]) return id
  const base = id.split('-')[0]
  return FLAGS[base] ? base : null
}

export function LocaleFlag({ locale, className }) {
  const key = flagForLocale(locale)
  const render = key ? FLAGS[key] : renderFallback
  return jsxs('svg', {
    'aria-hidden': 'true',
    className: cx('pv-flag', className),
    height: 14,
    viewBox: '0 0 24 16',
    width: 21,
    children: render(),
  })
}
