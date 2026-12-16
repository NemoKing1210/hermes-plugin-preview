export function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function cloneValue(value) {
  if (value === undefined) return value
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value)
  }
  return JSON.parse(JSON.stringify(value))
}
