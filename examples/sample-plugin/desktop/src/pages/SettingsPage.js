import { Badge, usePluginI18n } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

export function SettingsPage({ section = 'general' }) {
  const t = usePluginI18n()
  return jsxs('div', {
    className: 'sp-page',
    children: [
      jsx('h1', { className: 'sp-title', children: t('settings') }),
      jsx('p', { className: 'sp-meta', children: `${t('section')}: ${section}` }),
      jsx(Badge, { children: t('ready') }),
    ],
  })
}
