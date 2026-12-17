import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createEventBus } from '../../src/browser/runtime/services/events.js'

test('event bus invokes listeners in order and disposers are safe', () => {
  const bus = createEventBus()
  const seen = []
  const offA = bus.on('change', (value) => seen.push(['a', value]))
  bus.on('change', (value) => seen.push(['b', value]))
  bus.emit('change', 1)
  assert.deepEqual(seen, [
    ['a', 1],
    ['b', 1],
  ])
  offA()
  offA()
  bus.emit('change', 2)
  assert.deepEqual(seen, [
    ['a', 1],
    ['b', 1],
    ['b', 2],
  ])
  assert.equal(bus.listenerCount('change'), 1)
  assert.doesNotThrow(() => bus.emit('missing', 1))
  bus.clear()
  assert.equal(bus.listenerCount('change'), 0)
})

test('once listeners fire once and listener errors are reported without stopping emit', () => {
  const errors = []
  const bus = createEventBus({ onError: (error, meta) => errors.push({ error, meta }) })
  let onceCalls = 0
  let afterCalls = 0
  bus.once('ping', () => {
    onceCalls += 1
    bus.emit('ping', 'nested')
  })
  bus.on('ping', () => {
    throw new Error('boom')
  })
  bus.on('ping', () => {
    afterCalls += 1
  })
  bus.emit('ping', 'first')
  assert.equal(onceCalls, 1)
  assert.ok(afterCalls >= 1)
  assert.equal(errors.length, 2)
  assert.equal(errors[0].error.message, 'boom')
  assert.equal(errors[0].meta.type, 'ping')
})

test('event bus validates type and listener', () => {
  const bus = createEventBus()
  assert.throws(() => bus.on('', () => {}), /type/i)
  assert.throws(() => bus.on(1, () => {}), /type/i)
  assert.throws(() => bus.on('x', 'no'), /listener/i)
})
