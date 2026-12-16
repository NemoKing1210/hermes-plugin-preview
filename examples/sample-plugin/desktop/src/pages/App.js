import { EmptyState, ErrorState, Skeleton, usePluginI18n, useQuery } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'
import { getApi } from '../api.js'

export function App() {
  const t = usePluginI18n()
  const api = getApi()
  const query = useQuery({
    queryKey: ['sample-plugin', 'items'],
    queryFn: () => api.items(),
  })

  if (query.isPending) {
    return jsx('div', { className: 'sp-page', children: jsx(Skeleton, {}) })
  }
  if (query.error) {
    return jsx('div', {
      className: 'sp-page',
      children: jsx(ErrorState, {
        title: t('error'),
        description: String(query.error.message || query.error),
      }),
    })
  }

  const items = query.data && Array.isArray(query.data.items) ? query.data.items : []
  if (!items.length) {
    return jsx('div', {
      className: 'sp-page',
      children: jsx(EmptyState, { title: t('empty'), description: t('empty_hint') }),
    })
  }

  return jsxs('div', {
    className: 'sp-page',
    children: [
      jsx('h1', { className: 'sp-title', children: t('items') }),
      jsx('ul', {
        className: 'sp-list',
        children: items.map((item) =>
          jsx(
            'li',
            {
              className: 'sp-item',
              children: jsx('span', { className: 'sp-item__name', children: item.name }),
            },
            String(item.id ?? item.name)
          )
        ),
      }),
    ],
  })
}
