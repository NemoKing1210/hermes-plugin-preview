import { atom } from '../core/state.js'

function normalizeOffset(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.trunc(number)
}

export function createClock({ now = () => new Date() } = {}) {
  const offsetAtom = atom(0)
  const baseNow = typeof now === 'function' ? now : () => new Date()

  function setOffset(value) {
    offsetAtom.set(normalizeOffset(value))
  }

  return {
    atom: offsetAtom,
    offsetMs: () => offsetAtom.get(),
    setOffset,
    advance(delta) {
      setOffset(offsetAtom.get() + normalizeOffset(delta))
    },
    reset() {
      offsetAtom.set(0)
    },
    now() {
      const base = baseNow()
      const time = base instanceof Date ? base.getTime() : new Date(base).getTime()
      return new Date(time + offsetAtom.get())
    },
  }
}

export function formatClockHeader(date) {
  const value = date instanceof Date ? date : new Date(date)
  return Number.isNaN(value.getTime()) ? new Date().toISOString() : value.toISOString()
}
