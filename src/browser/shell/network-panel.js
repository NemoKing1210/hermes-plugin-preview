import { useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useValue } from '../sdk/index.js'
import { host } from '../sdk/host.js'
import { GroupBody, GroupHeader } from './group-section.js'

function truncate(text, limit = 80) {
  const value = String(text ?? '')
  if (value.length <= limit) return value
  return `${value.slice(0, limit - 3)}...`
}

export function formatRequestEntry(entry) {
  const status = entry.status || 'pending'
  const duration = Number.isFinite(entry.durationMs) ? Math.round(entry.durationMs) : 0
  let statusLabel = 'pending'
  let statusClass = 'is-pending'
  if (status === 'ok') {
    statusLabel = `ok ${duration}ms`
    statusClass = 'is-ok'
  } else if (status === 'error') {
    statusLabel = 'error'
    statusClass = 'is-error'
  }
  let bodyLabel = ''
  if (entry.body !== undefined) {
    try {
      bodyLabel = truncate(JSON.stringify(entry.body))
    } catch {
      bodyLabel = truncate(String(entry.body))
    }
  }
  let errorLabel = ''
  if (entry.error) {
    errorLabel =
      entry.error.message || entry.error.code || entry.error.detail || String(entry.error)
  }
  return {
    method: entry.method || 'GET',
    path: entry.path || '',
    statusLabel,
    statusClass,
    bodyLabel,
    errorLabel,
  }
}

export function NetworkPanel({ network, collapsedGroups = {}, onToggleGroup }) {
  const entries = network && network.atom ? useValue(network.atom) : []
  const [replaying, setReplaying] = useState(() => new Set())
  if (!network) return null
  const list = Array.isArray(entries) ? entries : network.list()
  const handleReplay = (id) => {
    setReplaying((current) => new Set([...current, id]))
    Promise.resolve(network.replay(id))
      .catch((error) => {
        host.notify({ kind: 'error', message: String(error?.message || error) })
      })
      .finally(() => {
        setReplaying((current) => {
          const next = new Set(current)
          next.delete(id)
          return next
        })
      })
  }
  const groupId = 'controls:network'
  return jsxs('section', {
    className: `pv-group pv-network${collapsedGroups[groupId] ? ' is-collapsed' : ''}`,
    children: [
      jsx(GroupHeader, {
        groupId,
        title: 'Network',
        collapsed: Boolean(collapsedGroups[groupId]),
        onToggle: onToggleGroup,
      }),
      jsx(GroupBody, {
        collapsed: Boolean(collapsedGroups[groupId]),
        children: [
          list.length === 0
            ? jsx('p', { className: 'pv-network__empty', children: 'No requests yet' })
            : jsxs('div', {
                className: 'pv-network__list',
                children: list.map((entry) => {
                  const row = formatRequestEntry(entry)
                  return jsxs(
                    'div',
                    {
                      className: `pv-netrow ${row.statusClass}`,
                      children: [
                        jsxs('div', {
                          className: 'pv-netrow__head',
                          children: [
                            jsx('span', { className: 'pv-netrow__method', children: row.method }),
                            jsx('span', { className: 'pv-netrow__path', children: row.path }),
                            jsx('span', {
                              className: 'pv-netrow__status',
                              children: row.statusLabel,
                            }),
                          ],
                        }),
                        row.bodyLabel
                          ? jsx('span', { className: 'pv-netrow__body', children: row.bodyLabel })
                          : null,
                        row.errorLabel
                          ? jsx('span', { className: 'pv-netrow__error', children: row.errorLabel })
                          : null,
                        jsx('button', {
                          'aria-label': 'Replay request',
                          className: 'pv-btn-soft pv-netrow__replay',
                          disabled: replaying.has(entry.id) || entry.status === 'pending',
                          onClick: () => handleReplay(entry.id),
                          type: 'button',
                          children: 'Replay',
                        }),
                      ],
                    },
                    entry.id
                  )
                }),
              }),
          jsx('button', {
            'aria-label': 'Clear network log',
            className: 'pv-btn-soft pv-network__clear',
            onClick: () => network.clear(),
            type: 'button',
            children: 'Clear',
          }),
        ],
      }),
    ],
  })
}
