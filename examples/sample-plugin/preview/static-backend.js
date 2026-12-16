import { PreviewApiError, defineStaticBackend, reply } from '@nemoking1210/hermes-plugin-preview'

function nextItemId(items) {
  let max = 0
  for (const item of items) {
    if (item && typeof item.id === 'number' && item.id > max) max = item.id
  }
  return max + 1
}

export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    const scenarios = ctx.dataset && ctx.dataset.scenarios ? ctx.dataset.scenarios : {}
    const seed = scenarios[scenario]
    const items = seed && Array.isArray(seed.items) ? seed.items : []
    return ctx.helpers.clone({ items })
  },
  handle(ctx) {
    const { method, path, query, body, state, scenario } = ctx

    if (method === 'GET' && path === '/items') {
      return { items: state.items }
    }
    if (method === 'POST' && path === '/items') {
      const name = body && typeof body === 'object' ? body.name : undefined
      if (typeof name !== 'string' || !name.trim()) {
        throw new PreviewApiError('bad_request', {
          status: 400,
          params: { field: 'name' },
          detail: 'Name required',
        })
      }
      const item = { id: nextItemId(state.items), name: name.trim() }
      state.items = [...state.items, item]
      return { items: state.items }
    }
    if (method === 'GET' && path === '/export') {
      const format = query.get('format') || 'json'
      if (format !== 'json') {
        throw new PreviewApiError('bad_request', {
          status: 400,
          params: { field: 'format' },
          detail: 'Unsupported format',
        })
      }
      return reply.download(
        'items.json',
        'application/json',
        JSON.stringify({ items: state.items }, null, 2)
      )
    }
    if (method === 'GET' && path === '/boom') {
      throw new PreviewApiError('boom', {
        status: 418,
        params: { x: 1 },
        detail: 'boom detail',
      })
    }
    if (method === 'GET' && path === '/plugin-error') {
      throw new PreviewApiError('conflict', { status: 409 })
    }
    if (method === 'GET' && path === '/crash') {
      throw new Error('sample plugin crash')
    }
    if (method === 'GET' && path === '/health') {
      return { ok: true, scenario }
    }
    throw new PreviewApiError('not_found', { status: 404 })
  },
})
