export function createTimers(windowLike) {
  const set =
    windowLike && typeof windowLike.setInterval === 'function'
      ? windowLike.setInterval.bind(windowLike)
      : globalThis.setInterval.bind(globalThis)
  const clear =
    windowLike && typeof windowLike.clearInterval === 'function'
      ? windowLike.clearInterval.bind(windowLike)
      : globalThis.clearInterval.bind(globalThis)
  return {
    setInterval(fn, ms) {
      const id = set(fn, ms)
      return () => clear(id)
    },
  }
}
