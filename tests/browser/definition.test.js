import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_LOCALES } from '../../src/browser/locales.js'
import { definePreview } from '../../src/browser/index.js'

function baseDefinition() {
  return {
    navigation: [
      { id: 'views', label: 'Views', items: [{ id: 'page', label: 'Page', view: 'page' }] },
    ],
    scenarios: [{ id: 'demo', label: 'Demo', description: 'Demo data' }],
    render: () => null,
  }
}

test('definePreview normalizes defaults and freezes the result', () => {
  const definition = definePreview(baseDefinition())

  assert.equal(definition.locales, DEFAULT_LOCALES)
  assert.deepEqual(definition.styles, [])
  assert.deepEqual(definition.i18n, {})
  assert.deepEqual(definition.controls, [])
  assert.deepEqual(definition.states, [])
  assert.deepEqual(definition.sdk, {})
  assert.equal(definition.staticBackend, null)
  assert.equal(typeof definition.setup, 'function')
  assert.deepEqual(definition.setup(), {})
  assert.equal(definition.__preview, true)
  assert.equal(Object.isFrozen(definition), true)
})

test('definePreview preserves passed optional fields', () => {
  const locales = [
    ['en', 'English'],
    ['ru', 'Русский'],
  ]
  const styles = ['.demo { color: red; }']
  const i18n = { en: { title: 'Demo' } }
  const sdk = { host: { openExternal: () => true } }
  const staticBackend = { version: 1 }
  const setup = () => ({ onRouteChange: () => {} })
  const source = { ...baseDefinition(), locales, styles, i18n, sdk, staticBackend, setup }
  const definition = definePreview(source)

  assert.equal(definition.locales, locales)
  assert.equal(definition.styles, styles)
  assert.equal(definition.i18n, i18n)
  assert.equal(definition.sdk, sdk)
  assert.equal(definition.staticBackend, staticBackend)
  assert.equal(definition.setup, setup)
  assert.equal(definition.navigation, source.navigation)
  assert.equal(definition.scenarios, source.scenarios)
  assert.equal(definition.render, source.render)
  assert.equal(definition.__preview, true)
})

test('definePreview validates navigation', () => {
  assert.throws(() => definePreview({ ...baseDefinition(), navigation: undefined }), /navigation/)
  assert.throws(() => definePreview({ ...baseDefinition(), navigation: [] }), /navigation/)
  assert.throws(() => definePreview({ ...baseDefinition(), navigation: 'views' }), /navigation/)
})

test('definePreview validates scenarios and their ids', () => {
  assert.throws(() => definePreview({ ...baseDefinition(), scenarios: undefined }), /scenarios/)
  assert.throws(() => definePreview({ ...baseDefinition(), scenarios: [] }), /scenarios/)
  assert.throws(() => definePreview({ ...baseDefinition(), scenarios: 'demo' }), /scenarios/)
  assert.throws(
    () => definePreview({ ...baseDefinition(), scenarios: [{ id: '', label: 'Empty' }] }),
    /scenario/i
  )
  assert.throws(
    () =>
      definePreview({
        ...baseDefinition(),
        scenarios: [
          { id: 'demo', label: 'Demo', description: 'One' },
          { id: 'demo', label: 'Again', description: 'Two' },
        ],
      }),
    /duplicate/i
  )
})

test('definePreview validates render', () => {
  assert.throws(() => definePreview({ ...baseDefinition(), render: undefined }), /render/)
  assert.throws(() => definePreview({ ...baseDefinition(), render: 'not a function' }), /render/)
})

test('definePreview accepts controls and states and validates them', () => {
  const controls = [{ id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] }]
  const states = [{ id: 'loading-app', label: 'App loading', controls: { loading: 'app' } }]
  const definition = definePreview({ ...baseDefinition(), controls, states })
  assert.equal(definition.controls.length, 1)
  assert.equal(definition.controls[0].id, 'loading')
  assert.equal(definition.states.length, 1)
  assert.equal(definition.states[0].id, 'loading-app')
  assert.throws(
    () => definePreview({ ...baseDefinition(), controls: [{ id: 'a', type: 'nope', label: 'A' }] }),
    /unknown control type/i
  )
  assert.throws(
    () => definePreview({ ...baseDefinition(), states: [{ id: '', label: 'Empty' }] }),
    /state/i
  )
})

test('definePreview validates navigation item metadata', () => {
  const base = () => ({
    navigation: [
      {
        id: 'views',
        label: 'Views',
        items: [
          {
            id: 'page',
            label: 'Page',
            view: 'page',
            params: { tab: 'x' },
            visibleWhen: { control: 'x', equals: 1 },
          },
        ],
      },
    ],
    scenarios: [{ id: 'demo', label: 'Demo' }],
    render: () => null,
  })
  assert.doesNotThrow(() => definePreview(base()))
  const badParams = base()
  badParams.navigation[0].items[0].params = 'x'
  assert.throws(() => definePreview(badParams), /navigation.*params/i)
  const badVisibility = base()
  badVisibility.navigation[0].items[0].visibleWhen = 'yes'
  assert.throws(() => definePreview(badVisibility), /navigation.*visibleWhen/i)
})

test('definePreview normalizes shell slots and rejects invalid entries', () => {
  const component = () => null
  const definition = definePreview({
    ...baseDefinition(),
    shell: {
      toolbar: [
        { id: 't', component, order: 2 },
        { id: 'u', component, order: 1 },
      ],
    },
  })
  assert.deepEqual(
    definition.shell.toolbar.map((entry) => entry.id),
    ['u', 't']
  )
  assert.deepEqual(definition.shell.controlsBefore, [])
  assert.throws(
    () => definePreview({ ...baseDefinition(), shell: { toolbar: [{ id: 't' }] } }),
    /shell.*component/i
  )
  assert.throws(
    () =>
      definePreview({
        ...baseDefinition(),
        shell: { toolbar: [{ id: 't', component }], controlsAfter: [{ id: 't', component }] },
      }),
    /duplicate/i
  )
  assert.throws(() => definePreview({ ...baseDefinition(), shell: { bogus: [] } }), /shell/i)
})

test('definePreview normalizes plugin tab definitions in shell', () => {
  const component = () => null
  const icon = () => null
  const definition = definePreview({
    ...baseDefinition(),
    shell: {
      sidebarTabs: [
        { id: 'extra', label: 'Extra', component, icon, order: 20 },
        { id: 'early', label: 'Early', component, order: 1 },
      ],
      controlsTabs: [{ id: 'debug', label: 'Debug', component }],
    },
  })
  assert.deepEqual(
    definition.shell.sidebarTabs.map((tab) => tab.id),
    ['early', 'extra']
  )
  assert.equal(definition.shell.controlsTabs[0].id, 'debug')
  assert.equal(definition.shell.controlsTabs[0].order, 10)
  assert.throws(
    () =>
      definePreview({
        ...baseDefinition(),
        shell: { sidebarTabs: [{ id: 't', label: 'T' }] },
      }),
    /component/i
  )
  assert.throws(
    () =>
      definePreview({
        ...baseDefinition(),
        shell: {
          sidebarTabs: [
            { id: 't', label: 'T', component },
            { id: 't', label: 'Again', component },
          ],
        },
      }),
    /duplicate/i
  )
  assert.throws(
    () =>
      definePreview({
        ...baseDefinition(),
        shell: { controlsTabs: [{ id: 'network', label: 'N', component }] },
      }),
    /reserved|built-in/i
  )
  assert.throws(
    () =>
      definePreview({
        ...baseDefinition(),
        shell: { sidebarTabs: [{ id: 't', label: '', component }] },
      }),
    /label/i
  )
})
