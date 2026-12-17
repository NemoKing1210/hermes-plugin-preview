import { Children, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useValue } from '../sdk/index.js'
import { host } from '../sdk/host.js'
import { GroupBody, GroupHeader } from './group-section.js'

function truncate(text, limit = 80) {
  const value = String(text ?? '')
  if (value.length <= limit) return value
  return `${value.slice(0, limit - 3)}...`
}

function safeJson(value) {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function prettyJson(value) {
  try {
    const text = JSON.stringify(value, null, 2)
    return text === undefined ? '' : text
  } catch {
    return String(value)
  }
}

export function formatBytes(size) {
  const value = Number(size)
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  if (value < 1024) return `${Math.round(value)} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function entrySize(value) {
  if (value === undefined) return 0
  try {
    return (JSON.stringify(value) ?? '').length
  } catch {
    return String(value).length
  }
}

function formatTime(ms) {
  if (!Number.isFinite(ms)) return ''
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(11, 23)
}

function formatErrorLabel(error) {
  if (!error) return ''
  if (typeof error !== 'object') return String(error)
  const parts = []
  if (error.message) parts.push(String(error.message))
  if (error.status !== undefined && error.status !== null) parts.push(`HTTP ${error.status}`)
  if (error.code && error.code !== error.message) parts.push(String(error.code))
  if (error.detail && error.detail !== error.message && !parts.includes(String(error.detail))) {
    parts.push(String(error.detail))
  }
  if (parts.length === 0) return error.code ? String(error.code) : String(error)
  return parts.join(' · ')
}

function formatErrorDetails(error) {
  if (!error) return ''
  if (typeof error !== 'object') return prettyJson({ message: String(error) })
  const out = {}
  for (const key of ['name', 'message', 'code', 'status', 'detail', 'params', 'stack']) {
    if (error[key] !== undefined && error[key] !== null) out[key] = error[key]
  }
  if (Object.keys(out).length === 0) return prettyJson({ message: String(error) })
  return prettyJson(out)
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
  const method = entry.method || 'GET'
  const path = entry.path || ''
  const bodyLabel = entry.body === undefined ? '' : truncate(safeJson(entry.body))
  const responseLabel = entry.result === undefined ? '' : truncate(safeJson(entry.result), 120)
  const requestPayload = { method, path }
  if (entry.body !== undefined) requestPayload.body = entry.body
  return {
    method,
    path,
    statusLabel,
    statusClass,
    timeLabel: formatTime(entry.startedAt),
    bodyLabel,
    responseLabel,
    errorLabel: formatErrorLabel(entry.error),
    requestSizeLabel: entry.body === undefined ? '' : formatBytes(entrySize(entry.body)),
    responseSizeLabel: entry.result === undefined ? '' : formatBytes(entrySize(entry.result)),
    requestDetails: prettyJson(requestPayload),
    responseDetails: entry.result === undefined ? '' : prettyJson(entry.result),
    errorDetails: formatErrorDetails(entry.error),
  }
}

export function NetworkPanel({ network, collapsedGroups = {}, onToggleGroup, showHeader = true }) {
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
  const body = [
    list.length === 0
      ? jsx('p', { className: 'pv-network__empty', children: 'No requests yet' }, 'empty')
      : jsxs('div', {
          className: 'pv-network__list',
          children: list.map((entry) => {
            const row = formatRequestEntry(entry)
            return jsxs(
              'div',
              {
                className: `pv-netrow ${row.statusClass}`,
                children: Children.toArray([
                  jsxs('div', {
                    className: 'pv-netrow__head',
                    children: [
                      jsx('span', { className: 'pv-netrow__method', children: row.method }),
                      jsx('span', {
                        className: 'pv-netrow__path',
                        title: row.path,
                        children: row.path,
                      }),
                      jsx('span', {
                        className: 'pv-netrow__status',
                        children: row.statusLabel,
                      }),
                    ],
                  }),
                  row.timeLabel || row.requestSizeLabel || row.responseSizeLabel
                    ? jsxs('div', {
                        className: 'pv-netrow__meta',
                        children: Children.toArray([
                          row.timeLabel
                            ? jsx('span', {
                                title: 'Start time (UTC)',
                                children: row.timeLabel,
                              })
                            : null,
                          row.requestSizeLabel
                            ? jsx('span', { children: `req ${row.requestSizeLabel}` })
                            : null,
                          row.responseSizeLabel
                            ? jsx('span', { children: `res ${row.responseSizeLabel}` })
                            : null,
                        ]),
                      })
                    : null,
                  row.bodyLabel
                    ? jsxs('div', {
                        className: 'pv-netrow__line pv-netrow__body',
                        children: [
                          jsx('span', { className: 'pv-netrow__binding', children: 'body' }),
                          jsx('code', { children: row.bodyLabel }),
                        ],
                      })
                    : null,
                  row.responseLabel
                    ? jsxs('div', {
                        className: 'pv-netrow__line pv-netrow__response',
                        children: [
                          jsx('span', { className: 'pv-netrow__binding', children: 'response' }),
                          jsx('code', { children: row.responseLabel }),
                        ],
                      })
                    : null,
                  row.errorLabel
                    ? jsxs('div', {
                        className: 'pv-netrow__line pv-netrow__error',
                        children: [
                          jsx('span', { className: 'pv-netrow__binding', children: 'error' }),
                          jsx('code', { children: row.errorLabel }),
                        ],
                      })
                    : null,
                  jsxs('div', {
                    className: 'pv-netrow__foot',
                    children: [
                      jsxs('details', {
                        className: 'pv-netrow__details',
                        children: [
                          jsx('summary', { children: 'Details' }),
                          jsxs('div', {
                            className: 'pv-netrow__details-body',
                            children: Children.toArray([
                              row.requestDetails
                                ? jsxs('div', {
                                    className: 'pv-netrow__detail',
                                    children: [
                                      jsx('span', {
                                        className: 'pv-netrow__binding',
                                        children: 'Request',
                                      }),
                                      jsx('pre', { children: row.requestDetails }),
                                    ],
                                  })
                                : null,
                              row.responseDetails
                                ? jsxs('div', {
                                    className: 'pv-netrow__detail',
                                    children: [
                                      jsx('span', {
                                        className: 'pv-netrow__binding',
                                        children: 'Response',
                                      }),
                                      jsx('pre', { children: row.responseDetails }),
                                    ],
                                  })
                                : null,
                              row.errorDetails
                                ? jsxs('div', {
                                    className: 'pv-netrow__detail',
                                    children: [
                                      jsx('span', {
                                        className: 'pv-netrow__binding',
                                        children: 'Error',
                                      }),
                                      jsx('pre', { children: row.errorDetails }),
                                    ],
                                  })
                                : null,
                            ]),
                          }),
                        ],
                      }),
                      jsx('button', {
                        'aria-label': 'Replay request',
                        className: 'pv-btn-soft pv-netrow__replay',
                        disabled: replaying.has(entry.id) || entry.status === 'pending',
                        onClick: () => handleReplay(entry.id),
                        type: 'button',
                        children: 'Replay',
                      }),
                    ],
                  }),
                ]),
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
  ].filter(Boolean)
  if (!showHeader) {
    return jsxs('div', { className: 'pv-network', children: Children.toArray(body) })
  }
  return jsxs('section', {
    className: `pv-group pv-network${collapsedGroups[groupId] ? ' is-collapsed' : ''}`,
    children: Children.toArray([
      jsx(GroupHeader, {
        groupId,
        title: 'Network',
        collapsed: Boolean(collapsedGroups[groupId]),
        onToggle: onToggleGroup,
      }),
      jsx(GroupBody, {
        collapsed: Boolean(collapsedGroups[groupId]),
        children: body,
      }),
    ]),
  })
}
