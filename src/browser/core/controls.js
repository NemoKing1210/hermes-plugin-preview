export const CONTROL_TYPES = Object.freeze([
  'boolean',
  'select',
  'multiselect',
  'text',
  'textarea',
  'number',
  'slider',
  'color',
  'date',
  'time',
  'chips',
  'json',
  'file',
  'action',
  'status',
  'separator',
  'heading',
  'callout',
  'custom',
])

export const STATIC_CONTROL_TYPES = Object.freeze(['separator', 'heading', 'callout'])
export const VALUE_CONTROL_TYPES = Object.freeze(
  CONTROL_TYPES.filter((type) => !STATIC_CONTROL_TYPES.includes(type) && type !== 'action')
)

const CONTROL_ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/
const OPTION_REQUIRED = new Set(['select', 'multiselect', 'chips'])

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function isValidControlId(id) {
  return typeof id === 'string' && CONTROL_ID_RE.test(id)
}

function normalizeOption(option, controlId) {
  if (typeof option === 'string') {
    if (!option) throw new Error(`Control "${controlId}" option must be a non-empty string`)
    return Object.freeze({ value: option, label: option })
  }
  if (!isPlainObject(option)) {
    throw new Error(`Control "${controlId}" option must be a string or object`)
  }
  if (option.value === undefined || option.value === null || option.value === '') {
    throw new Error(`Control "${controlId}" option is missing a value`)
  }
  const out = {
    value: option.value,
    label: String(option.label ?? option.value),
  }
  if (typeof option.description === 'string' && option.description) {
    out.description = option.description
  }
  if (typeof option.disabled === 'boolean') out.disabled = option.disabled
  if (typeof option.icon === 'string' && option.icon) out.icon = option.icon
  return Object.freeze(out)
}

function normalizeCondition(condition, knownIds, field) {
  if (condition === undefined || condition === null) return null
  if (typeof condition === 'function') return condition
  if (!isPlainObject(condition)) {
    throw new Error(`${field} condition must be a function or object`)
  }
  if (Array.isArray(condition.all) || Array.isArray(condition.any)) {
    const key = Array.isArray(condition.all) ? 'all' : 'any'
    const items = condition[key].map((item) => normalizeCondition(item, knownIds, field))
    return Object.freeze({ [key]: Object.freeze(items) })
  }
  if (typeof condition.control !== 'string' || !condition.control) {
    throw new Error(`${field} condition is missing a control id`)
  }
  if (!knownIds.has(condition.control)) {
    throw new Error(`${field} condition references unknown control "${condition.control}"`)
  }
  if ('in' in condition) {
    if (!Array.isArray(condition.in)) throw new Error(`${field} condition "in" must be an array`)
    return Object.freeze({ control: condition.control, in: Object.freeze([...condition.in]) })
  }
  if ('equals' in condition) {
    return Object.freeze({ control: condition.control, equals: condition.equals })
  }
  if ('notEquals' in condition) {
    return Object.freeze({ control: condition.control, notEquals: condition.notEquals })
  }
  throw new Error(`${field} condition needs equals, notEquals, in, all or any`)
}

function normalizeNumeric(raw, keys) {
  const out = {}
  for (const key of keys) {
    if (raw[key] === undefined || raw[key] === null) continue
    const value = Number(raw[key])
    if (!Number.isFinite(value)) {
      throw new Error(`Control "${raw.id}" ${key} must be a finite number`)
    }
    out[key] = value
  }
  return out
}

function normalizeControl(raw, knownIds) {
  if (!isPlainObject(raw)) throw new Error('Control definition must be an object')
  if (!isValidControlId(raw.id)) throw new Error(`Invalid control id "${raw.id}"`)
  if (!CONTROL_TYPES.includes(raw.type)) {
    throw new Error(`Unknown control type "${raw.type}" for "${raw.id}"`)
  }
  if (typeof raw.label !== 'string' || !raw.label.trim()) {
    throw new Error(`Control "${raw.id}" requires a label`)
  }
  const options = OPTION_REQUIRED.has(raw.type)
    ? (() => {
        if (!Array.isArray(raw.options) || raw.options.length === 0) {
          throw new Error(`Control "${raw.id}" requires options`)
        }
        return Object.freeze(raw.options.map((option) => normalizeOption(option, raw.id)))
      })()
    : undefined
  const control = {
    id: raw.id,
    type: raw.type,
    label: raw.label,
    group: typeof raw.group === 'string' && raw.group.trim() ? raw.group : 'Controls',
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0,
    persist: typeof raw.persist === 'boolean' ? raw.persist : true,
  }
  if (options !== undefined) control.options = options
  if (typeof raw.description === 'string' && raw.description) control.description = raw.description
  if (typeof raw.hint === 'string' && raw.hint) control.hint = raw.hint
  if (typeof raw.disabled === 'boolean') control.disabled = raw.disabled
  if (typeof raw.required === 'boolean') control.required = raw.required
  if (typeof raw.placeholder === 'string') control.placeholder = raw.placeholder
  if (typeof raw.unit === 'string' && raw.unit) control.unit = raw.unit
  if (raw.defaultValue !== undefined) control.defaultValue = raw.defaultValue
  if (isPlainObject(raw.defaultsByScenario)) {
    control.defaultsByScenario = Object.freeze({ ...raw.defaultsByScenario })
  }
  Object.assign(control, normalizeNumeric(raw, ['min', 'max', 'step', 'rows', 'maxLength']))
  if (raw.visibleWhen !== undefined) {
    control.visibleWhen = normalizeCondition(raw.visibleWhen, knownIds, 'visibility')
  }
  if (raw.disabledWhen !== undefined) {
    control.disabledWhen = normalizeCondition(raw.disabledWhen, knownIds, 'visibility')
  }
  if (raw.type === 'select' || raw.type === 'multiselect' || raw.type === 'chips') {
    if (raw.defaultValue === undefined) control.defaultValue = options[0].value
  }
  if (typeof raw.validate === 'function') control.validate = raw.validate
  if (typeof raw.format === 'function') control.format = raw.format
  if (typeof raw.onClick === 'function') control.onClick = raw.onClick
  if (raw.type === 'custom' && typeof raw.component !== 'function') {
    if (!(raw.component && typeof raw.component === 'object' && '$$typeof' in raw.component)) {
      throw new Error(`Custom control "${raw.id}" requires a component`)
    }
  }
  if (raw.component !== undefined) control.component = raw.component
  return Object.freeze(control)
}

export function normalizeControls(rawControls) {
  if (rawControls === undefined) return Object.freeze([])
  if (!Array.isArray(rawControls)) throw new Error('Preview controls must be an array')
  const seen = new Set()
  for (const raw of rawControls) {
    if (!isPlainObject(raw)) throw new Error('Control definition must be an object')
    if (!isValidControlId(raw.id)) throw new Error(`Invalid control id "${raw.id}"`)
    if (seen.has(raw.id)) throw new Error(`Duplicate control id "${raw.id}"`)
    seen.add(raw.id)
  }
  const controls = rawControls.map((raw) => normalizeControl(raw, seen))
  return Object.freeze(controls)
}

function hasOwn(object, key) {
  return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key)
}

function optionValues(control) {
  return (control.options || []).map((option) => option.value)
}

function typeFallback(control) {
  switch (control.type) {
    case 'boolean':
      return false
    case 'select':
      return control.options && control.options.length ? control.options[0].value : null
    case 'multiselect':
    case 'chips':
      return []
    case 'number':
    case 'slider':
      return Number.isFinite(control.min) ? control.min : 0
    case 'text':
    case 'textarea':
    case 'date':
    case 'time':
      return ''
    case 'color':
      return '#000000'
    case 'json':
    case 'file':
    case 'status':
      return null
    default:
      return null
  }
}

function rawDefaultValue(control, scenario) {
  if (
    control.defaultsByScenario &&
    hasOwn(control.defaultsByScenario, scenario) &&
    control.defaultsByScenario[scenario] !== undefined
  ) {
    return control.defaultsByScenario[scenario]
  }
  if (control.defaultValue !== undefined) return control.defaultValue
  return typeFallback(control)
}

function normalizeBoolean(value, fallback) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase()
    if (['1', 'true', 'yes', 'on'].includes(text)) return true
    if (['0', 'false', 'no', 'off'].includes(text)) return false
  }
  return fallback
}

function cloneJson(value) {
  if (Array.isArray(value)) return value.map(cloneJson)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (key === '__proto__') continue
      out[key] = cloneJson(item)
    }
    return out
  }
  return value
}

function normalizeValue(control, value, fallback) {
  switch (control.type) {
    case 'boolean':
      return normalizeBoolean(value, fallback)
    case 'select': {
      const allowed = optionValues(control)
      return allowed.includes(value) ? value : fallback
    }
    case 'multiselect':
    case 'chips': {
      const allowed = optionValues(control)
      if (!Array.isArray(value)) return Array.isArray(fallback) ? [...fallback] : []
      const out = []
      for (const item of value) {
        if (allowed.includes(item) && !out.includes(item)) out.push(item)
      }
      return out
    }
    case 'number':
    case 'slider': {
      const number = typeof value === 'number' ? value : Number(value)
      if (value === null || value === undefined || value === '' || !Number.isFinite(number)) {
        return fallback
      }
      let next = number
      if (Number.isFinite(control.min)) next = Math.max(control.min, next)
      if (Number.isFinite(control.max)) next = Math.min(control.max, next)
      return next
    }
    case 'text':
    case 'textarea':
    case 'date':
    case 'time':
      return typeof value === 'string' ? value : fallback
    case 'color':
      return typeof value === 'string' && value.trim() ? value : fallback
    case 'json':
      return value === undefined ? fallback : cloneJson(value)
    case 'file':
      return isPlainObject(value) && typeof value.name === 'string' ? { ...value } : fallback
    case 'status':
      return value === undefined ? fallback : value
    default:
      return value === undefined ? fallback : value
  }
}

export function defaultValueFor(control, { scenario } = {}) {
  const fallback = typeFallback(control)
  const raw = rawDefaultValue(control, scenario)
  return normalizeValue(control, raw, fallback)
}

export function normalizeControlValue(control, value, { scenario } = {}) {
  const fallback = defaultValueFor(control, { scenario })
  return normalizeValue(control, value, fallback)
}

export function normalizeControlValues(controls, raw = {}, { scenario } = {}) {
  const source = isPlainObject(raw) ? raw : {}
  const out = {}
  for (const control of controls || []) {
    if (STATIC_CONTROL_TYPES.includes(control.type) || control.type === 'action') continue
    out[control.id] = normalizeControlValue(
      control,
      hasOwn(source, control.id) ? source[control.id] : undefined,
      { scenario }
    )
  }
  return out
}

export function evaluateCondition(condition, values = {}, ctx = {}) {
  if (condition === undefined || condition === null) return true
  if (typeof condition === 'function') return Boolean(condition(values, ctx))
  if (!isPlainObject(condition)) return true
  if (Array.isArray(condition.all)) {
    return condition.all.every((item) => evaluateCondition(item, values, ctx))
  }
  if (Array.isArray(condition.any)) {
    return condition.any.some((item) => evaluateCondition(item, values, ctx))
  }
  const actual = values[condition.control]
  if (hasOwn(condition, 'equals')) return actual === condition.equals
  if (hasOwn(condition, 'notEquals')) return actual !== condition.notEquals
  if (Array.isArray(condition.in)) return condition.in.includes(actual)
  return true
}

export function isControlVisible(control, values = {}, ctx = {}) {
  if (!control || control.visibleWhen === undefined) return true
  return evaluateCondition(control.visibleWhen, values, ctx)
}

export function isControlDisabled(control, values = {}, ctx = {}) {
  if (!control) return false
  if (control.disabled === true) return true
  if (control.disabledWhen !== undefined) {
    return evaluateCondition(control.disabledWhen, values, ctx)
  }
  return false
}

export function validateControlValue(control, value, ctx = {}) {
  if (!control) return null
  if (STATIC_CONTROL_TYPES.includes(control.type) || control.type === 'action') return null
  const empty =
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  if (control.required && empty) return 'Required'
  if ((control.type === 'number' || control.type === 'slider') && typeof value === 'number') {
    if (Number.isFinite(control.min) && value < control.min) {
      return `Value must be at least ${control.min}`
    }
    if (Number.isFinite(control.max) && value > control.max) {
      return `Value must be at most ${control.max}`
    }
  }
  if (
    (control.type === 'select' || control.type === 'multiselect' || control.type === 'chips') &&
    control.options
  ) {
    const allowed = optionValues(control)
    const items = Array.isArray(value) ? value : [value]
    if (items.some((item) => item !== null && item !== undefined && !allowed.includes(item))) {
      return 'Invalid option'
    }
  }
  if (typeof control.validate === 'function') {
    const result = control.validate(value, ctx)
    if (typeof result === 'string' && result) return result
  }
  return null
}

function valuesEqual(left, right) {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length && left.every((item, index) => valuesEqual(item, right[index]))
    )
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const leftKeys = Object.keys(left)
    const rightKeys = Object.keys(right)
    return (
      leftKeys.length === rightKeys.length &&
      leftKeys.every((key) => hasOwn(right, key) && valuesEqual(left[key], right[key]))
    )
  }
  return false
}

function encodeQueryValue(control, value) {
  if (
    control.type === 'multiselect' ||
    control.type === 'chips' ||
    control.type === 'json' ||
    control.type === 'file'
  ) {
    return JSON.stringify(value)
  }
  return String(value)
}

export function controlsToQuery(values, controls, { scenario, baseValues, ctx } = {}) {
  const source = isPlainObject(values) ? values : {}
  const base = isPlainObject(baseValues) ? baseValues : null
  const params = new URLSearchParams()
  for (const control of controls || []) {
    if (STATIC_CONTROL_TYPES.includes(control.type) || control.type === 'action') continue
    if (control.persist === false) continue
    if (!isControlVisible(control, source, { scenario, ...(ctx || {}) })) continue
    const value = hasOwn(source, control.id)
      ? normalizeControlValue(control, source[control.id], { scenario })
      : defaultValueFor(control, { scenario })
    const reference =
      base && hasOwn(base, control.id) ? base[control.id] : defaultValueFor(control, { scenario })
    if (valuesEqual(value, reference)) continue
    if (value === undefined) continue
    params.set(`c_${control.id}`, encodeQueryValue(control, value))
  }
  return params.toString()
}

function decodeQueryValue(control, text) {
  if (
    control.type === 'multiselect' ||
    control.type === 'chips' ||
    control.type === 'json' ||
    control.type === 'file'
  ) {
    if (text === '') return undefined
    try {
      return JSON.parse(text)
    } catch {
      return undefined
    }
  }
  if (control.type === 'number' || control.type === 'slider') {
    if (text.trim() === '') return undefined
    const number = Number(text)
    return Number.isFinite(number) ? number : undefined
  }
  return text
}

function optionValueMatching(control, text) {
  const options = Array.isArray(control.options) ? control.options : []
  const found = options.find((option) => String(option.value) === String(text))
  return found ? found.value : undefined
}

export function controlsFromQuery(search, controls, { scenario } = {}) {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''))
  const out = {}
  for (const control of controls || []) {
    if (STATIC_CONTROL_TYPES.includes(control.type) || control.type === 'action') continue
    let value
    if (control.persist !== false && params.has(`c_${control.id}`)) {
      let decoded = decodeQueryValue(control, params.get(`c_${control.id}`))
      if (control.type === 'select' && control.options) {
        decoded = optionValueMatching(control, params.get(`c_${control.id}`))
      } else if (
        (control.type === 'multiselect' || control.type === 'chips') &&
        Array.isArray(decoded)
      ) {
        decoded = decoded.map((item) => optionValueMatching(control, item) ?? item)
      }
      value = normalizeControlValue(control, decoded, { scenario })
    } else {
      value = defaultValueFor(control, { scenario })
    }
    out[control.id] = value
  }
  return out
}

export function resolveStatePreset(state, controls = [], { scenario, currentValues } = {}) {
  const values = isPlainObject(currentValues) ? { ...currentValues } : {}
  for (const control of controls || []) {
    if (STATIC_CONTROL_TYPES.includes(control.type) || control.type === 'action') continue
    if (!hasOwn(values, control.id)) {
      values[control.id] = defaultValueFor(control, { scenario })
    }
  }
  if (state && isPlainObject(state.controls)) {
    for (const [id, raw] of Object.entries(state.controls)) {
      const control = (controls || []).find((item) => item.id === id)
      if (!control) continue
      const next = normalizeControlValue(control, raw, { scenario })
      const error = validateControlValue(control, next, { ...values, values })
      if (error) throw new Error(`State "${state.id}" control "${id}": ${error}`)
      values[id] = next
    }
  }
  return {
    values,
    route: state && state.route ? { ...state.route } : null,
    scenario: state && state.scenario ? state.scenario : null,
  }
}

export function normalizeStates(rawStates, { controls = [] } = {}) {
  if (rawStates === undefined) return Object.freeze([])
  if (!Array.isArray(rawStates)) throw new Error('Preview states must be an array')
  const known = new Set(
    (Array.isArray(controls) ? controls : []).map((control) =>
      isPlainObject(control) ? control.id : control
    )
  )
  const seen = new Set()
  const states = rawStates.map((raw) => {
    if (!isPlainObject(raw)) throw new Error('State definition must be an object')
    if (!isValidControlId(raw.id)) throw new Error(`Invalid state id "${raw.id}"`)
    if (seen.has(raw.id)) throw new Error(`Duplicate state id "${raw.id}"`)
    seen.add(raw.id)
    if (typeof raw.label !== 'string' || !raw.label.trim()) {
      throw new Error(`State "${raw.id}" requires a label`)
    }
    const state = { id: raw.id, label: raw.label, controls: null, route: null, scenario: null }
    if (typeof raw.description === 'string' && raw.description) state.description = raw.description
    if (typeof raw.icon === 'string' && raw.icon) state.icon = raw.icon
    if (raw.controls !== undefined && raw.controls !== null) {
      if (!isPlainObject(raw.controls)) {
        throw new Error(`State "${raw.id}" controls must be an object`)
      }
      for (const key of Object.keys(raw.controls)) {
        if (!known.has(key)) {
          throw new Error(`State "${raw.id}" references unknown control "${key}"`)
        }
      }
      state.controls = Object.freeze({ ...raw.controls })
    }
    if (raw.route !== undefined && raw.route !== null) {
      if (
        !isPlainObject(raw.route) ||
        typeof raw.route.view !== 'string' ||
        !raw.route.view.trim()
      ) {
        throw new Error(`State "${raw.id}" has an invalid route`)
      }
      const route = { view: raw.route.view }
      if (raw.route.section !== undefined) {
        if (typeof raw.route.section !== 'string') {
          throw new Error(`State "${raw.id}" route section must be a string`)
        }
        route.section = raw.route.section
      }
      state.route = Object.freeze(route)
    }
    if (raw.scenario !== undefined && raw.scenario !== null) {
      if (typeof raw.scenario !== 'string' || !raw.scenario.trim()) {
        throw new Error(`State "${raw.id}" scenario must be a non-empty string`)
      }
      state.scenario = raw.scenario
    }
    if (raw.onSelect !== undefined) {
      if (typeof raw.onSelect !== 'function') {
        throw new Error(`State "${raw.id}" onSelect must be a function`)
      }
      state.onSelect = raw.onSelect
    }
    return Object.freeze(state)
  })
  return Object.freeze(states)
}
