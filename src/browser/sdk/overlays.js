import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { jsx, jsxs } from 'react/jsx-runtime'
import { cx } from '../core/utils.js'
import { icons } from './icons.js'
import { Button } from './primitives.js'
import { computeTooltipPosition } from './tooltip-position.js'
import { resolveOverlayRoot } from './overlay-root.js'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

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
    resolveOverlayRoot() || document.body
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
    resolveOverlayRoot() || document.body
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

// -- tooltips ---------------------------------------------------------------

function TipBubble({ label, placement, children }) {
  const anchorRef = useRef(null)
  const bubbleRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState(null)
  const tooltipId = useId()

  const show = useCallback(() => setOpen(true), [])
  const hide = useCallback(() => {
    setOpen(false)
    setPosition(null)
  }, [])

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current
    const bubble = bubbleRef.current
    if (!anchor || !bubble || typeof window === 'undefined') return
    const triggerRect = anchor.getBoundingClientRect()
    const offscreen =
      triggerRect.bottom < 0 ||
      triggerRect.top > window.innerHeight ||
      triggerRect.right < 0 ||
      triggerRect.left > window.innerWidth
    if (offscreen) {
      setPosition(null)
      return
    }
    const bubbleRect = bubble.getBoundingClientRect()
    const next = computeTooltipPosition(
      triggerRect,
      { width: bubbleRect.width, height: bubbleRect.height },
      {
        placement,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      }
    )
    setPosition((current) =>
      current &&
      current.top === next.top &&
      current.left === next.left &&
      current.side === next.side
        ? current
        : next
    )
  }, [placement])

  useIsomorphicLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return undefined
    updatePosition()
    const onReflow = () => updatePosition()
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open, label, updatePosition])

  return jsxs('span', {
    className: cx('pv-tip', placement !== 'top' && `pv-tip--${placement}`),
    ref: anchorRef,
    onBlur: hide,
    onFocus: show,
    onKeyDown: (event) => {
      if (event.key === 'Escape') hide()
    },
    onMouseEnter: show,
    onMouseLeave: hide,
    children: [
      children,
      open && typeof document !== 'undefined'
        ? createPortal(
            jsx('span', {
              'aria-hidden': 'true',
              className: 'pv-tooltip',
              id: tooltipId,
              ref: bubbleRef,
              role: 'tooltip',
              style: position
                ? { left: `${position.left}px`, top: `${position.top}px` }
                : { left: 0, top: 0, visibility: 'hidden' },
              children: label,
            }),
            document.body
          )
        : null,
    ].filter(Boolean),
  })
}

export function Tip({ label, children, placement = 'top' }) {
  if (!label) return children
  return jsx(TipBubble, { label, placement, children })
}
