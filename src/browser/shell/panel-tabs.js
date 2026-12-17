import { jsx, jsxs } from 'react/jsx-runtime'

function focusAndSelect(event, index, tabs, onSelect) {
  const current = event.currentTarget
  const container = current && current.parentNode
  if (!container || typeof container.querySelectorAll !== 'function') return
  const buttons = [...container.querySelectorAll('[role="tab"]')]
  if (index < 0 || index >= buttons.length) return
  const target = buttons[index]
  if (target && typeof target.focus === 'function') target.focus()
  onSelect?.(tabs[index].id)
}

export function PanelTabs({ panel, label, tabs = [], activeId, onSelect }) {
  if (!Array.isArray(tabs) || tabs.length === 0) return null
  const onKeyDown = (event, index) => {
    let nextIndex = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    event.stopPropagation()
    focusAndSelect(event, nextIndex, tabs, onSelect)
  }
  return jsx('div', {
    'aria-label': label,
    className: 'pv-panel__tabs',
    role: 'tablist',
    children: tabs.map((tab, index) => {
      const active = tab.id === activeId
      const Icon = tab.icon
      return jsxs(
        'button',
        {
          'aria-controls': `pv-tabpanel-${panel}-${tab.id}`,
          'aria-selected': active,
          className: `pv-panel-tab${active ? ' is-active' : ''}`,
          id: `pv-tab-${panel}-${tab.id}`,
          onClick: () => onSelect?.(tab.id),
          onKeyDown: (event) => onKeyDown(event, index),
          role: 'tab',
          tabIndex: active ? 0 : -1,
          type: 'button',
          children: [
            Icon
              ? jsx(
                  'span',
                  {
                    'aria-hidden': 'true',
                    className: 'pv-panel-tab__icon',
                    children: jsx(Icon, { size: 12 }),
                  },
                  'icon'
                )
              : null,
            jsx('span', { className: 'pv-panel-tab__label', children: tab.label }, 'label'),
          ],
        },
        tab.id
      )
    }),
  })
}
