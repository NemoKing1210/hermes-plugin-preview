import { atom } from '../core/state.js'
import {
  controlsFromQuery,
  defaultValueFor,
  isControlDisabled,
  normalizeControlValue,
  STATIC_CONTROL_TYPES,
  validateControlValue,
} from '../core/controls.js'

function hasOwn(object, key) {
  return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sameValue(left, right) {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length && left.every((item, index) => sameValue(item, right[index]))
    )
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const keys = Object.keys(left)
    if (keys.length !== Object.keys(right).length) return false
    return keys.every((key) => hasOwn(right, key) && sameValue(left[key], right[key]))
  }
  return false
}

function isValueControl(control) {
  return !STATIC_CONTROL_TYPES.includes(control.type) && control.type !== 'action'
}

export function createControlStore({
  definitions = [],
  storage = null,
  storageKey = '',
  scenario = '',
  query = '',
  onChange,
  onError,
} = {}) {
  const controls = Array.isArray(definitions) ? definitions : []
  const byId = new Map(controls.map((control) => [control.id, control]))
  const persistKey = `${storageKey}:controls`
  const explicit = new Set()

  const safeGet = (key) => {
    try {
      return storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null
    } catch {
      return null
    }
  }
  const safeSet = (key, value) => {
    try {
      if (storage && typeof storage.setItem === 'function') storage.setItem(key, value)
    } catch {
      // Storage may be unavailable; controls still work in memory.
    }
  }
  const safeRemove = (key) => {
    try {
      if (storage && typeof storage.removeItem === 'function') storage.removeItem(key)
    } catch {
      // Best effort.
    }
  }

  const valuesAtom = atom({})

  function defaultsFor(currentScenario) {
    const out = {}
    for (const control of controls) {
      if (!isValueControl(control)) continue
      out[control.id] = defaultValueFor(control, { scenario: currentScenario })
    }
    return out
  }

  function persist() {
    const current = valuesAtom.get()
    const persisted = {}
    for (const control of controls) {
      if (!isValueControl(control) || control.persist === false) continue
      if (hasOwn(current, control.id)) persisted[control.id] = current[control.id]
    }
    if (Object.keys(persisted).length === 0) safeRemove(persistKey)
    else safeSet(persistKey, JSON.stringify(persisted))
  }

  function loadInitial(currentScenario) {
    const values = defaultsFor(currentScenario)
    const raw = safeGet(persistKey)
    if (raw) {
      try {
        const parsed = JSON.parse(raw)
        if (isPlainObject(parsed)) {
          for (const control of controls) {
            if (!isValueControl(control) || control.persist === false) continue
            if (!hasOwn(parsed, control.id)) continue
            values[control.id] = normalizeControlValue(control, parsed[control.id], {
              scenario: currentScenario,
            })
            explicit.add(control.id)
          }
        }
      } catch {
        // Corrupt storage falls back to defaults.
      }
    }
    const params = new URLSearchParams(String(query || '').replace(/^\?/, ''))
    const fromQuery = controlsFromQuery(query, controls, { scenario: currentScenario })
    for (const control of controls) {
      if (!isValueControl(control) || control.persist === false) continue
      if (!params.has(`c_${control.id}`)) continue
      values[control.id] = fromQuery[control.id]
      explicit.add(control.id)
    }
    return values
  }

  let currentScenario = scenario
  valuesAtom.set(loadInitial(currentScenario))

  function commit(next, changedIds, previous, { silent = false } = {}) {
    valuesAtom.set(next)
    persist()
    if (!silent && typeof onChange === 'function') {
      for (const id of changedIds) {
        onChange({
          id,
          value: next[id],
          previous: previous[id],
          values: next,
        })
      }
    }
  }

  function getAll() {
    return valuesAtom.get()
  }

  function get(id) {
    return valuesAtom.get()[id]
  }

  function set(id, rawValue) {
    const control = byId.get(id)
    if (!control || !isValueControl(control)) {
      return { ok: false, error: 'Unsupported control' }
    }
    const current = valuesAtom.get()
    if (isControlDisabled(control, current)) return { ok: false, error: 'Disabled' }
    const value = normalizeControlValue(control, rawValue, { scenario: currentScenario })
    const error = validateControlValue(control, value, { values: current })
    if (error) {
      if (typeof onError === 'function') onError({ id, error })
      return { ok: false, error }
    }
    const previous = current[id]
    if (sameValue(previous, value)) {
      explicit.add(id)
      return { ok: true, value }
    }
    explicit.add(id)
    const next = { ...current, [id]: value }
    commit(next, [id], current)
    return { ok: true, value }
  }

  function applyValues(patch, { silent = false } = {}) {
    const current = valuesAtom.get()
    const source = isPlainObject(patch) ? patch : {}
    const normalized = {}
    const errors = {}
    for (const [id, rawValue] of Object.entries(source)) {
      const control = byId.get(id)
      if (!control || !isValueControl(control)) continue
      if (isControlDisabled(control, current)) continue
      const value = normalizeControlValue(control, rawValue, { scenario: currentScenario })
      if (sameValue(current[id], value)) continue
      const error = validateControlValue(control, value, { values: { ...current, ...normalized } })
      if (error) {
        errors[id] = error
        continue
      }
      normalized[id] = value
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors }
    const changedIds = Object.keys(normalized)
    if (changedIds.length === 0) return { ok: true, values: current }
    for (const id of changedIds) explicit.add(id)
    const next = { ...current, ...normalized }
    commit(next, changedIds, current, { silent })
    return { ok: true, values: next }
  }

  function reset(id) {
    const current = valuesAtom.get()
    const targets =
      id !== undefined
        ? controls.filter((control) => control.id === id && isValueControl(control))
        : controls.filter((control) => isValueControl(control))
    const next = { ...current }
    const changedIds = []
    for (const control of targets) {
      const value = defaultValueFor(control, { scenario: currentScenario })
      explicit.delete(control.id)
      if (!sameValue(current[control.id], value)) {
        next[control.id] = value
        changedIds.push(control.id)
      }
    }
    if (id === undefined) {
      valuesAtom.set(next)
      safeRemove(persistKey)
      if (typeof onChange === 'function') {
        for (const changedId of changedIds) {
          onChange({
            id: changedId,
            value: next[changedId],
            previous: current[changedId],
            values: next,
          })
        }
      }
    } else if (changedIds.length > 0) {
      commit(next, changedIds, current)
    } else {
      persist()
    }
    return { ok: true, values: valuesAtom.get() }
  }

  function setScenario(nextScenario) {
    if (nextScenario === currentScenario) return valuesAtom.get()
    const previousScenario = currentScenario
    currentScenario = nextScenario
    const current = valuesAtom.get()
    const next = { ...current }
    let changed = false
    for (const control of controls) {
      if (!isValueControl(control) || !control.defaultsByScenario) continue
      if (!hasOwn(control.defaultsByScenario, nextScenario)) continue
      if (explicit.has(control.id)) continue
      if (
        control.defaultsByScenario[previousScenario] === control.defaultsByScenario[nextScenario]
      ) {
        continue
      }
      const value = defaultValueFor(control, { scenario: nextScenario })
      if (!sameValue(current[control.id], value)) {
        next[control.id] = value
        changed = true
      }
    }
    if (changed) {
      valuesAtom.set(next)
      persist()
    }
    return valuesAtom.get()
  }

  function getDefaults(targetScenario = currentScenario) {
    return defaultsFor(targetScenario)
  }

  return {
    atom: valuesAtom,
    getAll,
    get,
    set,
    applyValues,
    reset,
    setScenario,
    getDefaults,
    subscribe: (listener) => valuesAtom.subscribe(listener),
  }
}
