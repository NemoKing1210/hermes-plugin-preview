import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { usePluginI18n } from '../../src/browser/sdk/index.js'
import { readFileSync } from 'node:fs'
import { definePreview, defineStaticBackend } from '../../src/browser/index.js'
import { createTestBackend, createTestServices, renderPreview } from '../../src/testing/index.js'

function makeDefinition() {
  const backend = defineStaticBackend({
    reset: (scenario, ctx) => {
      const scenarios = ctx.dataset.scenarios || {}
      const seed = scenarios[scenario] || { items: [] }
      return { items: ctx.helpers.clone(seed.items || []) }
    },
    handle(ctx) {
      if (ctx.method === 'GET' && ctx.path === '/items') return { items: ctx.state.items }
      return {}
    },
  })
  return definePreview({
    navigation: [
      {
        id: 'views',
        label: 'Views',
        items: [
          { id: 'page', label: 'Page', view: 'page', section: 'general' },
          { id: 'settings', label: 'Settings', view: 'settings', section: 'general' },
        ],
      },
    ],
    scenarios: [{ id: 'demo', label: 'Demo' }],
    controls: [{ id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] }],
    staticBackend: backend,
    render({ view, section, controls, services }) {
      return createElement(
        'div',
        { 'data-view': view, 'data-section': section },
        `${controls.loading}|${services.config.marker || ''}`
      )
    },
  })
}

test('renderPreview renders the default or custom route with control values and services', () => {
  const definition = makeDefinition()
  assert.equal(
    renderPreview(definition),
    '<div data-view="page" data-section="general">none|</div>'
  )
  assert.equal(
    renderPreview(definition, {
      controls: { loading: 'app' },
      route: { view: 'settings', section: 'general' },
      services: { config: { marker: 'custom' } },
    }),
    '<div data-view="settings" data-section="general">app|custom</div>'
  )
  assert.equal(typeof createTestServices().rest, 'function')
  assert.throws(() => createTestServices().rest('/x'), /provide services\.rest/)
})

test('createTestBackend drives a static backend definition through scenarios', async () => {
  const definition = makeDefinition()
  const backend = await createTestBackend(definition, {
    dataset: {
      scenarios: {
        demo: { items: [{ id: 1, name: 'Alpha' }] },
        empty: { items: [] },
      },
    },
    scenario: 'demo',
  })
  assert.deepEqual(await backend.request('/items'), { items: [{ id: 1, name: 'Alpha' }] })
  await backend.reset('empty')
  assert.deepEqual(await backend.state(), { scenario: 'empty' })
  assert.deepEqual(await backend.request('/items'), { items: [] })
  await assert.rejects(() => createTestBackend(makeDefinitionWithoutBackend()), /staticBackend/)
})

function makeDefinitionWithoutBackend() {
  const definition = makeDefinition()
  return { ...definition, staticBackend: null }
}

test('testing entry has no Node imports and package exports ./testing', () => {
  const source = readFileSync(new URL('../../src/testing/index.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /from ['"]node:/)
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  assert.ok(pkg.exports['./testing'])
  assert.equal(pkg.exports['./testing'].default, './src/testing/index.js')
})

test('renderPreview applies definition i18n and requested locale', () => {
  const definition = definePreview({
    navigation: [{ id: 'v', label: 'V', items: [{ id: 'p', label: 'P', view: 'page' }] }],
    scenarios: [{ id: 'demo', label: 'Demo' }],
    i18n: {
      en: { hello: 'Hello' },
      ru: { hello: 'Привет' },
    },
    render() {
      return createElement(function Probe() {
        const t = usePluginI18n()
        return createElement('span', null, t('hello'))
      })
    },
  })
  assert.equal(renderPreview(definition, { locale: 'ru' }), '<span>Привет</span>')
  assert.equal(renderPreview(definition, { locale: 'en' }), '<span>Hello</span>')
})
