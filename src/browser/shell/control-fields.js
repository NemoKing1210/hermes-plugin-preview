import { useEffect, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { isControlDisabled, isControlVisible, STATIC_CONTROL_TYPES } from '../core/controls.js'
import { GroupBody, GroupHeader } from './group-section.js'

function cloneClean(value) {
  if (Array.isArray(value)) return value.map(cloneClean)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (key === '__proto__') continue
      out[key] = cloneClean(item)
    }
    return out
  }
  return value
}

export function parseJsonDraft(text) {
  try {
    return { ok: true, value: cloneClean(JSON.parse(text)) }
  } catch {
    return { ok: false, error: 'Invalid JSON' }
  }
}

export function runControlAction(control, { values = {}, context = {}, onChange, actionFn } = {}) {
  const handler = actionFn || (control && control.onClick)
  if (typeof handler !== 'function') return undefined
  return handler({ values, context, onChange })
}

function fieldId(control) {
  return `pv-control-${control.id}`
}

function FieldFrame({ control, error, children, className = '' }) {
  const isStatic = STATIC_CONTROL_TYPES.includes(control.type)
  if (isStatic) {
    if (control.type === 'separator') {
      return jsx('hr', { className: 'pv-control__separator' })
    }
    if (control.type === 'heading') {
      return jsx('h4', { className: 'pv-control__heading', children: control.label })
    }
    return jsxs('div', {
      className: 'pv-control__callout',
      children: [
        jsx('strong', { children: control.label }),
        control.description ? jsx('p', { children: control.description }) : null,
      ],
    })
  }
  return jsxs('div', {
    className: `pv-field pv-control pv-control--${control.type}${className ? ` ${className}` : ''}`,
    children: [
      control.type === 'action' || control.type === 'status' || control.type === 'custom'
        ? jsx('span', { className: 'pv-field__label', children: control.label })
        : jsx('label', {
            className: 'pv-field__label',
            htmlFor: fieldId(control),
            children: control.label,
          }),
      control.description
        ? jsx('p', { className: 'pv-control__description', children: control.description })
        : null,
      children,
      control.hint ? jsx('span', { className: 'pv-control__hint', children: control.hint }) : null,
      error ? jsx('p', { className: 'pv-control__error', role: 'alert', children: error }) : null,
    ],
  })
}

function JsonControl({ control, value, onChange, disabled }) {
  const initial = value === null || value === undefined ? '' : JSON.stringify(value, null, 2)
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState(null)
  useEffect(() => {
    setDraft(value === null || value === undefined ? '' : JSON.stringify(value, null, 2))
    setError(null)
  }, [value])
  return jsxs('div', {
    className: 'pv-control__json',
    children: [
      jsx('textarea', {
        'aria-invalid': error ? 'true' : undefined,
        className: 'pv-input pv-control__textarea',
        disabled,
        id: fieldId(control),
        onChange: (event) => {
          const next = event.target.value
          setDraft(next)
          const parsed = parseJsonDraft(next)
          if (parsed.ok) {
            setError(null)
            onChange(parsed.value)
          } else {
            setError(parsed.error)
          }
        },
        rows: control.rows || 4,
        value: draft,
      }),
      error ? jsx('p', { className: 'pv-control__error', role: 'alert', children: error }) : null,
    ],
  })
}

function StandardControl({ control, value, values, context, onChange }) {
  const disabled = isControlDisabled(control, values, context)
  const id = fieldId(control)
  switch (control.type) {
    case 'boolean':
      return jsx('input', {
        checked: Boolean(value),
        disabled,
        id,
        onChange: (event) => onChange(event.target.checked),
        type: 'checkbox',
      })
    case 'select':
      return jsx('select', {
        className: 'pv-select pv-control__select',
        disabled,
        id,
        onChange: (event) => onChange(event.target.value),
        value: value ?? '',
        children: (control.options || []).map((option) =>
          jsx(
            'option',
            {
              disabled: option.disabled,
              value: option.value,
              children: option.label,
            },
            String(option.value)
          )
        ),
      })
    case 'multiselect':
      return jsx('div', {
        'aria-label': control.label,
        className: 'pv-control__checklist',
        role: 'group',
        children: (control.options || []).map((option) => {
          const checked = Array.isArray(value) && value.includes(option.value)
          return jsxs(
            'label',
            {
              className: 'pv-control__check',
              children: [
                jsx('input', {
                  checked,
                  disabled: disabled || option.disabled,
                  id: `${id}-${option.value}`,
                  onChange: (event) => {
                    const current = Array.isArray(value) ? value : []
                    onChange(
                      event.target.checked
                        ? [...current, option.value]
                        : current.filter((item) => item !== option.value)
                    )
                  },
                  type: 'checkbox',
                  value: option.value,
                }),
                jsx('span', { children: option.label }),
              ],
            },
            String(option.value)
          )
        }),
      })
    case 'chips':
      return jsx('div', {
        'aria-label': control.label,
        className: 'pv-control__chips',
        role: 'group',
        children: (control.options || []).map((option) => {
          const pressed = Array.isArray(value) && value.includes(option.value)
          return jsx(
            'button',
            {
              'aria-pressed': pressed ? 'true' : 'false',
              className: `pv-chip${pressed ? ' is-active' : ''}`,
              disabled: disabled || option.disabled,
              onClick: () => {
                const current = Array.isArray(value) ? value : []
                onChange(
                  pressed
                    ? current.filter((item) => item !== option.value)
                    : [...current, option.value]
                )
              },
              type: 'button',
              children: option.label,
            },
            String(option.value)
          )
        }),
      })
    case 'textarea':
      return jsx('textarea', {
        className: 'pv-input pv-control__textarea',
        disabled,
        id,
        onChange: (event) => onChange(event.target.value),
        placeholder: control.placeholder,
        rows: control.rows || 3,
        value: value ?? '',
      })
    case 'number':
    case 'slider':
      return jsxs('div', {
        className: 'pv-control__numeric',
        children: [
          jsx('input', {
            className: 'pv-input',
            disabled,
            id,
            max: control.max,
            min: control.min,
            onChange: (event) =>
              onChange(event.target.value === '' ? '' : Number(event.target.value)),
            placeholder: control.placeholder,
            step: control.step,
            type: control.type === 'slider' ? 'range' : 'number',
            value: value ?? '',
          }),
          control.unit
            ? jsx('span', { className: 'pv-control__unit', children: control.unit })
            : null,
        ],
      })
    case 'text':
    case 'color':
    case 'date':
    case 'time':
      return jsx('input', {
        className: 'pv-input',
        disabled,
        id,
        onChange: (event) => onChange(event.target.value),
        placeholder: control.placeholder,
        type: control.type,
        value: value ?? '',
      })
    case 'json':
      return jsx(JsonControl, { control, disabled, onChange, value })
    case 'file':
      return jsxs('div', {
        className: 'pv-control__file',
        children: [
          jsx('input', {
            disabled,
            id,
            onChange: (event) => {
              const file = event.target.files && event.target.files[0]
              if (!file) return
              onChange({
                name: file.name,
                size: file.size,
                type: file.type,
                ...(file.content !== undefined ? { content: file.content } : {}),
              })
            },
            type: 'file',
          }),
          value && value.name
            ? jsx('span', { className: 'pv-control__filename', children: value.name })
            : null,
        ],
      })
    default:
      return null
  }
}

export function ControlField({ control, value, values = {}, error, onChange, context = {} }) {
  if (!control) return null
  if (!isControlVisible(control, values, context)) return null
  const disabled = isControlDisabled(control, values, context)
  if (control.type === 'action') {
    return jsx(FieldFrame, {
      control,
      error,
      children: jsx('button', {
        className: 'pv-btn-soft',
        disabled,
        onClick: () => runControlAction(control, { values, context, onChange }),
        type: 'button',
        children: control.label,
      }),
    })
  }
  if (control.type === 'status') {
    const text =
      typeof control.format === 'function' ? control.format(value, context) : String(value ?? '')
    return jsx(FieldFrame, {
      control,
      error,
      children: jsx('div', { className: 'pv-control__status', children: text }),
    })
  }
  if (control.type === 'custom') {
    if (
      typeof control.component !== 'function' &&
      !(control.component && typeof control.component === 'object')
    ) {
      return null
    }
    return jsx(control.component, { value, onChange, control, context })
  }
  return jsx(FieldFrame, {
    control,
    error,
    children: jsx(StandardControl, { control, value, values, context, onChange, disabled }),
  })
}

export function ControlsPanel({
  controls = [],
  values = {},
  errors = {},
  onChange,
  onReset,
  context = {},
  collapsedGroups = {},
  onToggleGroup,
}) {
  const visible = (controls || [])
    .map((control, index) => ({ control, index }))
    .filter(({ control }) => isControlVisible(control, values, context))
    .sort((left, right) => {
      const orderDiff = (left.control.order || 0) - (right.control.order || 0)
      return orderDiff !== 0 ? orderDiff : left.index - right.index
    })
    .map(({ control }) => control)
  if (visible.length === 0) return null
  const groups = []
  for (const control of visible) {
    const name = control.group || 'Controls'
    let group = groups.find((item) => item.name === name)
    if (!group) {
      group = { name, controls: [] }
      groups.push(group)
    }
    group.controls.push(control)
  }
  return jsxs('div', {
    className: 'pv-plugin-controls',
    children: [
      ...groups.map((group) => {
        const groupId = `controls:plugin:${group.name}`
        return jsxs(
          'section',
          {
            className: `pv-group pv-plugin-controls__group${collapsedGroups[groupId] ? ' is-collapsed' : ''}`,
            children: [
              jsx(GroupHeader, {
                groupId,
                title: group.name,
                collapsed: Boolean(collapsedGroups[groupId]),
                onToggle: onToggleGroup,
              }),
              jsx(GroupBody, {
                collapsed: Boolean(collapsedGroups[groupId]),
                children: group.controls.map((control) =>
                  jsx(
                    ControlField,
                    {
                      control,
                      value: values[control.id],
                      values,
                      error: errors[control.id],
                      onChange: (value) => onChange?.(control.id, value),
                      context,
                    },
                    control.id
                  )
                ),
              }),
            ],
          },
          group.name
        )
      }),
      jsx('button', {
        className: 'pv-btn-soft pv-plugin-controls__reset',
        onClick: () => onReset?.(),
        type: 'button',
        children: 'Reset controls',
      }),
    ],
  })
}
