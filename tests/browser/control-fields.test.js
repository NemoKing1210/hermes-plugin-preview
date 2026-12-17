import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { normalizeControls } from '../../src/browser/core/controls.js'
import {
  ControlField,
  ControlsPanel,
  parseJsonDraft,
  runControlAction,
} from '../../src/browser/shell/control-fields.js'

function renderField(control, props = {}) {
  return renderToStaticMarkup(
    createElement(ControlField, {
      control,
      value: props.value,
      values: props.values || {},
      error: props.error,
      onChange: props.onChange || (() => {}),
      context: props.context || {},
    })
  )
}

test('boolean control renders an accessible checkbox with description', () => {
  const [control] = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Enable flag', description: 'Turns the feature on' },
  ])
  const markup = renderField(control, { value: true })
  assert.match(markup, /type="checkbox"/)
  assert.match(markup, /id="pv-control-flag"/)
  assert.match(markup, /<label[^>]*for="pv-control-flag"[^>]*>Enable flag<\/label>/)
  assert.match(markup, /Turns the feature on/)
  assert.match(markup, /checked=""/)
})

test('select and multiselect controls render options and selected values', () => {
  const [select, multi] = normalizeControls([
    { id: 'mode', type: 'select', label: 'Mode', options: ['a', 'b'] },
    { id: 'modes', type: 'multiselect', label: 'Modes', options: ['a', 'b'] },
  ])
  const selectMarkup = renderField(select, { value: 'b' })
  assert.match(selectMarkup, /pv-select-shell__trigger/)
  assert.match(selectMarkup, /id="pv-control-mode"/)
  assert.match(selectMarkup, /aria-label="Mode"/)
  assert.match(selectMarkup, /pv-select-shell__value">b</)
  assert.doesNotMatch(selectMarkup, /<select/)
  const multiMarkup = renderField(multi, { value: ['a'] })
  assert.match(multiMarkup, /aria-label="Modes"/)
  assert.equal((multiMarkup.match(/type="checkbox"/g) || []).length, 2)
  assert.match(multiMarkup, /checked="" value="a"/)
})

test('chips render option labels as pressed buttons', () => {
  const [control] = normalizeControls([
    { id: 'tags', type: 'chips', label: 'Tags', options: ['x', 'y'] },
  ])
  const markup = renderField(control, { value: ['y'] })
  assert.match(markup, /aria-pressed="true"[^>]*>y<\/button>/)
  assert.match(markup, /aria-pressed="false"[^>]*>x<\/button>/)
})

test('text-like and numeric controls render expected inputs', () => {
  const controls = normalizeControls([
    { id: 'text', type: 'text', label: 'Text', placeholder: 'Type here' },
    { id: 'area', type: 'textarea', label: 'Area', rows: 4 },
    { id: 'num', type: 'number', label: 'Num', min: 1, max: 5, step: 1, unit: 'kg' },
    { id: 'slider', type: 'slider', label: 'Slider', min: 0, max: 10, step: 2 },
    { id: 'color', type: 'color', label: 'Color' },
    { id: 'date', type: 'date', label: 'Date' },
    { id: 'time', type: 'time', label: 'Time' },
  ])
  const byId = Object.fromEntries(controls.map((control) => [control.id, control]))
  assert.match(renderField(byId.text, { value: 'hi' }), /placeholder="Type here"/)
  assert.match(renderField(byId.area, { value: 'line' }), /rows="4"/)
  const num = renderField(byId.num, { value: 3 })
  assert.match(num, /type="number"/)
  assert.match(num, /min="1"/)
  assert.match(num, /max="5"/)
  assert.match(num, /step="1"/)
  assert.match(num, /kg/)
  assert.match(renderField(byId.slider, { value: 4 }), /type="range"/)
  assert.match(renderField(byId.color, { value: '#ff0000' }), /type="color"/)
  assert.match(renderField(byId.date, { value: '2026-01-02' }), /type="date"/)
  assert.match(renderField(byId.time, { value: '09:30' }), /type="time"/)
})

test('json control renders formatted JSON and validates drafts', () => {
  const [control] = normalizeControls([{ id: 'data', type: 'json', label: 'Data' }])
  const markup = renderField(control, { value: { a: 1 } })
  assert.match(markup, /&quot;a&quot;: 1/)
  assert.deepEqual(parseJsonDraft('{"a":1}'), { ok: true, value: { a: 1 } })
  assert.deepEqual(parseJsonDraft('[1,2]'), { ok: true, value: [1, 2] })
  assert.equal(parseJsonDraft('{bad').ok, false)
  assert.equal(parseJsonDraft('{bad').error, 'Invalid JSON')
})

test('file control renders file input and selected name', () => {
  const [control] = normalizeControls([{ id: 'upload', type: 'file', label: 'Upload' }])
  const markup = renderField(control, { value: { name: 'data.json' } })
  assert.match(markup, /type="file"/)
  assert.match(markup, /data\.json/)
})

test('action, status and static controls render their content', () => {
  const [action, status, sep, heading, callout] = normalizeControls([
    { id: 'go', type: 'action', label: 'Run' },
    { id: 'state', type: 'status', label: 'State', format: (value) => `Value: ${value}` },
    { id: 'sep', type: 'separator', label: 'Sep' },
    { id: 'head', type: 'heading', label: 'Section' },
    { id: 'note', type: 'callout', label: 'Note', description: 'Read this' },
  ])
  assert.match(renderField(action), /<button[^>]*>Run<\/button>/)
  assert.match(renderField(status, { value: 'ok' }), /Value: ok/)
  assert.match(renderField(sep), /pv-control__separator/)
  assert.match(renderField(heading), /Section/)
  const note = renderField(callout)
  assert.match(note, /Note/)
  assert.match(note, /Read this/)
  let received = null
  runControlAction(action, {
    values: { a: 1 },
    context: { scenario: 'demo' },
    onChange: () => {},
    actionFn: (args) => {
      received = args
      return 'done'
    },
  })
  assert.equal(received.values.a, 1)
  assert.equal(received.context.scenario, 'demo')
})

test('custom controls render through their component with value and onChange', () => {
  const [control] = normalizeControls([
    {
      id: 'custom',
      type: 'custom',
      label: 'Custom',
      component: ({ value, control: definition }) => `${definition.id}:${value}`,
    },
  ])
  assert.match(renderField(control, { value: 'x' }), /custom:x/)
})

test('ControlsPanel groups controls, applies visibility and renders errors and reset', () => {
  const controls = normalizeControls([
    { id: 'flag', type: 'boolean', label: 'Flag', group: 'One', description: 'Desc' },
    {
      id: 'hidden',
      type: 'text',
      label: 'Hidden field',
      group: 'One',
      visibleWhen: { control: 'flag', equals: true },
    },
    { id: 'other', type: 'text', label: 'Other', group: 'Two' },
  ])
  const markup = renderToStaticMarkup(
    createElement(ControlsPanel, {
      controls,
      values: { flag: false, hidden: '', other: '' },
      errors: { other: 'Bad value' },
      onChange: () => {},
      onReset: () => {},
      context: {},
    })
  )
  assert.match(markup, />One</)
  assert.match(markup, />Two</)
  assert.match(markup, /Flag/)
  assert.doesNotMatch(markup, /Hidden field/)
  assert.match(markup, /role="alert"[^>]*>Bad value/)
  assert.match(markup, /Reset controls/)
})
