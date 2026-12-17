import { PreviewApiError, defineStaticBackend } from '@nemoking/hermes-plugin-preview'

export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    const scenarios = (ctx.dataset && ctx.dataset.scenarios) || {}
    const seed = scenarios[scenario] || { items: [] }
    return { items: ctx.helpers.clone(seed.items || []) }
  },
  handle(ctx) {
    if (ctx.method === 'GET' && ctx.path === '/health') {
      return { ok: true, scenario: ctx.scenario }
    }
    if (ctx.method === 'GET' && ctx.path === '/items') return { items: ctx.state.items }
    if (ctx.method === 'POST' && ctx.path === '/items') {
      const name = ctx.body && ctx.body.name
      if (typeof name !== 'string' || !name.trim()) {
        throw new PreviewApiError('bad_request', {
          status: 400,
          params: { field: 'name' },
          detail: null,
        })
      }
      const item = { id: `item-${ctx.state.items.length + 1}`, name: name.trim() }
      ctx.state.items.push(item)
      return { item }
    }
    const deleteMatch = ctx.path.match(/^\/items\/([^/]+)$/)
    if (ctx.method === 'DELETE' && deleteMatch) {
      const id = decodeURIComponent(deleteMatch[1])
      const index = ctx.state.items.findIndex((item) => item.id === id)
      if (index < 0) {
        throw new PreviewApiError('item_not_found', { status: 404, params: { id }, detail: null })
      }
      ctx.state.items.splice(index, 1)
      return { removed: id }
    }
    if (ctx.method === 'GET' && ctx.path === '/echo') {
      return { q: ctx.query.get('q'), method: ctx.method }
    }
    if (ctx.method === 'GET' && ctx.path === '/now') {
      return { now: ctx.helpers.now().toISOString() }
    }
    throw new PreviewApiError('not_found', { status: 404, params: {}, detail: null })
  },
})
