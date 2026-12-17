import { Children } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { icons } from '../sdk/index.js'

export function normalizeCollapsedGroups(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  for (const [id, value] of Object.entries(raw)) {
    if (value === true && typeof id === 'string' && id.trim()) out[id] = true
  }
  return out
}

export function toggleCollapsedGroup(current, id) {
  const next = { ...normalizeCollapsedGroups(current) }
  if (next[id]) delete next[id]
  else next[id] = true
  return next
}

export function GroupHeader({ groupId, title, collapsed = false, onToggle }) {
  return jsx('h3', {
    className: 'pv-group__title',
    children: jsxs('button', {
      'aria-expanded': !collapsed,
      className: 'pv-group__toggle',
      'data-group': groupId,
      onClick: () => onToggle?.(groupId),
      type: 'button',
      children: [
        jsx(
          'span',
          {
            'aria-hidden': 'true',
            className: 'pv-group__chevron',
            children: jsx(icons.ChevronDown, { size: 11 }),
          },
          'chevron'
        ),
        jsx('span', { className: 'pv-group__label', children: title }, 'label'),
      ],
    }),
  })
}

export function GroupBody({ collapsed = false, children }) {
  return jsx('div', {
    className: `pv-group__body${collapsed ? ' is-collapsed' : ''}`,
    children: jsxs('div', {
      className: 'pv-group__content',
      children: Children.toArray(children),
    }),
  })
}
