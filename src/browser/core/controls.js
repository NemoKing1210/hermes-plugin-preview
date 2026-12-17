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
