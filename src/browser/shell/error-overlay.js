import { jsx, jsxs } from 'react/jsx-runtime'

export function ErrorOverlay({ errors = [], onDismiss, onReload }) {
  if (!Array.isArray(errors) || errors.length === 0) return null
  const latest = errors[errors.length - 1]
  return jsxs('div', {
    className: 'pv-error-overlay',
    role: 'alert',
    children: [
      jsxs('div', {
        className: 'pv-error-overlay__panel',
        children: [
          jsx('strong', { className: 'pv-error-overlay__title', children: latest.message }),
          latest.stack
            ? jsx('pre', { className: 'pv-error-overlay__stack', children: latest.stack })
            : null,
          jsxs('div', {
            className: 'pv-error-overlay__actions',
            children: [
              jsx('button', {
                className: 'pv-btn-soft',
                onClick: () => onDismiss?.(),
                type: 'button',
                children: 'Dismiss',
              }),
              jsx('button', {
                className: 'pv-btn-soft',
                onClick: () => onReload?.(),
                type: 'button',
                children: 'Reload',
              }),
            ],
          }),
        ],
      }),
    ],
  })
}
