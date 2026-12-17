import { useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import {
  Badge,
  Button,
  Codicon,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Input,
  ListRow,
  Loader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RowButton,
  SearchField,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  Tip,
  ToggleRow,
  WorkspacePageHeaderControl,
  host,
  icons,
  usePluginI18n,
  useQuery,
} from '@hermes/plugin-sdk'
import { getApi } from '../api.js'
import { Demo, Group, PageHeader } from '../components/layout.js'

const CODICONS = [
  'search',
  'settings-gear',
  'play',
  'add',
  'trash',
  'check',
  'info',
  'warning',
  'close',
  'chevron-down',
  'refresh',
  'copy',
  'eye',
  'layers',
  'comment-discussion',
  'rocket',
]

function StatTile({ label, value, hint }) {
  return jsxs('div', {
    className: 'sp-stat',
    children: [
      jsx('div', { className: 'sp-stat__label', children: label }),
      jsx('div', { className: 'sp-stat__value', children: value }),
      hint ? jsx('div', { className: 'sp-stat__hint', children: hint }) : null,
    ].filter(Boolean),
  })
}

function TypoRow({ label, children }) {
  return jsxs('div', {
    className: 'sp-typo-row',
    children: [
      jsx('div', { className: 'sp-typo-row__label', children: label }),
      jsx('div', { className: 'sp-typo-row__sample', children }),
    ],
  })
}

function renderItems({
  query,
  search,
  setSearch,
  draft,
  setDraft,
  adding,
  addItem,
  copyItem,
  inspectItem,
  t,
}) {
  const items = query.data && Array.isArray(query.data.items) ? query.data.items : []
  const normalized = search.trim().toLowerCase()
  const filtered = normalized
    ? items.filter((item) =>
        String(item.name || '')
          .toLowerCase()
          .includes(normalized)
      )
    : items

  if (query.error) {
    return jsx(ErrorState, {
      title: t('error'),
      description: String(query.error.message || query.error),
      children: jsx(Button, {
        onClick: () => void query.refetch(),
        children: 'Try again',
      }),
    })
  }

  if (query.isPending) {
    return jsxs('div', {
      className: 'sp-skeleton-stack',
      children: [
        jsx(Skeleton, { style: { height: 24, width: '42%' } }),
        jsx(Skeleton, { style: { height: 54 } }),
        jsx(Skeleton, { style: { height: 54 } }),
        jsx(Skeleton, { style: { height: 54 } }),
      ],
    })
  }

  const list =
    items.length === 0
      ? jsx(EmptyState, { title: t('empty'), description: t('empty_hint') })
      : filtered.length === 0
        ? jsx(EmptyState, {
            title: 'No matches',
            description: `Nothing matches “${search.trim()}”. Clear the search to see every item.`,
          })
        : jsx('div', {
            className: 'sp-rows',
            children: filtered.map((item) =>
              jsx(
                ListRow,
                {
                  title: item.name,
                  description: `Item #${item.id} · returned by the sample backend`,
                  hint: `GET /items → { id: ${item.id}, name: "${item.name}" }`,
                  action: jsxs('div', {
                    className: 'sp-row-actions',
                    children: [
                      jsx(Tip, {
                        label: 'Copy item name',
                        children: jsx(Button, {
                          'aria-label': `Copy ${item.name}`,
                          onClick: () => void copyItem(item.name),
                          size: 'icon-xs',
                          variant: 'ghost',
                          children: jsx(icons.Copy, { size: 13 }),
                        }),
                      }),
                      jsx(Button, {
                        onClick: () => inspectItem(item),
                        size: 'xs',
                        variant: 'outline',
                        children: 'Inspect',
                      }),
                    ],
                  }),
                },
                String(item.id)
              )
            ),
          })

  return jsxs('div', {
    className: 'sp-stack',
    children: [
      jsxs('div', {
        className: 'sp-toolbar',
        children: [
          jsx(SearchField, {
            'aria-label': t('search_items'),
            containerClassName: 'sp-toolbar__search',
            onChange: setSearch,
            onClear: () => setSearch(''),
            placeholder: t('search_items'),
            value: search,
          }),
        ],
      }),
      jsxs('div', {
        className: 'sp-toolbar sp-toolbar--add',
        children: [
          jsx(Input, {
            'aria-label': 'New item name',
            onChange: (event) => setDraft(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void addItem()
              }
            },
            placeholder: 'New item name…',
            value: draft,
          }),
          jsx(Button, {
            disabled: !draft.trim(),
            loading: adding,
            onClick: () => void addItem(),
            children: t('add_item'),
          }),
        ],
      }),
      jsx(Separator, {}),
      list,
    ],
  })
}

export function App({ ctx }) {
  const t = usePluginI18n()
  const api = getApi()
  const [tab, setTab] = useState('overview')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [inspectItem, setInspectItem] = useState(null)
  const [selectValue, setSelectValue] = useState('automatic')
  const [segment, setSegment] = useState('cards')
  const [compact, setCompact] = useState(false)
  const [notifications, setNotifications] = useState(true)
  const [rowToggle, setRowToggle] = useState(true)
  const [selectedRow, setSelectedRow] = useState('row-1')
  const [fullName, setFullName] = useState('Hermes Preview')
  const [notes, setNotes] = useState(
    'A sample plugin workspace for exploring the Hermes plugin SDK.'
  )

  const query = useQuery({
    queryKey: ['sample-plugin', 'items'],
    queryFn: () => api.items(),
  })

  const addItem = async () => {
    const name = draft.trim()
    if (!name || adding) return
    setAdding(true)
    try {
      await api.addItem(name)
      setDraft('')
      await query.refetch()
      host.notify({ kind: 'info', message: `Added “${name}”` })
    } catch (error) {
      host.notify({
        kind: 'error',
        message: error && error.message ? error.message : 'Could not add item',
      })
    } finally {
      setAdding(false)
    }
  }

  const copyItem = async (name) => {
    const ok = await ctx.os.writeClipboard(name)
    host.notify({
      kind: ok ? 'info' : 'error',
      message: ok ? `Copied “${name}”` : 'Could not copy to clipboard',
    })
  }

  const inspect = (item) => {
    setInspectItem(item)
    setDialogOpen(true)
  }

  const overview = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsxs('section', {
          className: 'sp-hero',
          children: [
            jsxs('div', {
              className: 'sp-hero__main',
              children: [
                jsxs('div', {
                  className: 'sp-eyebrow',
                  children: [
                    jsx(Badge, { children: 'Preview sandbox' }),
                    jsx(Badge, { size: 'xs', variant: 'outline', children: 'v0.1.0' }),
                  ],
                }),
                jsx('h1', { className: 'sp-hero__title', children: t('showcase') }),
                jsx('p', { className: 'sp-hero__desc', children: t('showcase_hint') }),
                jsxs('div', {
                  className: 'sp-hero__actions',
                  children: [
                    jsx(Button, {
                      onClick: () => setTab('components'),
                      children: 'Explore components',
                    }),
                    jsx(Button, {
                      onClick: () => setTab('overlays'),
                      variant: 'outline',
                      children: 'Open overlays',
                    }),
                    jsx(Tip, {
                      label: 'Calls host.notify() in the preview shell',
                      children: jsx(Button, {
                        onClick: () =>
                          host.notify({
                            kind: 'info',
                            message: 'Hello from the sample plugin!',
                          }),
                        size: 'icon-sm',
                        variant: 'ghost',
                        'aria-label': 'Show notification',
                        children: jsx(icons.Info, { size: 15 }),
                      }),
                    }),
                  ],
                }),
              ],
            }),
            jsxs('div', {
              className: 'sp-hero__stats',
              children: [
                jsx(StatTile, { hint: 'mocked primitives', label: 'Components', value: '20+' }),
                jsx(StatTile, { hint: 'demo + empty', label: 'Scenarios', value: '2' }),
                jsx(StatTile, { hint: 'en · ru included', label: 'Locales', value: '14' }),
              ],
            }),
          ],
        }),
        jsx(Group, {
          description:
            'Type scale, body copy, captions, code and quotes inherit the Hermes tokens and scale with the preview text size control.',
          title: t('typography'),
          children: jsxs('div', {
            className: 'sp-typo',
            children: [
              jsx(TypoRow, {
                label: 'Heading 1',
                children: jsx('h2', {
                  className: 'sp-type-h1',
                  children: 'Build native plugin interfaces',
                }),
              }),
              jsx(TypoRow, {
                label: 'Heading 2',
                children: jsx('h3', {
                  className: 'sp-type-h2',
                  children: 'Grouped, readable sections',
                }),
              }),
              jsx(TypoRow, {
                label: 'Heading 3',
                children: jsx('h4', {
                  className: 'sp-type-h3',
                  children: 'Supporting details and labels',
                }),
              }),
              jsx(TypoRow, {
                label: 'Body',
                children: jsx('p', {
                  className: 'sp-type-body',
                  children:
                    'Body text uses the Hermes foreground token and stays readable across light and dark themes. Use it for descriptions, explanations and longer passages inside cards.',
                }),
              }),
              jsx(TypoRow, {
                label: 'Secondary',
                children: jsx('p', {
                  className: 'sp-type-secondary',
                  children:
                    'Secondary copy drops to the muted foreground token for hints, metadata and supporting labels.',
                }),
              }),
              jsx(TypoRow, {
                label: 'Code & mono',
                children: jsxs('div', {
                  className: 'sp-type-inline',
                  children: [
                    jsx('code', {
                      className: 'sp-code',
                      children: "rest('/items', { method: 'POST' })",
                    }),
                    jsx('span', { className: 'sp-type-caption', children: '12.5px caption' }),
                  ],
                }),
              }),
              jsx(TypoRow, {
                label: 'Quote',
                children: jsx('blockquote', {
                  className: 'sp-quote',
                  children:
                    'Every preview surface uses the same Hermes design tokens, so plugin UI matches the host application.',
                }),
              }),
              jsx(TypoRow, {
                label: 'List',
                children: jsxs('ul', {
                  className: 'sp-type-list',
                  children: [
                    jsx('li', { children: 'Search, filter and inspect backend items' }),
                    jsx('li', { children: 'Exercise forms, toggles and selects' }),
                    jsx('li', { children: 'Open dialogs, menus and popovers' }),
                  ],
                }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          description:
            'Backed by GET/POST /items. Switch to the Empty scenario in the preview toolbar to test the empty state.',
          title: t('items'),
          children: renderItems({
            query,
            search,
            setSearch,
            draft,
            setDraft,
            adding,
            addItem,
            copyItem,
            inspectItem: inspect,
            t,
          }),
        }),
      ],
    })

  const components = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsx(Group, {
          description: 'All variants and sizes of the Button primitive.',
          title: 'Buttons',
          children: jsxs('div', {
            className: 'sp-demo-grid',
            children: [
              jsx(Demo, {
                label: 'Variants',
                children: jsxs('div', {
                  className: 'sp-wrap',
                  children: [
                    jsx(Button, { children: 'Default' }),
                    jsx(Button, { variant: 'secondary', children: 'Secondary' }),
                    jsx(Button, { variant: 'outline', children: 'Outline' }),
                    jsx(Button, { variant: 'ghost', children: 'Ghost' }),
                    jsx(Button, { variant: 'destructive', children: 'Destructive' }),
                    jsx(Button, { variant: 'link', children: 'Link' }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'Sizes',
                children: jsxs('div', {
                  className: 'sp-wrap sp-wrap--center',
                  children: [
                    jsx(Button, { size: 'xs', children: 'Extra small' }),
                    jsx(Button, { size: 'sm', children: 'Small' }),
                    jsx(Button, { children: 'Default' }),
                    jsx(Button, { size: 'lg', children: 'Large' }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'States & icons',
                children: jsxs('div', {
                  className: 'sp-wrap sp-wrap--center',
                  children: [
                    jsx(Button, { loading: true, children: 'Loading' }),
                    jsx(Button, { disabled: true, children: 'Disabled' }),
                    jsx(Button, {
                      'aria-label': 'Add item',
                      size: 'icon-sm',
                      variant: 'secondary',
                      children: jsx(icons.Plus, { size: 14 }),
                    }),
                    jsx(Tip, {
                      label: 'Tip: helpful tooltip',
                      children: jsx(Button, {
                        'aria-label': 'More info',
                        size: 'icon-sm',
                        variant: 'outline',
                        children: jsx(icons.Info, { size: 14 }),
                      }),
                    }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'Badges',
                children: jsxs('div', {
                  className: 'sp-wrap sp-wrap--center',
                  children: [
                    jsx(Badge, { children: 'Default' }),
                    jsx(Badge, { variant: 'muted', children: 'Muted' }),
                    jsx(Badge, { variant: 'success', children: 'Success' }),
                    jsx(Badge, { variant: 'warn', children: 'Warning' }),
                    jsx(Badge, { variant: 'destructive', children: 'Error' }),
                    jsx(Badge, { variant: 'outline', children: 'Outline' }),
                    jsx(Badge, { variant: 'solid', children: 'Solid' }),
                    jsx(Badge, { size: 'xs', variant: 'muted', children: 'xs' }),
                  ],
                }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          description: 'Inputs, search, toggles, segmented controls and custom select.',
          title: 'Form controls',
          children: jsxs('div', {
            className: 'sp-demo-grid',
            children: [
              jsx(Demo, {
                label: 'Text fields',
                hint: 'Input, Textarea and SearchField',
                children: jsxs('div', {
                  className: 'sp-stack sp-stack--tight',
                  children: [
                    jsxs('label', {
                      className: 'sp-field',
                      children: [
                        jsx('span', { className: 'sp-field__label', children: 'Workspace name' }),
                        jsx(Input, {
                          onChange: (event) => setFullName(event.target.value),
                          placeholder: 'Workspace name',
                          value: fullName,
                        }),
                      ],
                    }),
                    jsxs('label', {
                      className: 'sp-field',
                      children: [
                        jsx('span', { className: 'sp-field__label', children: 'Notes' }),
                        jsx(Textarea, {
                          onChange: (event) => setNotes(event.target.value),
                          placeholder: 'Write a short description…',
                          rows: 3,
                          value: notes,
                        }),
                      ],
                    }),
                    jsx(SearchField, {
                      'aria-label': 'Search components',
                      onChange: () => {},
                      placeholder: 'Search components…',
                    }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'Choices',
                hint: 'SegmentedControl and Select',
                children: jsxs('div', {
                  className: 'sp-stack sp-stack--tight',
                  children: [
                    jsx(SegmentedControl, {
                      onChange: setSegment,
                      options: [
                        { id: 'cards', icon: icons.Monitor, label: 'Cards' },
                        { id: 'list', icon: icons.Layers3, label: 'List' },
                        { id: 'table', icon: icons.BarChart3, label: 'Table' },
                      ],
                      value: segment,
                    }),
                    jsxs(Select, {
                      onValueChange: setSelectValue,
                      value: selectValue,
                      children: [
                        jsx(SelectTrigger, { children: jsx(SelectValue, {}) }, 'trigger'),
                        jsx(
                          SelectContent,
                          {
                            children: [
                              jsx(
                                SelectItem,
                                { value: 'automatic', children: 'Automatic sync' },
                                'automatic'
                              ),
                              jsx(
                                SelectItem,
                                { value: 'manual', children: 'Manual sync' },
                                'manual'
                              ),
                              jsx(SelectItem, { value: 'off', children: 'Sync disabled' }, 'off'),
                            ],
                          },
                          'content'
                        ),
                      ],
                    }),
                    jsx('div', {
                      className: 'sp-caption',
                      children: `Selected: ${selectValue} · Layout: ${segment}`,
                    }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'Switches',
                hint: 'Switch and ToggleRow',
                children: jsxs('div', {
                  className: 'sp-stack sp-stack--tight',
                  children: [
                    jsxs('div', {
                      className: 'sp-inline',
                      children: [
                        jsx(Switch, {
                          'aria-label': 'Compact mode',
                          checked: compact,
                          onCheckedChange: setCompact,
                        }),
                        jsx('span', { className: 'sp-inline__text', children: 'Compact mode' }),
                      ],
                    }),
                    jsxs('div', {
                      className: 'sp-inline',
                      children: [
                        jsx(Switch, {
                          'aria-label': 'Compact switch xs',
                          checked: notifications,
                          onCheckedChange: setNotifications,
                          size: 'xs',
                        }),
                        jsx('span', {
                          className: 'sp-inline__text',
                          children: 'Notifications (xs switch)',
                        }),
                      ],
                    }),
                    jsx(ToggleRow, {
                      checked: rowToggle,
                      description: 'Show the full row layout with label and description.',
                      label: 'Sync on startup',
                      onChange: setRowToggle,
                    }),
                  ],
                }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          description: 'ListRow variations, RowButton and WorkspacePageHeaderControl.',
          title: 'Lists & layout',
          children: jsxs('div', {
            className: 'sp-stack',
            children: [
              jsxs('div', {
                className: 'sp-rows',
                children: [
                  jsx(ListRow, {
                    action: jsx(Badge, { variant: 'success', children: 'Connected' }),
                    description: 'Default ListRow with title, description, hint and action.',
                    hint: 'GET /health → { ok: true }',
                    title: 'Connection status',
                  }),
                  jsx(ListRow, {
                    action: jsx(Button, { size: 'xs', variant: 'outline', children: 'Configure' }),
                    description: 'Wide ListRow moves the action into the title row.',
                    title: 'Wide layout',
                    wide: true,
                  }),
                  jsx(ListRow, {
                    action: jsx(Button, { size: 'xs', variant: 'ghost', children: 'Open' }),
                    below: jsx(Textarea, {
                      'aria-label': 'Row note',
                      placeholder: 'Inline content below the row…',
                      rows: 2,
                    }),
                    description: 'ListRow with a custom node below the description.',
                    title: 'With extra content',
                  }),
                ],
              }),
              jsx(Separator, {}),
              jsxs('div', {
                className: 'sp-rows',
                children: ['row-1', 'row-2', 'row-3'].map((id, index) =>
                  jsx(
                    RowButton,
                    {
                      'aria-pressed': selectedRow === id,
                      className: `sp-select-row${selectedRow === id ? ' is-selected' : ''}`,
                      onClick: () => setSelectedRow(id),
                      children: jsxs('span', {
                        className: 'sp-select-row__inner',
                        children: [
                          jsx(Badge, {
                            variant: selectedRow === id ? 'default' : 'muted',
                            children: index + 1,
                          }),
                          jsx('span', { children: `RowButton ${index + 1} — click to select` }),
                        ],
                      }),
                    },
                    id
                  )
                ),
              }),
              jsx('div', {
                className: 'sp-header-demo',
                children: jsx(WorkspacePageHeaderControl, {
                  children: jsxs('div', {
                    className: 'sp-header-demo__tab',
                    children: [
                      jsx(icons.Layers3, { size: 13 }),
                      jsx('span', { children: 'WorkspacePageHeaderControl' }),
                    ],
                  }),
                }),
              }),
            ],
          }),
        }),
        jsx(Group, {
          description: 'Loaders, skeletons, empty and error states.',
          title: 'Feedback & states',
          children: jsxs('div', {
            className: 'sp-demo-grid',
            children: [
              jsx(Demo, {
                label: 'Loading',
                children: jsxs('div', {
                  className: 'sp-stack sp-stack--tight',
                  children: [
                    jsxs('div', {
                      className: 'sp-inline',
                      children: [
                        jsx(Loader, { label: 'Loading' }),
                        jsx('span', {
                          className: 'sp-inline__text',
                          children: 'Loader with label',
                        }),
                      ],
                    }),
                    jsx(Skeleton, { style: { height: 12 } }),
                    jsx(Skeleton, { style: { height: 12, width: '72%' } }),
                    jsx(Skeleton, { style: { height: 48 } }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'EmptyState',
                children: jsx(EmptyState, {
                  title: 'Nothing here yet',
                  description: 'Use the scenario switcher to test the live empty state too.',
                }),
              }),
              jsx(Demo, {
                label: 'ErrorState',
                children: jsx(ErrorState, {
                  title: 'Sample error state',
                  description: 'Shown when a request fails with a structured PreviewApiError.',
                  children: jsx(Button, {
                    onClick: () => host.notify({ kind: 'info', message: 'Retry clicked' }),
                    size: 'sm',
                    variant: 'outline',
                    children: 'Retry',
                  }),
                }),
              }),
            ],
          }),
        }),
      ],
    })

  const overlays = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsx(Group, {
          description: 'Select, DropdownMenu and Popover open in place without leaving the page.',
          title: 'Menus & popovers',
          children: jsxs('div', {
            className: 'sp-demo-grid',
            children: [
              jsx(Demo, {
                label: 'Select',
                hint: 'Select / SelectTrigger / SelectContent / SelectItem',
                children: jsxs('div', {
                  className: 'sp-stack sp-stack--tight',
                  children: [
                    jsxs(Select, {
                      onValueChange: setSelectValue,
                      value: selectValue,
                      children: [
                        jsx(SelectTrigger, { children: jsx(SelectValue, {}) }, 'trigger'),
                        jsx(
                          SelectContent,
                          {
                            children: [
                              jsx(
                                SelectItem,
                                { value: 'automatic', children: 'Automatic sync' },
                                'automatic'
                              ),
                              jsx(
                                SelectItem,
                                { value: 'manual', children: 'Manual sync' },
                                'manual'
                              ),
                              jsx(SelectItem, { value: 'off', children: 'Sync disabled' }, 'off'),
                            ],
                          },
                          'content'
                        ),
                      ],
                    }),
                    jsx('div', { className: 'sp-caption', children: `Value: ${selectValue}` }),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'DropdownMenu',
                children: jsxs(DropdownMenu, {
                  children: [
                    jsx(
                      DropdownMenuTrigger,
                      {
                        asChild: true,
                        children: jsx(Button, {
                          variant: 'outline',
                          children: jsxs('span', {
                            className: 'sp-inline',
                            children: [jsx(icons.MoreHorizontal, { size: 14 }), 'Actions'],
                          }),
                        }),
                      },
                      'trigger'
                    ),
                    jsx(
                      DropdownMenuContent,
                      {
                        children: [
                          jsx(
                            DropdownMenuItem,
                            {
                              onSelect: () =>
                                host.notify({ kind: 'info', message: 'Edit selected' }),
                              children: 'Edit item',
                            },
                            'edit'
                          ),
                          jsx(
                            DropdownMenuItem,
                            {
                              onSelect: () =>
                                host.notify({ kind: 'info', message: 'Duplicate selected' }),
                              children: 'Duplicate',
                            },
                            'duplicate'
                          ),
                          jsx(DropdownMenuSeparator, {}, 'sep'),
                          jsx(
                            DropdownMenuItem,
                            {
                              disabled: true,
                              children: 'Disabled action',
                            },
                            'disabled'
                          ),
                          jsx(
                            DropdownMenuItem,
                            {
                              onSelect: () =>
                                host.notify({ kind: 'error', message: 'Deleted (demo)' }),
                              children: 'Delete',
                            },
                            'delete'
                          ),
                        ],
                      },
                      'content'
                    ),
                  ],
                }),
              }),
              jsx(Demo, {
                label: 'Popover',
                children: jsxs(Popover, {
                  children: [
                    jsx(
                      PopoverTrigger,
                      {
                        asChild: true,
                        children: jsx(Button, { variant: 'outline', children: 'Show details' }),
                      },
                      'trigger'
                    ),
                    jsx(
                      PopoverContent,
                      {
                        children: [
                          jsx(
                            'div',
                            { className: 'sp-popover-title', children: 'Popover content' },
                            'title'
                          ),
                          jsx(
                            'p',
                            {
                              className: 'sp-popover-text',
                              children:
                                'Use popovers for compact contextual details, help text or quick settings.',
                            },
                            'text'
                          ),
                          jsx(
                            Button,
                            {
                              onClick: () =>
                                host.notify({ kind: 'info', message: 'Popover action' }),
                              size: 'xs',
                              children: 'Action',
                            },
                            'action'
                          ),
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
          description: 'Dialog, ConfirmDialog and toast notifications from host.notify.',
          title: 'Dialogs & notifications',
          children: jsxs('div', {
            className: 'sp-demo-grid',
            children: [
              jsxs(Dialog, {
                onOpenChange: setDialogOpen,
                open: dialogOpen,
                children: [
                  jsx(
                    Button,
                    {
                      onClick: () => {
                        setInspectItem(null)
                        setDialogOpen(true)
                      },
                      variant: 'secondary',
                      children: 'Open Dialog',
                    },
                    'trigger'
                  ),
                  jsx(
                    DialogContent,
                    {
                      children: jsxs('div', {
                        className: 'sp-stack',
                        children: [
                          jsxs(
                            DialogHeader,
                            {
                              children: [
                                jsx(
                                  DialogTitle,
                                  {
                                    children: inspectItem
                                      ? `Inspect “${inspectItem.name}”`
                                      : 'Dialog title',
                                  },
                                  'title'
                                ),
                                jsx(
                                  DialogDescription,
                                  {
                                    children: inspectItem
                                      ? 'Raw item payload returned by the sample backend.'
                                      : 'DialogHeader, DialogTitle, DialogDescription and DialogFooter.',
                                  },
                                  'description'
                                ),
                              ],
                            },
                            'header'
                          ),
                          jsx(
                            'pre',
                            {
                              className: 'sp-code sp-code--block',
                              children: JSON.stringify(
                                inspectItem || { id: 0, name: 'example item', status: 'ready' },
                                null,
                                2
                              ),
                            },
                            'body'
                          ),
                          jsxs(
                            DialogFooter,
                            {
                              children: [
                                jsx(
                                  Button,
                                  {
                                    onClick: () => setDialogOpen(false),
                                    variant: 'ghost',
                                    children: 'Close',
                                  },
                                  'cancel'
                                ),
                                jsx(
                                  Button,
                                  {
                                    onClick: () => {
                                      setDialogOpen(false)
                                      host.notify({ kind: 'info', message: 'Dialog confirmed' })
                                    },
                                    children: 'Confirm',
                                  },
                                  'confirm'
                                ),
                              ],
                            },
                            'footer'
                          ),
                        ],
                      }),
                    },
                    'content'
                  ),
                ],
              }),
              jsxs('div', {
                className: 'sp-demo sp-demo--plain',
                children: [
                  jsx('div', { className: 'sp-demo__label', children: 'ConfirmDialog' }),
                  jsx('button', {
                    className: 'sp-action-card',
                    onClick: () => setConfirmOpen(true),
                    type: 'button',
                    children: jsxs('span', {
                      className: 'sp-action-card__text',
                      children: [
                        jsx('span', {
                          className: 'sp-action-card__title',
                          children: 'Delete workspace data',
                        }),
                        jsx('span', {
                          className: 'sp-action-card__desc',
                          children:
                            'Demonstrates destructive confirmation with busy and error states.',
                        }),
                      ],
                    }),
                  }),
                ],
              }),
              jsx(Demo, {
                label: 'Toasts',
                hint: 'host.notify({ kind, message })',
                children: jsxs('div', {
                  className: 'sp-wrap',
                  children: [
                    jsx(Button, {
                      onClick: () =>
                        host.notify({ kind: 'info', message: 'Preview action completed' }),
                      variant: 'secondary',
                      children: 'Info toast',
                    }),
                    jsx(Button, {
                      onClick: () =>
                        host.notify({ kind: 'error', message: 'Something went wrong (demo)' }),
                      variant: 'destructive',
                      children: 'Error toast',
                    }),
                  ],
                }),
              }),
            ],
          }),
        }),
      ],
    })

  const iconsTab = () =>
    jsxs('div', {
      className: 'sp-stack',
      children: [
        jsx(Group, {
          description: 'Every icon exposed by the mock SDK icon registry.',
          title: 'SDK icons',
          children: jsx('div', {
            className: 'sp-icon-grid',
            children: Object.entries(icons).map(([name, Icon]) =>
              jsxs(
                'div',
                {
                  className: 'sp-icon-tile',
                  children: [
                    jsx(Icon, { size: 20 }),
                    jsx('span', { className: 'sp-icon-tile__name', children: name }),
                  ],
                },
                name
              )
            ),
          }),
        }),
        jsx(Group, {
          description: 'Codicon font glyphs with optional size and spin modifier.',
          title: 'Codicons',
          children: jsx('div', {
            className: 'sp-icon-grid',
            children: CODICONS.map((name) =>
              jsxs(
                'div',
                {
                  className: 'sp-icon-tile',
                  children: [
                    jsx(Codicon, {
                      name,
                      size: 18,
                      spinning: name === 'refresh',
                    }),
                    jsx('span', { className: 'sp-icon-tile__name', children: name }),
                  ],
                },
                name
              )
            ),
          }),
        }),
        jsx(Group, {
          description: 'Tooltips are purely CSS and work with any positioned trigger.',
          title: 'Tooltips',
          children: jsxs('div', {
            className: 'sp-wrap sp-wrap--center',
            children: [
              jsx(Tip, {
                label: 'Tooltip on top (default)',
                children: jsx(Button, { variant: 'outline', children: 'Top tip' }),
              }),
              jsx(Tip, {
                label: 'Tooltip below',
                placement: 'bottom',
                children: jsx(Button, { variant: 'outline', children: 'Bottom tip' }),
              }),
              jsx(Tip, {
                label: 'Bottom-end placement',
                placement: 'bottom-end',
                children: jsx(Button, { variant: 'outline', children: 'Bottom end tip' }),
              }),
            ],
          }),
        }),
      ],
    })

  const tabContent =
    tab === 'components'
      ? components()
      : tab === 'overlays'
        ? overlays()
        : tab === 'icons'
          ? iconsTab()
          : overview()

  return jsxs('div', {
    className: 'sp-page',
    children: [
      jsx(PageHeader, {
        actions: jsxs('div', {
          className: 'sp-wrap',
          children: [
            jsx(Tip, {
              label: 'Copy a preview link to the clipboard',
              children: jsx(Button, {
                'aria-label': 'Copy preview link',
                onClick: async () => {
                  const ok = await ctx.os.writeClipboard(window.location.href)
                  host.notify({
                    kind: ok ? 'info' : 'error',
                    message: ok ? 'Preview link copied' : 'Could not copy link',
                  })
                },
                size: 'icon-sm',
                variant: 'outline',
                children: jsx(icons.Copy, { size: 14 }),
              }),
            }),
            jsx(Button, {
              onClick: () => host.notify({ kind: 'info', message: 'Primary action clicked' }),
              children: 'Primary action',
            }),
          ],
        }),
        description: t('showcase_hint'),
        eyebrow: jsx(Badge, { variant: 'solid', children: t('ready') }),
        title: t('showcase'),
      }),
      jsx(Tabs, {
        onValueChange: setTab,
        value: tab,
        children: jsxs('div', {
          className: 'sp-tabs-wrap',
          children: [
            jsx(TabsList, {
              children: [
                jsx(TabsTrigger, { value: 'overview', children: t('overview') }, 'overview'),
                jsx(TabsTrigger, { value: 'components', children: t('components') }, 'components'),
                jsx(TabsTrigger, { value: 'overlays', children: t('overlays') }, 'overlays'),
                jsx(TabsTrigger, { value: 'icons', children: t('icons') }, 'icons'),
              ],
            }),
            jsx('div', { className: 'sp-tab-panel', children: tabContent }),
          ],
        }),
      }),
      jsx(ConfirmDialog, {
        confirmLabel: 'Delete data',
        description:
          'This demo shows the ConfirmDialog busy state and how host feedback is surfaced after an async action.',
        destructive: true,
        onClose: () => setConfirmOpen(false),
        onConfirm: async () => {
          await new Promise((resolve) => window.setTimeout(resolve, 450))
          host.notify({ kind: 'info', message: 'Demo data deleted' })
        },
        open: confirmOpen,
        title: 'Delete workspace data?',
      }),
    ],
  })
}
