import { PreviewApiError } from '../static/backend.js'

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function nonNegativeNumber(value, field) {
  if (value === undefined) return 0
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`simulation ${field} must be a non-negative number`)
  }
  return number
}

function isInteger(value) {
  return typeof value === 'number' && Number.isInteger(value)
}

function normalizeRule(raw, index) {
  if (!isPlainObject(raw)) throw new Error(`simulation rule ${index} must be an object`)
  const rule = { path: '', method: null, delayMs: null }
  if (typeof raw.path !== 'string' || !raw.path.trim()) {
    throw new Error(`simulation rule ${index} path must be a non-empty string`)
  }
  rule.path = raw.path.trim()
  if (raw.method !== undefined && raw.method !== null) {
    if (typeof raw.method !== 'string' || !METHODS.has(raw.method.toUpperCase())) {
      throw new Error(`simulation rule ${index} method is invalid`)
    }
    rule.method = raw.method.toUpperCase()
  }
  if (raw.delayMs !== undefined) rule.delayMs = nonNegativeNumber(raw.delayMs, 'delayMs')
  if (raw.hang !== undefined) rule.hang = Boolean(raw.hang)
  if (raw.status !== undefined) {
    if (!isInteger(raw.status) || raw.status < 400 || raw.status > 599) {
      throw new Error(`simulation rule ${index} status must be an integer in 400-599`)
    }
    rule.status = raw.status
  }
  if (raw.code !== undefined) {
    if (typeof raw.code !== 'string' || !raw.code) {
      throw new Error(`simulation rule ${index} code must be a non-empty string`)
    }
    rule.code = raw.code
  }
  if (raw.params !== undefined) {
    if (!isPlainObject(raw.params))
      throw new Error(`simulation rule ${index} params must be an object`)
    rule.params = { ...raw.params }
  }
  if (raw.detail !== undefined && raw.detail !== null) {
    if (typeof raw.detail !== 'string')
      throw new Error(`simulation rule ${index} detail must be a string`)
    rule.detail = raw.detail
  }
  return rule
}

export function normalizeSimulation(raw) {
  if (raw === undefined || raw === null) return { delayMs: 0, rules: [] }
  if (!isPlainObject(raw)) throw new Error('preview simulation must be an object')
  const delayMs = nonNegativeNumber(raw.delayMs, 'delayMs')
  let rules = []
  if (raw.rules !== undefined) {
    if (!Array.isArray(raw.rules)) throw new Error('simulation rules must be an array')
    rules = raw.rules.map(normalizeRule)
  }
  return { delayMs, rules }
}

function normalizeMatchPath(value) {
  let path = String(value || '').split('?')[0]
  if (path.length > 1) path = path.replace(/\/+$/, '')
  return path
}

export function matchSimulationRule(rule, request) {
  if (!rule || !request) return false
  if (rule.method && rule.method !== String(request.method || 'GET').toUpperCase()) return false
  const path = normalizeMatchPath(request.path)
  const pattern = String(rule.path || '')
  if (pattern.endsWith('*')) {
    const prefix = pattern.slice(0, -1)
    const trimmedPrefix = prefix.length > 1 ? prefix.replace(/\/+$/, '') : prefix
    return path === trimmedPrefix || path.startsWith(prefix) || path.startsWith(trimmedPrefix + '/')
  }
  return path === normalizeMatchPath(pattern)
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function createSimulationMiddleware(rawSimulation) {
  const simulation = normalizeSimulation(rawSimulation)
  const never = new Promise(() => {})
  return async function simulationMiddleware(request, next) {
    const rule = simulation.rules.find((item) => matchSimulationRule(item, request))
    const delay = rule && rule.delayMs !== null ? rule.delayMs : simulation.delayMs
    if (delay > 0) await sleep(delay)
    if (rule && rule.hang) return never
    if (rule && rule.status) {
      throw new PreviewApiError(rule.code || 'simulated_error', {
        status: rule.status,
        params: rule.params || {},
        detail: rule.detail ?? null,
      })
    }
    return next(request)
  }
}
