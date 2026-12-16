import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { jsx, jsxs } from 'react/jsx-runtime'
import { LocaleFlag } from './flags.js'
import { ACCENTS, HEIGHT_PRESETS, TEXT_SIZE_PRESETS, accentColorFor } from './preferences.js'
import { icons, Tip } from '../sdk/index.js'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const THEME_CARDS = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export const TEXT_SIZE_OPTIONS = TEXT_SIZE_PRESETS.map((value) => ({
  value,
  label: `${value}%`,
}))

export function ThemePreviewPicker({ value, onChange }) {
  return jsx('div', {
    'aria-label': 'Color mode',
    className: 'pv-theme-picker',
    role: 'group',
    children: THEME_CARDS.map((option) =>
      jsxs(
        'button',
        {
          'aria-pressed': option.value === value,
          className: `pv-theme-card${option.value === value ? ' is-active' : ''}`,
          onClick: () => onChange(option.value),
          type: 'button',
          children: [
            jsxs('span', {
              'aria-hidden': true,
              className: `pv-theme-card__preview pv-theme-card__preview--${option.value}`,
              children: [
                jsxs('span', {
                  className: 'pv-theme-card__pane pv-theme-card__pane--side',
                  children: [
                    jsx('span', { className: 'pv-theme-card__dot' }),
                    jsx('span', { className: 'pv-theme-card__line pv-theme-card__line--short' }),
                  ],
                }),
                jsxs('span', {
                  className: 'pv-theme-card__pane pv-theme-card__pane--main',
                  children: [
                    jsx('span', { className: 'pv-theme-card__line' }),
                    jsx('span', { className: 'pv-theme-card__line pv-theme-card__line--short' }),
                    jsx('span', { className: 'pv-theme-card__pill' }),
                  ],
                }),
              ],
            }),
            jsx('span', { className: 'pv-theme-card__label', children: option.label }),
          ],
        },
        option.value
      )
    ),
  })
}

export function AccentSwatches({ value, onChange, theme = 'light' }) {
  return jsx('div', {
    'aria-label': 'Accent',
    className: 'pv-accent-swatches',
    role: 'group',
    children: ACCENTS.map((accent) =>
      jsx(
        'button',
        {
          'aria-label': `Accent: ${accent.label}`,
          'aria-pressed': accent.id === value,
          className: `pv-accent-swatch${accent.id === value ? ' is-active' : ''}`,
          onClick: () => onChange(accent.id),
          style: { '--pv-swatch': accentColorFor(accent.id, theme) },
          title: accent.label,
          type: 'button',
        },
        accent.id
      )
    ),
  })
}

export const BACKGROUND_OPTIONS = [
  { value: 'plain', label: 'Plain' },
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
]

export const HEIGHT_OPTIONS = HEIGHT_PRESETS.map((preset) => ({
  value: preset.value,
  label: preset.value === 'fit' ? 'Fit' : String(preset.value),
}))

export const SHORTCUTS = [
  { keys: ['B'], label: 'Toggle sidebar' },
  { keys: ['C'], label: 'Toggle controls panel' },
  { keys: ['[', ']'], label: 'Previous / next width preset' },
  { keys: ['−', '+'], label: 'Decrease / increase width by 20 px' },
  { keys: ['T'], label: 'Toggle light and dark theme' },
  { keys: ['F'], label: 'Toggle focus mode' },
  { keys: ['?'], label: 'Show keyboard shortcuts' },
  { keys: ['Esc'], label: 'Close dialog or exit focus mode' },
]

export function presetIcon(preset) {
  if (preset.value === 'full') return icons.Maximize
  if (preset.value <= 480) return icons.Smartphone
  if (preset.value <= 720) return icons.Tablet
  return icons.Monitor
}

export async function writeClipboard(text) {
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

export function IconButton({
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

export function Segmented({ options, value, onChange, label, compact = false }) {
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

export function SelectControl({ label, value, options, onChange, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState(null)
  const [menuWidth, setMenuWidth] = useState(240)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  const list = Array.isArray(options) ? options : []
  const selectedIndex = Math.max(
    0,
    list.findIndex((option) => String(option.value) === String(value))
  )
  const selectedOption = list[selectedIndex] || list[0] || null
  const activeOption = list[activeIndex] || selectedOption

  const close = (focusTrigger = false) => {
    setOpen(false)
    setMenuPosition(null)
    if (focusTrigger && triggerRef.current) triggerRef.current.focus()
  }

  const openMenu = () => {
    if (disabled || !list.length) return
    setActiveIndex(selectedIndex)
    if (typeof window !== 'undefined' && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      setMenuWidth(Math.round(Math.min(Math.max(rect.width, 180), window.innerWidth - 16)))
    }
    setMenuPosition(null)
    setOpen(true)
  }

  const choose = (option) => {
    if (!option || option.disabled) return
    onChange?.(option.value)
    close(true)
  }

  useIsomorphicLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return undefined
    const update = () => {
      const trigger = triggerRef.current
      const menu = menuRef.current
      if (!trigger || !menu) return
      const triggerRect = trigger.getBoundingClientRect()
      if (
        triggerRect.bottom < 0 ||
        triggerRect.top > window.innerHeight ||
        triggerRect.right < 0 ||
        triggerRect.left > window.innerWidth
      ) {
        close()
        return
      }
      const menuRect = menu.getBoundingClientRect()
      const margin = 8
      const gap = 4
      const width = Math.min(
        Math.max(triggerRect.width, 180),
        Math.max(180, window.innerWidth - margin * 2)
      )
      let top = triggerRect.bottom + gap
      if (top + menuRect.height > window.innerHeight - margin) {
        top = triggerRect.top - gap - menuRect.height
      }
      top = Math.min(
        Math.max(top, margin),
        Math.max(margin, window.innerHeight - menuRect.height - margin)
      )
      const left = Math.min(
        Math.max(triggerRect.left, margin),
        Math.max(margin, window.innerWidth - width - margin)
      )
      setMenuPosition((current) =>
        current && current.top === top && current.left === left && current.width === width
          ? current
          : { top, left, width }
      )
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, menuWidth, list.length])

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined
    const onDown = (event) => {
      const target = event.target
      if (rootRef.current && rootRef.current.contains(target)) return
      if (menuRef.current && menuRef.current.contains(target)) return
      close()
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(true)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const onTriggerKeyDown = (event) => {
    if (disabled) return
    const key = event.key
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openMenu()
        return
      }
      setActiveIndex((current) => {
        if (!list.length) return 0
        const direction = key === 'ArrowDown' ? 1 : -1
        return (current + direction + list.length) % list.length
      })
      return
    }
    if (key === 'Home' && open) {
      event.preventDefault()
      setActiveIndex(0)
      return
    }
    if (key === 'End' && open) {
      event.preventDefault()
      setActiveIndex(Math.max(0, list.length - 1))
      return
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault()
      if (open) choose(activeOption)
      else openMenu()
      return
    }
    if (key === 'Tab' && open) close()
  }

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          jsx('div', {
            'aria-label': label,
            className: 'pv-select-shell__menu',
            ref: menuRef,
            role: 'listbox',
            style: {
              left: menuPosition ? `${menuPosition.left}px` : 0,
              top: menuPosition ? `${menuPosition.top}px` : 0,
              width: menuPosition ? `${menuPosition.width}px` : `${menuWidth}px`,
              visibility: menuPosition ? undefined : 'hidden',
            },
            children: list.map((option, index) => {
              const selected = String(option.value) === String(value)
              const active = index === activeIndex
              return jsxs(
                'button',
                {
                  'aria-selected': selected,
                  className: `pv-select-shell__option${selected ? ' is-selected' : ''}${active ? ' is-active' : ''}`,
                  disabled: option.disabled,
                  onClick: () => choose(option),
                  onMouseEnter: () => setActiveIndex(index),
                  role: 'option',
                  type: 'button',
                  children: [
                    option.flag
                      ? jsx(LocaleFlag, {
                          className: 'pv-select-shell__flag',
                          locale: option.flag,
                        })
                      : null,
                    jsx('span', {
                      className: 'pv-select-shell__option-label',
                      children: option.label,
                    }),
                    selected
                      ? jsx(icons.Check, { size: 13, className: 'pv-select-shell__check' })
                      : null,
                  ].filter(Boolean),
                },
                String(option.value)
              )
            }),
          }),
          document.body
        )
      : null

  return jsxs('label', {
    className: 'pv-field',
    children: [
      jsx('span', { className: 'pv-field__label', children: label }),
      jsxs('span', {
        className: 'pv-select-shell',
        ref: rootRef,
        children: [
          jsxs('button', {
            'aria-expanded': open,
            'aria-haspopup': 'listbox',
            'aria-label': label,
            className: 'pv-select-shell__trigger',
            disabled,
            onClick: () => {
              if (open) close()
              else openMenu()
            },
            onKeyDown: onTriggerKeyDown,
            ref: triggerRef,
            type: 'button',
            children: [
              selectedOption && selectedOption.flag
                ? jsx(LocaleFlag, {
                    className: 'pv-select-shell__flag',
                    locale: selectedOption.flag,
                  })
                : null,
              jsx('span', {
                className: 'pv-select-shell__value',
                children: selectedOption ? selectedOption.label : '',
              }),
              jsx('span', {
                className: 'pv-select-shell__chevron',
                children: jsx(icons.ChevronDown, { size: 13 }),
              }),
            ].filter(Boolean),
          }),
          menu,
        ],
      }),
    ],
  })
}

export function NumberInput({ value, min, max, suffix, ariaLabel, onCommit }) {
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

export function Toggle({ checked, onChange, label }) {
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

export function Slider({ value, min, max, step = 1, onChange, ariaLabel, className }) {
  const safeMin = Number(min)
  const safeMax = Math.max(safeMin, Number(max))
  const safeValue = Math.min(Math.max(Number(value), safeMin), safeMax)
  const progress = safeMax === safeMin ? 0 : ((safeValue - safeMin) / (safeMax - safeMin)) * 100
  return jsx('input', {
    'aria-label': ariaLabel,
    className: `pv-range${className ? ` ${className}` : ''}`,
    max: safeMax,
    min: safeMin,
    onChange: (event) => onChange?.(Number(event.target.value)),
    step,
    style: { '--pv-range-progress': `${progress}%` },
    type: 'range',
    value: safeValue,
  })
}

export function ShortcutsDialog({ onClose }) {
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
