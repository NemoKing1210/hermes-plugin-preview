import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createClock, formatClockHeader } from '../../src/browser/runtime/clock.js'

test('clock applies offsets and advances from a fixed base', () => {
  const clock = createClock({ now: () => new Date('2026-01-01T00:00:00Z') })
  assert.equal(clock.now().toISOString(), '2026-01-01T00:00:00.000Z')
  assert.equal(clock.offsetMs(), 0)
  clock.setOffset(3600000)
  assert.equal(clock.offsetMs(), 3600000)
  assert.equal(clock.now().toISOString(), '2026-01-01T01:00:00.000Z')
  clock.advance(5000)
  assert.equal(clock.offsetMs(), 3605000)
  assert.equal(clock.now().toISOString(), '2026-01-01T01:00:05.000Z')
  clock.reset()
  assert.equal(clock.offsetMs(), 0)
  assert.equal(clock.now().toISOString(), '2026-01-01T00:00:00.000Z')
  assert.equal(formatClockHeader(clock.now()), '2026-01-01T00:00:00.000Z')
})

test('clock normalizes invalid offsets to zero and notifies atom subscribers', () => {
  const clock = createClock({ now: () => new Date('2026-01-01T00:00:00Z') })
  let notifications = 0
  const off = clock.atom.subscribe(() => {
    notifications += 1
  })
  clock.setOffset('nope')
  assert.equal(clock.offsetMs(), 0)
  clock.setOffset(1000)
  assert.equal(clock.atom.get(), 1000)
  assert.equal(notifications, 1)
  clock.setOffset(1000)
  assert.equal(notifications, 1)
  clock.advance(-500)
  assert.equal(clock.offsetMs(), 500)
  assert.equal(notifications, 2)
  off()
  clock.setOffset(2000)
  assert.equal(notifications, 2)
})
