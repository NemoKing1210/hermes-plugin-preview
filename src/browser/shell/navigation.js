import { evaluateCondition } from '../core/controls.js'

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function evaluateVisibility(condition, values, ctx) {
  if (condition === undefined || condition === null) return true
  if (typeof condition === 'function') return Boolean(condition(values, ctx))
  if (typeof condition === 'boolean') return condition
  if (isPlainObject(condition)) return evaluateCondition(condition, values, ctx)
  return true
}

function evaluateDisabled(condition, values, ctx) {
  if (condition === undefined || condition === null) return false
  if (typeof condition === 'function') return Boolean(condition(values, ctx))
  if (typeof condition === 'boolean') return condition
  if (isPlainObject(condition)) return evaluateCondition(condition, values, ctx)
  return false
}

function resolveValue(value, ctx) {
  return typeof value === 'function' ? value(ctx) : value
}

export function evaluateNavigation(navigation, { controls = {}, scenario, route, ctx } = {}) {
  const context = { controls, scenario, route, ...ctx }
  const groups = []
  for (const group of Array.isArray(navigation) ? navigation : []) {
    const items = []
    for (const item of group.items || []) {
      if (!item) continue
      const visible = evaluateVisibility(item.visibleWhen, controls, context)
      if (!visible) continue
      const disabled =
        Boolean(item.disabled) || evaluateDisabled(item.disabledWhen, controls, context)
      const label = resolveValue(item.label, context)
      const description = resolveValue(item.description, context)
      const badge = resolveValue(item.badge, context)
      const resolved = { ...item }
      if (label !== undefined) resolved.label = label
      if (description !== undefined) resolved.description = description
      if (badge !== undefined && badge !== null) resolved.badge = badge
      if (disabled) resolved.disabled = true
      if (item.params && isPlainObject(item.params)) resolved.params = { ...item.params }
      items.push(resolved)
    }
    if (items.length > 0) groups.push({ ...group, items })
  }
  return groups
}

function sameParams(left, right) {
  const a = isPlainObject(left) ? left : {}
  const b = isPlainObject(right) ? right : {}
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  return keysA.every((key) => String(a[key]) === String(b[key]))
}

export function resolveRouteItem(navigation, view, section, params) {
  for (const group of Array.isArray(navigation) ? navigation : []) {
    for (const item of group.items || []) {
      if (!item || item.view !== view) continue
      if (view === 'settings' && item.section && section && item.section !== section) continue
      if (item.params || params) {
        if (!sameParams(item.params, params)) continue
      }
      return item
    }
  }
  return null
}
