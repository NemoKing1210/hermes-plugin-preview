import { useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import {
  Badge,
  Button,
  Codicon,
  ConfirmDialog,
  ErrorState,
  Input,
  ListRow,
  Loader,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Textarea,
  ToggleRow,
  host,
  icons,
  pluginSettingsHref,
  usePluginI18n,
  useQuery,
} from '@hermes/plugin-sdk'
import { Demo, Group, PageHeader } from '../components/layout.js'

const STORAGE_KEY = 'sample-settings-v1'

const DEFAULT_SETTINGS = {
  displayName: 'Sample Plugin',
  description: 'A sample plugin workspace for exploring the Hermes plugin SDK.',
  language: 'en',
  density: 'comfortable',
  pageSize: '25',
  autoSave: true,
  compactRows: false,
  showHints: true,
  reduceMotion: false,
  showTimestamps: true,
  developerMode: false,
  endpoint: '/items',
}

function readStoredSettings(storage) {
  const raw = storage && typeof storage.getItem === 'function' ? storage.getItem(STORAGE_KEY) : null
  if (!raw) return DEFAULT_SETTINGS
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...DEFAULT_SETTINGS, ...parsed }
    }
  } catch {
    // Ignore corrupt storage and fall back to defaults.
  }
  return DEFAULT_SETTINGS
}

function Field({ label, hint, children }) {
  return jsxs('div', {
    'aria-label': label,
    className: 'sp-field',
    role: 'group',
    children: [
      jsx('span', { className: 'sp-field__label', children: label }),
      children,
      hint ? jsx('span', { className: 'sp-field__hint', children: hint }) : null,
    ].filter(Boolean),
  })
}

function HealthPanel({ query }) {
  if (query.error) {
    return jsx(ErrorState, {
      title: 'Health check failed',
      description: String(query.error.message || query.error),
      children: jsx(Button, {
        onClick: () => void query.refetch(),
        size: 'sm',
        variant: 'outline',
        children: 'Retry health check',
      }),
    })
  }
  if (query.isPending) {
    return jsxs('div', {
      className: 'sp-stack sp-stack--tight',
      children: [
        jsxs('div', {
          className: 'sp-inline',
          children: [
            jsx(Loader, { label: 'Checking backend' }),
            jsx('span', { className: 'sp-inline__text', children: 'Calling GET /health…' }),
          ],
        }),
        jsx(Skeleton, { style: { height: 14, width: '48%' } }),
        jsx(Skeleton, { style: { height: 72 } }),
      ],
    })
  }
  return jsxs('div', {
    className: 'sp-stack sp-stack--tight',
    children: [
      jsxs('div', {
        className: 'sp-inline',
        children: [
          jsx(Badge, { variant: 'success', children: 'Connected' }),
          jsx('span', {
            className: 'sp-inline__text',
            children:
              query.data && query.data.scenario
                ? `Active scenario: ${query.data.scenario}`
                : 'Backend responded successfully',
          }),
        ],
      }),
      jsx('pre', {
        className: 'sp-code sp-code--block',
        children: JSON.stringify(query.data || { ok: true }, null, 2),
      }),
    ],
  })
}

export function SettingsPage({ section = 'general', ctx }) {
  const t = usePluginI18n()
  const [settings, setSettings] = useState(() => readStoredSettings(ctx && ctx.storage))
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const notify = (payload) => {
    const target = (ctx && ctx.host) || host
    target.notify(payload)
  }
  const update = (patch) => setSettings((current) => ({ ...current, ...patch }))

  const health = useQuery({
    queryKey: ['sample-plugin', 'health'],
    queryFn: () => ctx.rest('/health'),
    enabled: section === 'advanced',
  })

  const save = async () => {
    if (busy) return
    setBusy(true)
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 300))
      if (ctx && ctx.storage) ctx.storage.setItem(STORAGE_KEY, JSON.stringify(settings))
      notify({ kind: 'info', message: t('saved') })
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setSettings(DEFAULT_SETTINGS)
    if (ctx && ctx.storage && typeof ctx.storage.removeItem === 'function') {
      ctx.storage.removeItem(STORAGE_KEY)
    }
    notify({ kind: 'info', message: 'Settings reset to defaults' })
  }

  const copySettingsLink = async () => {
    const href = pluginSettingsHref('sample-plugin', 'general')
    const ok = await ctx.os.writeClipboard(href)
    notify({
      kind: ok ? 'info' : 'error',
      message: ok ? 'Settings link copied' : 'Could not copy settings link',
    })
  }

  const sharedHeaderActions = () =>
    jsxs('div', {
      className: 'sp-wrap',
      children: [
        jsx(
          Button,
          {
            onClick: () => setConfirmOpen(true),
            variant: 'outline',
            children: 'Reset',
          },
          'reset'
        ),
        jsx(Button, { loading: busy, onClick: () => void save(), children: t('save') }, 'save'),
      ],
    })

  const general = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsxs('section', {
          className: 'sp-card',
          children: [
            jsx('div', {
              className: 'sp-card__head',
              children: jsxs('div', {
                children: [
                  jsx('h2', { className: 'sp-card__title', children: t('settings_general') }),
                  jsx('p', {
                    className: 'sp-card__desc',
                    children: 'Plugin identity, locale and workspace defaults.',
                  }),
                ],
              }),
            }),
            jsx('div', {
              className: 'sp-card__body',
              children: jsxs('div', {
                className: 'sp-demo-grid',
                children: [
                  jsx(Demo, {
                    label: 'Identity',
                    children: jsxs('div', {
                      className: 'sp-stack sp-stack--tight',
                      children: [
                        jsx(Field, {
                          label: 'Display name',
                          hint: 'Shown in the Hermes plugin list.',
                          children: jsx(Input, {
                            onChange: (event) => update({ displayName: event.target.value }),
                            value: settings.displayName,
                          }),
                        }),
                        jsx(Field, {
                          label: 'Description',
                          children: jsx(Textarea, {
                            onChange: (event) => update({ description: event.target.value }),
                            rows: 3,
                            value: settings.description,
                          }),
                        }),
                      ],
                    }),
                  }),
                  jsx(Demo, {
                    label: 'Locale & density',
                    children: jsxs('div', {
                      className: 'sp-stack sp-stack--tight',
                      children: [
                        jsx(Field, {
                          label: 'Language',
                          hint: 'Localized labels come from usePluginI18n().',
                          children: jsxs(Select, {
                            onValueChange: (value) => update({ language: value }),
                            value: settings.language,
                            children: [
                              jsx(SelectTrigger, { children: jsx(SelectValue, {}) }, 'trigger'),
                              jsx(
                                SelectContent,
                                {
                                  children: [
                                    jsx(SelectItem, { value: 'en', children: 'English' }, 'en'),
                                    jsx(SelectItem, { value: 'ru', children: 'Русский' }, 'ru'),
                                    jsx(SelectItem, { value: 'de', children: 'Deutsch' }, 'de'),
                                  ],
                                },
                                'content'
                              ),
                            ],
                          }),
                        }),
                        jsx(Field, {
                          label: 'Density',
                          children: jsx(SegmentedControl, {
                            onChange: (value) => update({ density: value }),
                            options: [
                              { id: 'comfortable', icon: icons.Monitor, label: 'Comfortable' },
                              { id: 'cozy', icon: icons.Tablet, label: 'Cozy' },
                              { id: 'compact', icon: icons.Smartphone, label: 'Compact' },
                            ],
                            value: settings.density,
                          }),
                        }),
                      ],
                    }),
                  }),
                ],
              }),
            }),
          ],
        }),
        jsx(Group, {
          description: 'Settings rows reuse ToggleRow and Switch for consistent controls.',
          title: 'Behavior',
          children: jsxs('div', {
            className: 'sp-rows sp-rows--settings',
            children: [
              jsx(ToggleRow, {
                checked: settings.autoSave,
                description: 'Persist changes automatically after each edit.',
                label: 'Auto-save settings',
                onChange: (checked) => update({ autoSave: checked }),
              }),
              jsx(ToggleRow, {
                checked: settings.compactRows,
                description: 'Reduce vertical padding in list rows.',
                label: 'Compact rows',
                onChange: (checked) => update({ compactRows: checked }),
              }),
              jsx(ToggleRow, {
                checked: settings.showHints,
                description: 'Display endpoint hints under each item.',
                label: 'Show API hints',
                onChange: (checked) => update({ showHints: checked }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          className: 'sp-group--danger',
          description: 'Destructive actions keep a clear label and confirmation step.',
          title: 'Danger zone',
          children: jsxs('div', {
            className: 'sp-rows',
            children: [
              jsx(ListRow, {
                action: jsx(Button, {
                  onClick: () => setConfirmOpen(true),
                  size: 'sm',
                  variant: 'destructive',
                  children: 'Reset settings',
                }),
                description: 'Restore every value on this page to the plugin defaults.',
                title: 'Reset plugin settings',
                wide: true,
              }),
            ],
          }),
        }),
      ],
    })

  const appearance = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsx(Group, {
          description:
            'These controls demonstrate the plugin settings layout; the preview shell also provides Hermes color mode, accent and text size controls.',
          title: 'Layout preferences',
          children: jsxs('div', {
            className: 'sp-demo-grid',
            children: [
              jsx(Demo, {
                label: 'Density',
                hint: 'SegmentedControl with icons',
                children: jsx(SegmentedControl, {
                  onChange: (value) => update({ density: value }),
                  options: [
                    { id: 'comfortable', icon: icons.Monitor, label: 'Comfortable' },
                    { id: 'cozy', icon: icons.Tablet, label: 'Cozy' },
                    { id: 'compact', icon: icons.Smartphone, label: 'Compact' },
                  ],
                  value: settings.density,
                }),
              }),
              jsx(Demo, {
                label: 'Pagination size',
                hint: 'Select primitive',
                children: jsxs(Select, {
                  onValueChange: (value) => update({ pageSize: value }),
                  value: settings.pageSize,
                  children: [
                    jsx(SelectTrigger, { children: jsx(SelectValue, {}) }, 'trigger'),
                    jsx(
                      SelectContent,
                      {
                        children: [
                          jsx(SelectItem, { value: '10', children: '10 items' }, '10'),
                          jsx(SelectItem, { value: '25', children: '25 items' }, '25'),
                          jsx(SelectItem, { value: '50', children: '50 items' }, '50'),
                        ],
                      },
                      'content'
                    ),
                  ],
                }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          description: 'Rows with switches for boolean options.',
          title: 'Display options',
          children: jsxs('div', {
            className: 'sp-rows sp-rows--settings',
            children: [
              jsx(ToggleRow, {
                checked: settings.reduceMotion,
                description: 'Disable non-essential transitions and animations.',
                label: 'Reduce motion',
                onChange: (checked) => update({ reduceMotion: checked }),
              }),
              jsx(ToggleRow, {
                checked: settings.showTimestamps,
                description: 'Show relative timestamps next to entries.',
                label: 'Show timestamps',
                onChange: (checked) => update({ showTimestamps: checked }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          description:
            'A quick reference for the Hermes tokens consumed by plugin styles. Change accent or theme in the preview Controls panel to see them update.',
          title: 'Theme tokens',
          children: jsxs('div', {
            className: 'sp-tokens',
            children: [
              ['Accent', 'var(--ui-accent)'],
              ['Surface', 'var(--ui-surface-background)'],
              ['Text', 'var(--ui-text-primary)'],
              ['Success', 'var(--ui-green)'],
              ['Error', 'var(--ui-red)'],
            ].map(([label, token]) =>
              jsxs(
                'div',
                {
                  className: 'sp-token',
                  children: [
                    jsx('span', {
                      className: 'sp-token__swatch',
                      style: { background: token },
                    }),
                    jsxs('span', {
                      className: 'sp-token__meta',
                      children: [
                        jsx('span', { className: 'sp-token__label', children: label }),
                        jsx('code', { className: 'sp-token__value', children: token }),
                      ],
                    }),
                  ],
                },
                token
              )
            ),
          }),
        }),
        jsx(Group, {
          description: 'Text responds to the preview text size setting.',
          title: 'Typography preview',
          children: jsxs('div', {
            className: 'sp-typo-preview',
            children: [
              jsx('h2', { className: 'sp-type-h1', children: 'Primary heading' }),
              jsx('h3', { className: 'sp-type-h2', children: 'Section heading' }),
              jsx('p', {
                className: 'sp-type-body',
                children:
                  'Body copy stays legible at every scale from 90% to 175% and follows the active light or dark theme.',
              }),
              jsx('p', {
                className: 'sp-type-secondary',
                children: 'Secondary copy for descriptions, hints and metadata.',
              }),
              jsx('code', { className: 'sp-code', children: 'const ready = true' }),
            ],
          }),
        }),
      ],
    })

  const advanced = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsxs('section', {
          className: 'sp-card',
          children: [
            jsx('div', {
              className: 'sp-card__head',
              children: jsxs('div', {
                children: [
                  jsx('h2', { className: 'sp-card__title', children: t('settings_advanced') }),
                  jsx('p', {
                    className: 'sp-card__desc',
                    children: 'Diagnostics, endpoints and developer options.',
                  }),
                ],
              }),
            }),
            jsx('div', {
              className: 'sp-card__body',
              children: jsxs('div', {
                className: 'sp-stack',
                children: [
                  jsxs('div', {
                    className: 'sp-inline sp-inline--between',
                    children: [
                      jsx('span', {
                        className: 'sp-inline__text',
                        children: 'Backend health check',
                      }),
                      jsxs('div', {
                        className: 'sp-wrap',
                        children: [
                          jsx(Codicon, { name: 'pulse', size: 14 }),
                          jsx(Button, {
                            onClick: () => void health.refetch(),
                            size: 'xs',
                            variant: 'outline',
                            children: 'Ping again',
                          }),
                        ],
                      }),
                    ],
                  }),
                  jsx(HealthPanel, { query: health }),
                ],
              }),
            }),
          ],
        }),
        jsx(Group, {
          description: 'Routes implemented by both the Python dev backend and the static engine.',
          title: 'Sample endpoints',
          children: jsxs('div', {
            className: 'sp-rows',
            children: [
              jsx(ListRow, {
                action: jsx(Badge, { variant: 'success', children: '200' }),
                description: 'List every item in the active scenario.',
                hint: 'GET /items',
                title: 'Fetch items',
              }),
              jsx(ListRow, {
                action: jsx(Badge, { variant: 'success', children: '200' }),
                description: 'Create a new item with a non-empty name.',
                hint: 'POST /items  body: { "name": "Gamma" }',
                title: 'Create item',
              }),
              jsx(ListRow, {
                action: jsx(Badge, { variant: 'warn', children: '418' }),
                description: 'Structured PreviewApiError with code, params and detail.',
                hint: 'GET /boom',
                title: 'Structured error',
              }),
            ],
          }),
        }),
        jsx(Group, {
          description: 'Developer actions use SDK host helpers and local storage.',
          title: 'Developer options',
          children: jsxs('div', {
            className: 'sp-stack',
            children: [
              jsxs('div', {
                className: 'sp-rows sp-rows--settings',
                children: [
                  jsx(ToggleRow, {
                    checked: settings.developerMode,
                    description: 'Reveal extra diagnostics in the plugin UI.',
                    label: 'Developer mode',
                    onChange: (checked) => update({ developerMode: checked }),
                  }),
                ],
              }),
              jsx(Textarea, {
                'aria-label': 'Endpoint override',
                onChange: (event) => update({ endpoint: event.target.value }),
                rows: 2,
                value: settings.endpoint,
              }),
              jsxs('div', {
                className: 'sp-wrap',
                children: [
                  jsx(Button, {
                    onClick: async () => {
                      const ok = await ctx.os.writeClipboard(pluginSettingsHref('sample-plugin'))
                      notify({
                        kind: ok ? 'info' : 'error',
                        message: ok ? 'Settings link copied' : 'Could not copy settings link',
                      })
                    },
                    variant: 'outline',
                    children: 'Copy settings link',
                  }),
                  jsx(Button, {
                    onClick: () =>
                      notify({
                        kind: 'error',
                        message: 'This is a demo error notification',
                      }),
                    variant: 'destructive',
                    children: 'Show error toast',
                  }),
                  jsx(Button, {
                    onClick: () => void copySettingsLink(),
                    variant: 'ghost',
                    children: 'Copy registry path',
                  }),
                ],
              }),
              jsx(Separator, {}),
              jsx('pre', {
                className: 'sp-code sp-code--block',
                children: JSON.stringify(settings, null, 2),
              }),
              jsx('div', {
                className: 'sp-caption',
                children: `Storage key: ${STORAGE_KEY} · hint: ${pluginSettingsHref('sample-plugin', 'general')}`,
              }),
            ],
          }),
        }),
      ],
    })

  const body =
    section === 'appearance' ? appearance() : section === 'advanced' ? advanced() : general()
  const titles = {
    general: t('settings_general'),
    appearance: t('settings_appearance'),
    advanced: t('settings_advanced'),
  }
  const descriptions = {
    general: 'Manage how Sample Plugin identifies itself and behaves inside Hermes.',
    appearance: 'Tune density, display options and inspect the active Hermes theme tokens.',
    advanced: 'Check backend connectivity, inspect endpoints and manage developer options.',
  }

  return jsxs('div', {
    className: 'sp-page',
    children: [
      jsx(PageHeader, {
        actions: sharedHeaderActions(),
        description: descriptions[section] || descriptions.general,
        eyebrow: jsx(Badge, { variant: 'outline', children: t('settings') }),
        title: titles[section] || titles.general,
      }),
      jsx('div', {
        className: `sp-settings-body sp-settings-body--${settings.density}`,
        children: body,
      }),
      jsx(ConfirmDialog, {
        confirmLabel: 'Reset settings',
        description:
          'Restore the sample plugin settings to their defaults. This only clears local preview storage.',
        destructive: true,
        onClose: () => setConfirmOpen(false),
        onConfirm: reset,
        open: confirmOpen,
        title: 'Reset plugin settings?',
      }),
    ],
  })
}
