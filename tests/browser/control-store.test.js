import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeControls } from '../../src/browser/core/controls.js'
import { createControlStore } from '../../src/browser/runtime/controls.js'

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    map,
    getItem(key) {
      return map.has(key) ? map.get(key) : null
    },
    setItem(key, value) {
      map.set(key, String(value))
    },
    removeItem(key) {
      map.delete(key)
    },
  }
}

function makeControls() {
  return normalizeControls([
    { id: 'loading', type: 'select', label: 'Loading', options: ['none', 'app'] },
    { id: 'count', type: 'number', label: 'Count', min: 0, max: 5, defaultValue: 1 },
    { id: 'flag', type: 'boolean', label: 'Flag', defaultsByScenario: { calendar: true } },
    { id: 'tmp', type: 'text', label: 'Tmp', persist: false },
  ])
}

test('control store loads defaults, then storage, then query overrides', () => {
  const controls = makeControls()
  const storage = memoryStorage({
    'demo:controls': JSON.stringify({ loading: 'app', flag: true, tmp: 'stale' }),
  })
  const store = createControlStore({
    definitions: controls,
    storage,
    storageKey: 'demo',
    scenario: 'demo',
    query: '?c_count=3&c_flag=false',
  })
  assert.deepEqual(store.getAll(), { loading: 'app', count: 3, flag: false, tmp: '' })
})

test('control store set updates, persists only persistent controls and emits change', () => {
  const controls = makeControls()
  const storage = memoryStorage()
  const changes = []
  const store = createControlStore({
    definitions: controls,
    storage,
    storageKey: 'demo',
    scenario: 'demo',
    onChange: (payload) => changes.push(payload),
  })
  const result = store.set('loading', 'app')
  assert.deepEqual(result, { ok: true, value: 'app' })
  assert.equal(store.get('loading'), 'app')
  assert.equal(store.getAll().loading, 'app')
  assert.deepEqual(JSON.parse(storage.getItem('demo:controls')), {
    loading: 'app',
    count: 1,
    flag: false,
  })
  assert.equal(changes.length, 1)
  assert.equal(changes[0].id, 'loading')
  assert.equal(changes[0].value, 'app')
  assert.equal(changes[0].previous, 'none')
  assert.equal(changes[0].values.loading, 'app')

  store.set('tmp', 'draft')
  assert.equal(storage.getItem('demo:controls').includes('tmp'), false)
})

test('control store rejects invalid values and reports errors', () => {
  const controls = normalizeControls([
    { id: 'label', type: 'text', label: 'Label', required: true },
    { id: 'count', type: 'number', label: 'Count', min: 0, max: 2 },
  ])
  const errors = []
  const store = createControlStore({
    definitions: controls,
    storage: memoryStorage(),
    storageKey: 'demo',
    scenario: 'demo',
    onError: (payload) => errors.push(payload),
  })
  const invalid = store.set('label', '')
  assert.equal(invalid.ok, false)
  assert.equal(invalid.error, 'Required')
  assert.equal(store.get('label'), '')
  assert.deepEqual(errors, [{ id: 'label', error: 'Required' }])
  assert.equal(store.set('count', 99).value, 2)
  assert.equal(store.set('count', 99).ok, true)
})

test('control store reset restores defaults and clears persistence', () => {
  const controls = makeControls()
  const storage = memoryStorage()
  const store = createControlStore({
    definitions: controls,
    storage,
    storageKey: 'demo',
    scenario: 'demo',
  })
  store.set('loading', 'app')
  store.set('tmp', 'x')
  assert.notEqual(storage.getItem('demo:controls'), null)
  store.reset()
  assert.deepEqual(store.getAll(), { loading: 'none', count: 1, flag: false, tmp: '' })
  assert.equal(storage.getItem('demo:controls'), null)
  store.set('loading', 'app')
  store.reset('loading')
  assert.equal(store.get('loading'), 'none')
})

test('control store applyValues validates all or nothing', () => {
  const controls = normalizeControls([
    { id: 'a', type: 'text', label: 'A', required: true },
    { id: 'b', type: 'number', label: 'B', min: 0, max: 2 },
  ])
  const store = createControlStore({
    definitions: controls,
    storage: memoryStorage(),
    storageKey: 'demo',
    scenario: 'demo',
  })
  const ok = store.applyValues({ a: 'x', b: 2 })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.values, { a: 'x', b: 2 })
  const bad = store.applyValues({ a: '', b: 2 })
  assert.equal(bad.ok, false)
  assert.equal(bad.errors.a, 'Required')
  assert.equal(store.get('a'), 'x')
})

test('control store applies scenario defaults without emitting and notifies subscribers', () => {
  const controls = makeControls()
  const changes = []
  const store = createControlStore({
    definitions: controls,
    storage: memoryStorage(),
    storageKey: 'demo',
    scenario: 'demo',
    onChange: (payload) => changes.push(payload),
  })
  let notified = 0
  const off = store.subscribe(() => {
    notified += 1
  })
  assert.equal(store.get('flag'), false)
  store.setScenario('calendar')
  assert.equal(store.get('flag'), true)
  assert.equal(changes.length, 0)
  assert.ok(notified >= 1)
  store.setScenario('calendar')
  assert.equal(notified, 1)
  off()
  store.set('count', 2)
  assert.equal(notified, 1)
  assert.equal(typeof store.atom.get, 'function')
})
