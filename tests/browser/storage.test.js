import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createMemoryStorage,
  createSafeStorage,
} from '../../src/browser/runtime/services/storage.js'

test('safe storage keys, JSON helpers and prefixed clear', () => {
  const memory = createMemoryStorage()
  const storage = createSafeStorage(memory)
  storage.setItem('a:1', 'one')
  storage.setItem('a:2', 'two')
  storage.setItem('b:1', 'three')
  assert.deepEqual(storage.keys().sort(), ['a:1', 'a:2', 'b:1'])
  assert.deepEqual(storage.getJSON('missing', { a: 1 }), { a: 1 })
  assert.equal(storage.setJSON('a:json', { ok: true }), true)
  assert.deepEqual(storage.getJSON('a:json', null), { ok: true })
  storage.setItem('a:bad', '{nope')
  assert.equal(storage.getJSON('a:bad', 'fallback'), 'fallback')
  storage.clear('a:')
  assert.deepEqual(storage.keys(), ['b:1'])
  storage.clear()
  assert.deepEqual(storage.keys(), [])
})

test('safe storage tolerates missing or throwing storage', () => {
  assert.deepEqual(createSafeStorage(null).keys(), [])
  assert.equal(createSafeStorage(null).getJSON('x', 1), 1)
  assert.equal(createSafeStorage(null).setJSON('x', 1), false)
  const throwing = {
    get length() {
      throw new Error('no')
    },
    key() {
      throw new Error('no')
    },
    getItem() {
      throw new Error('no')
    },
    setItem() {
      throw new Error('no')
    },
  }
  const storage = createSafeStorage(throwing)
  assert.deepEqual(storage.keys(), [])
  assert.equal(storage.getItem('x'), null)
  assert.equal(storage.setJSON('x', 1), false)
  assert.doesNotThrow(() => storage.clear())
})
