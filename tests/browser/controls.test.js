import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CONTROL_TYPES,
  controlsFromQuery,
  controlsToQuery,
  defaultValueFor,
  isControlDisabled,
  isControlVisible,
  isValidControlId,
  normalizeControls,
  normalizeControlValue,
  normalizeControlValues,
  normalizeStates,
  resolveStatePreset,
  validateControlValue,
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

test('defaultValueFor computes defaults by type and scenario override', () => {
  const controls = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Flag' },
    { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'] },
    { id: 'modes', type: 'multiselect', label: 'Modes', options: ['a', 'b'] },
    { id: 'count', type: 'number', label: 'Count', min: 2, max: 5 },
    { id: 'ratio', type: 'slider', label: 'Ratio', min: 1, max: 3 },
    { id: 'label', type: 'text', label: 'Label' },
    { id: 'area', type: 'textarea', label: 'Area' },
    { id: 'date', type: 'date', label: 'Date' },
    { id: 'time', type: 'time', label: 'Time' },
    { id: 'tint', type: 'color', label: 'Tint' },
    { id: 'data', type: 'json', label: 'Data' },
    { id: 'upload', type: 'file', label: 'Upload' },
    {
      id: 'custom',
      type: 'custom',
      label: 'Custom',
      component: () => null,
      defaultValue: 'x',
      defaultsByScenario: { calendar: 'y' },
    },
  ])
  const byId = Object.fromEntries(controls.map((control) => [control.id, control]))
  assert.equal(defaultValueFor(byId.flag), false)
  assert.equal(defaultValueFor(byId.mode), 'a')
  assert.deepEqual(defaultValueFor(byId.modes), [])
  assert.equal(defaultValueFor(byId.count), 2)
  assert.equal(defaultValueFor(byId.ratio), 1)
  assert.equal(defaultValueFor(byId.label), '')
  assert.equal(defaultValueFor(byId.area), '')
  assert.equal(defaultValueFor(byId.date), '')
  assert.equal(defaultValueFor(byId.time), '')
  assert.equal(defaultValueFor(byId.tint), '#000000')
  assert.equal(defaultValueFor(byId.data), null)
  assert.equal(defaultValueFor(byId.upload), null)
  assert.equal(defaultValueFor(byId.custom), 'x')
  assert.equal(defaultValueFor(byId.custom, { scenario: 'calendar' }), 'y')
})

test('normalizeControlValue coerces and clamps values per type', () => {
  const byId = Object.fromEntries(
    normalizeControls([
      { id: 'flag', type: 'boolean', label: 'Flag' },
      { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'] },
      { id: 'modes', type: 'multiselect', label: 'Modes', options: ['a', 'b'] },
      { id: 'count', type: 'number', label: 'Count', min: 2, max: 5 },
      { id: 'label', type: 'text', label: 'Label' },
      { id: 'data', type: 'json', label: 'Data' },
      { id: 'upload', type: 'file', label: 'Upload' },
    ]).map((control) => [control.id, control])
  )
  assert.equal(normalizeControlValue(byId.flag, 'true'), true)
  assert.equal(normalizeControlValue(byId.flag, '1'), true)
  assert.equal(normalizeControlValue(byId.flag, 'yes'), true)
  assert.equal(normalizeControlValue(byId.flag, 'on'), true)
  assert.equal(normalizeControlValue(byId.flag, 'false'), false)
  assert.equal(normalizeControlValue(byId.flag, '0'), false)
  assert.equal(normalizeControlValue(byId.flag, 'no'), false)
  assert.equal(normalizeControlValue(byId.flag, 'off'), false)
  assert.equal(normalizeControlValue(byId.flag, 'wat'), false)
  assert.equal(normalizeControlValue(byId.mode, 'b'), 'b')
  assert.equal(normalizeControlValue(byId.mode, 'bogus'), 'a')
  assert.deepEqual(normalizeControlValue(byId.modes, ['b', 'b', 'a', 'x']), ['b', 'a'])
  assert.equal(normalizeControlValue(byId.count, 9), 5)
  assert.equal(normalizeControlValue(byId.count, 0), 2)
  assert.equal(normalizeControlValue(byId.count, 'nan'), 2)
  assert.equal(normalizeControlValue(byId.label, 'hi'), 'hi')
  assert.equal(normalizeControlValue(byId.label, 42), '')
  assert.deepEqual(normalizeControlValue(byId.data, { a: 1 }), { a: 1 })
  assert.deepEqual(normalizeControlValue(byId.data, [1, 2]), [1, 2])
  assert.equal(normalizeControlValue(byId.data, undefined), null)
  assert.deepEqual(normalizeControlValue(byId.upload, { name: 'a.txt' }), { name: 'a.txt' })
  assert.equal(normalizeControlValue(byId.upload, { size: 1 }), null)
})

test('normalizeControlValues skips static and action controls', () => {
  const controls = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Flag' },
    { id: 'sep', type: 'separator', label: 'Sep' },
    { id: 'act', type: 'action', label: 'Act' },
  ])
  assert.deepEqual(normalizeControlValues(controls, { flag: true, sep: 'x', act: 'y' }), {
    flag: true,
  })
})

test('visibility and disabled conditions support functions and declarative objects', () => {
  const values = { loading: 'app', extra: true }
  assert.equal(isControlVisible({ visibleWhen: (v) => v.loading === 'app' }, values), true)
  assert.equal(
    isControlVisible({ visibleWhen: { control: 'loading', equals: 'app' } }, values),
    true
  )
  assert.equal(
    isControlVisible({ visibleWhen: { control: 'loading', notEquals: 'app' } }, values),
    false
  )
  assert.equal(
    isControlVisible({ visibleWhen: { control: 'loading', in: ['app', 'settings'] } }, values),
    true
  )
  assert.equal(
    isControlVisible(
      {
        visibleWhen: {
          all: [
            { control: 'loading', equals: 'app' },
            { control: 'extra', equals: true },
          ],
        },
      },
      values
    ),
    true
  )
  assert.equal(
    isControlVisible(
      {
        visibleWhen: {
          any: [
            { control: 'loading', equals: 'settings' },
            { control: 'extra', equals: true },
          ],
        },
      },
      values
    ),
    true
  )
  assert.equal(
    isControlDisabled({ disabledWhen: { control: 'loading', equals: 'app' } }, values),
    true
  )
  assert.equal(isControlDisabled({ disabled: true }), true)
  assert.equal(isControlDisabled({ type: 'separator' }), false)
})

test('validateControlValue checks required values, bounds, options and custom validators', () => {
  const controls = normalizeControls([
    { id: 'label', type: 'text', label: 'Label', required: true },
    { id: 'count', type: 'number', label: 'Count', min: 1, max: 3 },
    { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'] },
    {
      id: 'custom',
      type: 'text',
      label: 'Custom',
      validate: (value) => (value === 'bad' ? 'Nope' : null),
    },
    { id: 'sep', type: 'separator', label: 'Sep' },
  ])
  const byId = Object.fromEntries(controls.map((control) => [control.id, control]))
  assert.equal(validateControlValue(byId.label, ''), 'Required')
  assert.equal(validateControlValue(byId.label, 'ok'), null)
  assert.equal(validateControlValue(byId.count, 4), 'Value must be at most 3')
  assert.equal(validateControlValue(byId.count, 0), 'Value must be at least 1')
  assert.equal(validateControlValue(byId.mode, 'z'), 'Invalid option')
  assert.equal(validateControlValue(byId.custom, 'bad'), 'Nope')
  assert.equal(validateControlValue(byId.sep, null), null)
})

test('resolveStatePreset merges controls, route and scenario over current values', () => {
  const controls = normalizeControls([
    { id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] },
    { id: 'count', type: 'number', label: 'Count', min: 0, max: 5, defaultValue: 1 },
  ])
  const result = resolveStatePreset(
    {
      controls: { loading: 'app' },
      route: { view: 'settings', section: 'general' },
      scenario: 'calendar',
    },
    controls,
    { scenario: 'demo', currentValues: { loading: 'none', extra: 'keep' } }
  )
  assert.equal(result.scenario, 'calendar')
  assert.deepEqual(result.route, { view: 'settings', section: 'general' })
  assert.equal(result.values.loading, 'app')
  assert.equal(result.values.extra, 'keep')
  assert.equal(result.values.count, 1)
})

test('controls query round-trips every value-bearing type', () => {
  const controls = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Flag' },
    { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'] },
    { id: 'modes', type: 'multiselect', label: 'Modes', options: ['a', 'b'] },
    { id: 'count', type: 'number', label: 'Count', min: 0, max: 10 },
    { id: 'label', type: 'text', label: 'Label' },
    { id: 'tint', type: 'color', label: 'Tint' },
    { id: 'chips', type: 'chips', label: 'Chips', options: ['x', 'y'] },
    { id: 'data', type: 'json', label: 'Data' },
  ])
  const values = {
    flag: true,
    mode: 'b',
    modes: ['b', 'a'],
    count: 4,
    label: 'hello world',
    tint: '#ff0000',
    chips: ['y'],
    data: { a: [1, 'two'] },
  }
  const query = controlsToQuery(values, controls)
  assert.match(query, /^c_flag=true/)
  const round = controlsFromQuery(`?${query}`, controls)
  assert.deepEqual(round, values)
})

test('controls query omits defaults, hidden values and non-persistent controls', () => {
  const controls = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Flag' },
    { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'], defaultValue: 'a' },
    { id: 'tmp', type: 'text', label: 'Tmp', persist: false, defaultValue: '' },
  ])
  assert.equal(controlsToQuery({ flag: false, mode: 'a', tmp: 'x' }, controls), '')
  assert.equal(
    controlsToQuery({ flag: true, mode: 'b', tmp: 'x' }, controls),
    'c_flag=true&c_mode=b'
  )
  assert.deepEqual(controlsFromQuery('?c_tmp=hidden&c_mode=b', controls), {
    flag: false,
    mode: 'b',
    tmp: '',
  })
})

test('controls query ignores malformed values without throwing', () => {
  const controls = normalizeControls([
    { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'] },
    { id: 'count', type: 'number', label: 'Count', min: 0, max: 10 },
    { id: 'flags', type: 'multiselect', label: 'Flags', options: ['x', 'y'] },
    { id: 'data', type: 'json', label: 'Data' },
  ])
  assert.deepEqual(
    controlsFromQuery('?c_mode=bogus&c_count=not-a-number&c_flags=[1,2]&c_data={bad', controls),
    {
      mode: 'a',
      count: 0,
      flags: [],
      data: null,
    }
  )
  const polluted = controlsFromQuery('?c_data=%7B%22__proto__%22%3A%7B%22x%22%3A1%7D%7D', controls)
  assert.equal({}.x, undefined)
  assert.deepEqual(polluted.data, {})
  assert.deepEqual(controlsFromQuery('?c_other=1&c_mode=', controls).mode, 'a')
})

test('controlsToQuery omits hidden controls and preserves typed option values', () => {
  const controls = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Flag' },
    { id: 'secret', type: 'text', label: 'Secret', visibleWhen: { control: 'flag', equals: true } },
    {
      id: 'mode',
      type: 'select',
      label: 'Mode',
      options: [
        { value: 1, label: 'One' },
        { value: true, label: 'Yes' },
      ],
    },
    {
      id: 'modes',
      type: 'multiselect',
      label: 'Modes',
      options: [
        { value: 1, label: 'One' },
        { value: 2, label: 'Two' },
      ],
    },
  ])
  assert.equal(controlsToQuery({ flag: false, secret: 'x' }, controls), '')
  assert.match(controlsToQuery({ flag: true, secret: 'x' }, controls), /c_secret=x/)
  const query = controlsToQuery({ mode: 1, modes: [1, 2] }, controls)
  const round = controlsFromQuery(`?${query}`, controls)
  assert.equal(round.mode, 1)
  assert.deepEqual(round.modes, [1, 2])
})
