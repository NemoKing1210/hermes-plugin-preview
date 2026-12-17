import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateNavigation, resolveRouteItem } from '../../src/browser/shell/navigation.js'

const navigation = [
  {
    id: 'views',
    label: 'Views',
    items: [
      {
        id: 'page',
        label: ({ controls }) => `Page ${controls.mode || ''}`.trim(),
        view: 'page',
        visibleWhen: { control: 'showPage', equals: true },
        badge: ({ scenario }) => (scenario === 'demo' ? '3' : null),
        description: 'Main page',
        params: { tab: 'x' },
      },
      {
        id: 'hidden',
        label: 'Hidden',
        view: 'hidden',
        visibleWhen: (values) => values.showHidden === true,
      },
      {
        id: 'always',
        label: 'Always',
        view: 'settings',
        section: 'general',
        disabledWhen: { control: 'locked', equals: true },
      },
    ],
  },
  {
    id: 'empty',
    label: 'Empty',
    items: [
      {
        id: 'gone',
        label: 'Gone',
        view: 'gone',
        visibleWhen: { control: 'showPage', equals: false },
      },
    ],
  },
]

test('evaluateNavigation filters, resolves labels/badges and does not mutate input', () => {
  const before = JSON.stringify(navigation)
  const evaluated = evaluateNavigation(navigation, {
    controls: { showPage: true, showHidden: false, locked: true },
    scenario: 'demo',
    route: { view: 'page' },
  })
  assert.equal(JSON.stringify(navigation), before)
  assert.equal(evaluated.length, 1)
  assert.equal(evaluated[0].items.length, 2)
  assert.equal(evaluated[0].items[0].label, 'Page')
  assert.equal(evaluated[0].items[0].badge, '3')
  assert.equal(evaluated[0].items[0].params.tab, 'x')
  assert.equal(evaluated[0].items[0].disabled, undefined)
  assert.equal(evaluated[0].items[1].disabled, true)
  assert.deepEqual(
    evaluated[0].items.map((item) => item.id),
    ['page', 'always']
  )
})

test('evaluateNavigation omits groups with no visible items and fails open on invalid conditions', () => {
  const evaluated = evaluateNavigation(
    [
      { id: 'g', label: 'G', items: [{ id: 'a', label: 'A', view: 'page', visibleWhen: 123 }] },
      { id: 'h', label: 'H', items: [{ id: 'b', label: 'B', view: 'x', visibleWhen: false }] },
    ],
    { controls: {} }
  )
  assert.equal(evaluated.length, 1)
  assert.equal(evaluated[0].items[0].id, 'a')
})

test('resolveRouteItem matches view, section and params', () => {
  const evaluated = evaluateNavigation(navigation, { controls: { showPage: true } })
  assert.equal(resolveRouteItem(evaluated, 'page', undefined, { tab: 'x' }).id, 'page')
  assert.equal(resolveRouteItem(evaluated, 'page', undefined, { tab: 'y' }), null)
  assert.equal(resolveRouteItem(evaluated, 'settings', 'general', {}).id, 'always')
})
