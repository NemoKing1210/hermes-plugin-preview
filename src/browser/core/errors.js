import { atom } from './state.js'

const errorsAtom = atom([])
let seq = 0

export function formatError(error) {
  if (error && typeof error === 'object') {
    const message =
      typeof error.message === 'string' && error.message ? error.message : String(error)
    return { message, stack: typeof error.stack === 'string' ? error.stack : '' }
  }
  if (typeof error === 'string' && error) return { message: error, stack: '' }
  return { message: 'Unknown error', stack: '' }
}

export const runtimeErrors = {
  atom: errorsAtom,
  list: () => errorsAtom.get(),
  push(error) {
    seq += 1
    const entry = { id: seq, ...formatError(error) }
    const next = [...errorsAtom.get(), entry]
    errorsAtom.set(next.slice(-20))
  },
  dismiss() {
    errorsAtom.set([])
  },
  clear() {
    errorsAtom.set([])
  },
}

export function installErrorListeners(windowLike = globalThis.window) {
  if (!windowLike || typeof windowLike.addEventListener !== 'function') return () => {}
  const onError = (event) => {
    const error = event && (event.error ?? event.message)
    runtimeErrors.push(error ?? 'Unknown error')
  }
  const onRejection = (event) => {
    runtimeErrors.push(event && event.reason !== undefined ? event.reason : 'Unhandled rejection')
  }
  windowLike.addEventListener('error', onError)
  windowLike.addEventListener('unhandledrejection', onRejection)
  return () => {
    if (typeof windowLike.removeEventListener === 'function') {
      windowLike.removeEventListener('error', onError)
      windowLike.removeEventListener('unhandledrejection', onRejection)
    }
  }
}
