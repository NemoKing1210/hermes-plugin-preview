import { cloneElement, isValidElement } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { cx } from '../core/utils.js'
import { Codicon, icons } from './icons.js'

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
