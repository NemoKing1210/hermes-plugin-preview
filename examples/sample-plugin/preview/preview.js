import { jsx } from 'react/jsx-runtime'
import { definePreview, icons } from '@nemoking1210/hermes-plugin-preview'
import { setRest } from '../desktop/src/api.js'
import { App } from '../desktop/src/pages/App.js'
import { SettingsPage } from '../desktop/src/pages/SettingsPage.js'
import pluginStyles from '../desktop/src/styles.css'
import staticBackend from './static-backend.js'

const NAVIGATION = [
  {
    id: 'views',
    label: 'Views',
    items: [
      {
        id: 'items',
        label: 'Items',
        view: 'page',
        section: 'general',
        icon: icons.Layers3,
      },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    nested: true,
    items: [
      {
        id: 'settings:general',
        label: 'General',
        view: 'settings',
        section: 'general',
        icon: icons.Settings,
      },
    ],
  },
]

const SCENARIOS = [
  { id: 'demo', label: 'Demo data', description: 'Alpha and Beta sample items' },
  { id: 'empty', label: 'Empty', description: 'No items' },
]

const I18N = {
  en: {
    items: 'Items',
    empty: 'No items',
    empty_hint: 'This scenario has no items yet.',
    error: 'Could not load items',
    settings: 'Settings',
    section: 'Section',
    ready: 'Ready',
  },
  ru: {
    items: 'Элементы',
    empty: 'Нет элементов',
    empty_hint: 'В этом сценарии пока нет элементов.',
    error: 'Не удалось загрузить элементы',
    settings: 'Настройки',
    section: 'Раздел',
    ready: 'Готово',
  },
}

function makeCtx(services) {
  return {
    rest: services.rest,
    os: {
      openExternal: services.os.openExternal,
      writeClipboard: services.os.writeClipboard,
    },
    setInterval: services.timers.setInterval,
    storage: services.storage,
    host: services.host,
    config: services.config,
  }
}

export default definePreview({
  navigation: NAVIGATION,
  scenarios: SCENARIOS,
  i18n: I18N,
  styles: [pluginStyles],
  staticBackend,
  setup(services) {
    setRest(services.rest)
    return {
      onLocaleChange(locale) {
        services.storage.setItem('sample-last-locale', locale)
      },
    }
  },
  render({ view, section, services }) {
    const ctx = makeCtx(services)
    if (view === 'settings') {
      return jsx('div', {
        className: 'pv-settings',
        children: jsx(SettingsPage, { section: section || 'general', ctx }),
      })
    }
    return jsx(App, { ctx })
  },
})
