import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CONTROL_TYPES,
  isValidControlId,
  normalizeControls,
  normalizeStates,
} from '../../src/browser/core/controls.js'

test('CONTROL_TYPES lists all supported control types', () => {
  assert.deepEqual(CONTROL_TYPES, [
    'boolean',
    'select',
    'multiselect',
    'text',
    'textarea',
    'number',
    'slider',
    'color',
    'date',
    'time',
    'chips',
    'json',
    'file',
    'action',
    'status',
    'separator',
    'heading',
    'callout',
    'custom',
  ])
  assert.equal(Object.isFrozen(CONTROL_TYPES), true)
})

test('control ids must start with a letter and use safe characters', () => {
  assert.equal(isValidControlId('loading'), true)
  assert.equal(isValidControlId('loading_state-2'), true)
  assert.equal(isValidControlId('1x'), false)
  assert.equal(isValidControlId('bad id'), false)
  assert.equal(isValidControlId(''), false)
  assert.equal(isValidControlId(null), false)
})

test('normalizeControls fills defaults and normalizes options', () => {
  const controls = normalizeControls([
    { id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] },
  ])
  assert.equal(Object.isFrozen(controls), true)
  assert.equal(controls.length, 1)
  assert.equal(controls[0].id, 'loading')
  assert.equal(controls[0].defaultValue, 'none')
  assert.equal(controls[0].persist, true)
  assert.equal(controls[0].group, 'Controls')
  assert.equal(controls[0].order, 0)
  assert.deepEqual(controls[0].options, [
    { value: 'none', label: 'none' },
    { value: 'app', label: 'app' },
  ])
})

test('normalizeControls rejects invalid definitions', () => {
  assert.throws(
    () =>
      normalizeControls([
        { id: 'a', type: 'text', label: 'A' },
        { id: 'a', type: 'text', label: 'B' },
      ]),
    /duplicate/i
  )
  assert.throws(
    () => normalizeControls([{ id: 'a', type: 'wat', label: 'A' }]),
    /unknown control type/i
  )
  assert.throws(() => normalizeControls([{ id: '1a', type: 'text', label: 'A' }]), /id/i)
  assert.throws(() => normalizeControls([{ id: 'a', type: 'text' }]), /label/i)
  assert.throws(() => normalizeControls('nope'), /controls/i)
  assert.throws(
    () =>
      normalizeControls([
        { id: 'a', type: 'text', label: 'A', visibleWhen: { control: 'missing', equals: 1 } },
      ]),
    /visibility/i
  )
})

test('normalizeStates normalizes presets and validates references', () => {
  const controls = normalizeControls([
    { id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] },
  ])
  const states = normalizeStates([{ id: 's1', label: 'S1', controls: { loading: 'app' } }], {
    controls,
  })
  assert.equal(Object.isFrozen(states), true)
  assert.deepEqual(states[0].controls, { loading: 'app' })
  assert.equal(states[0].route, null)
  assert.equal(states[0].scenario, null)
  assert.throws(
    () =>
      normalizeStates([
        { id: 's', label: 'S' },
        { id: 's', label: 'T' },
      ]),
    /duplicate/i
  )
  assert.throws(
    () => normalizeStates([{ id: 's', label: 'S', controls: { missing: 1 } }], { controls }),
    /unknown control/i
  )
  assert.throws(() => normalizeStates('nope'), /states/i)
  assert.throws(() => normalizeStates([{ id: 's', label: 'S', route: { view: '' } }]), /route/i)
})
