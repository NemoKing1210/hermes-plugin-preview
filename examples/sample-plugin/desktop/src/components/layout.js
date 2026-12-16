import { jsx, jsxs } from 'react/jsx-runtime'

export function PageHeader({ eyebrow, title, description, actions }) {
  return jsxs('header', {
    className: 'sp-page-header',
    children: [
      jsxs('div', {
        className: 'sp-page-header__main',
        children: [
          eyebrow ? jsx('div', { className: 'sp-eyebrow', children: eyebrow }) : null,
          jsx('h1', { className: 'sp-page-title', children: title }),
          description ? jsx('p', { className: 'sp-page-desc', children: description }) : null,
        ].filter(Boolean),
      }),
      actions ? jsx('div', { className: 'sp-page-actions', children: actions }) : null,
    ].filter(Boolean),
  })
}

export function Group({ title, description, children, className }) {
  const head =
    title || description
      ? jsxs('div', {
          className: 'sp-group__head',
          children: [
            title ? jsx('h2', { className: 'sp-group__title', children: title }) : null,
            description ? jsx('p', { className: 'sp-group__desc', children: description }) : null,
          ].filter(Boolean),
        })
      : null

  return jsxs('section', {
    className: `sp-group${className ? ` ${className}` : ''}`,
    children: [head, jsx('div', { className: 'sp-group__body', children })].filter(Boolean),
  })
}

export function Demo({ label, hint, children, className }) {
  return jsxs('div', {
    className: `sp-demo${className ? ` ${className}` : ''}`,
    children: [
      jsx('div', { className: 'sp-demo__label', children: label }),
      hint ? jsx('div', { className: 'sp-demo__hint', children: hint }) : null,
      jsx('div', { className: 'sp-demo__body', children }),
    ].filter(Boolean),
  })
}
