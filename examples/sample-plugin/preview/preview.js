import { jsx } from 'react/jsx-runtime'
import { definePreview, icons } from '@nemoking/hermes-plugin-preview'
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
        label: 'Showcase',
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
      {
        id: 'settings:appearance',
        label: 'Appearance',
        view: 'settings',
        section: 'appearance',
        icon: icons.Monitor,
      },
      {
        id: 'settings:advanced',
        label: 'Advanced',
        view: 'settings',
        section: 'advanced',
        icon: icons.Keyboard,
      },
    ],
  },
]

const SCENARIOS = [
  { id: 'demo', label: 'Demo data', description: 'Alpha and Beta sample items' },
  { id: 'empty', label: 'Empty', description: 'No items — exercises empty states' },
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
    showcase: 'UI Showcase',
    showcase_hint: 'Explore typography, components, overlays and states in one grouped preview.',
    overview: 'Overview',
    components: 'Components',
    overlays: 'Overlays',
    icons: 'Icons',
    typography: 'Typography',
    search_items: 'Search items…',
    add_item: 'Add item',
    settings_general: 'General settings',
    settings_appearance: 'Appearance',
    settings_advanced: 'Advanced',
    save: 'Save changes',
    saved: 'Settings saved',
  },
  ru: {
    items: 'Элементы',
    empty: 'Нет элементов',
    empty_hint: 'В этом сценарии пока нет элементов.',
    error: 'Не удалось загрузить элементы',
    settings: 'Настройки',
    section: 'Раздел',
    ready: 'Готово',
    showcase: 'Витрина UI',
    showcase_hint: 'Типографика, компоненты, оверлеи и состояния в одном сгруппированном превью.',
    overview: 'Обзор',
    components: 'Компоненты',
    overlays: 'Оверлеи',
    icons: 'Иконки',
    typography: 'Типографика',
    search_items: 'Поиск элементов…',
    add_item: 'Добавить',
    settings_general: 'Основные настройки',
    settings_appearance: 'Оформление',
    settings_advanced: 'Дополнительно',
    save: 'Сохранить',
    saved: 'Настройки сохранены',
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
      return jsx(SettingsPage, { section: section || 'general', ctx })
    }
    return jsx(App, { ctx })
  },
})
