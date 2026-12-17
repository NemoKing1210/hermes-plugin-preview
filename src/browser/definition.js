import { normalizeControls, normalizeStates } from './core/controls.js'
import { DEFAULT_LOCALES } from './locales.js'

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

const SHELL_SLOT_KEYS = ['toolbar', 'controlsBefore', 'controlsAfter', 'sidebarFooter']
const SHELL_TAB_KEYS = ['sidebarTabs', 'controlsTabs']
const RESERVED_TAB_IDS = {
  sidebarTabs: new Set(['explorer', 'scenarios']),
  controlsTabs: new Set(['controls', 'network']),
}

function normalizeShellSlots(rawShell) {
  const source = isPlainObject(rawShell) ? rawShell : {}
  for (const key of Object.keys(source)) {
    if (!SHELL_SLOT_KEYS.includes(key) && !SHELL_TAB_KEYS.includes(key)) {
      throw new Error(`Preview definition shell has unknown slot group "${key}"`)
    }
  }
  const seen = new Set()
  const out = {}
  for (const key of SHELL_TAB_KEYS) {
    const raw = source[key]
    if (raw === undefined) {
      out[key] = Object.freeze([])
      continue
    }
    if (!Array.isArray(raw)) {
      throw new Error(`Preview definition shell.${key} must be an array`)
    }
    const seenTabs = new Set()
    const tabs = raw.map((entry, index) => {
      if (!isPlainObject(entry)) {
        throw new Error(`Preview definition shell.${key} entries must be objects`)
      }
      if (typeof entry.id !== 'string' || !entry.id.trim()) {
        throw new Error(`Preview definition shell.${key} entry ${index} needs an id`)
      }
      const id = entry.id.trim()
      if (RESERVED_TAB_IDS[key].has(id)) {
        throw new Error(`Preview definition shell.${key} id "${id}" is reserved for a built-in tab`)
      }
      if (seenTabs.has(id)) {
        throw new Error(`Preview definition shell.${key} has duplicate tab id "${id}"`)
      }
      const label = entry.label
      if ((typeof label !== 'string' || !label.trim()) && typeof label !== 'function') {
        throw new Error(`Preview definition shell.${key} tab "${id}" needs a label`)
      }
      const component = entry.component
      const isComponent =
        typeof component === 'function' ||
        (component && typeof component === 'object' && '$$typeof' in component)
      if (!isComponent) {
        throw new Error(`Preview definition shell.${key} tab "${id}" component must be a component`)
      }
      if (
        entry.icon !== undefined &&
        typeof entry.icon !== 'string' &&
        typeof entry.icon !== 'function' &&
        !(entry.icon && typeof entry.icon === 'object' && '$$typeof' in entry.icon)
      ) {
        throw new Error(`Preview definition shell.${key} tab "${id}" icon is invalid`)
      }
      seenTabs.add(id)
      const tab = {
        id,
        label: typeof label === 'string' ? label.trim() : label,
        component,
        order: Number.isFinite(Number(entry.order)) ? Number(entry.order) : 10,
        index,
      }
      if (entry.icon !== undefined) tab.icon = entry.icon
      return tab
    })
    tabs.sort((left, right) => left.order - right.order || left.index - right.index)
    out[key] = Object.freeze(
      tabs.map(({ id, label, component, order, icon }) => {
        const tab = { id, label, component, order }
        if (icon !== undefined) tab.icon = icon
        return Object.freeze(tab)
      })
    )
  }
  for (const key of SHELL_SLOT_KEYS) {
    const raw = source[key]
    if (raw === undefined) {
      out[key] = Object.freeze([])
      continue
    }
    if (!Array.isArray(raw)) {
      throw new Error(`Preview definition shell.${key} must be an array`)
    }
    const entries = raw.map((entry, index) => {
      if (!isPlainObject(entry)) {
        throw new Error(`Preview definition shell.${key} entries must be objects`)
      }
      if (typeof entry.id !== 'string' || !entry.id.trim()) {
        throw new Error(`Preview definition shell.${key} entry ${index} needs an id`)
      }
      if (seen.has(entry.id)) {
        throw new Error(`Preview definition shell has duplicate slot id "${entry.id}"`)
      }
      const component = entry.component
      const isComponent =
        typeof component === 'function' ||
        (component && typeof component === 'object' && '$$typeof' in component)
      if (!isComponent) {
        throw new Error(
          `Preview definition shell.${key} entry "${entry.id}" component must be a component`
        )
      }
      seen.add(entry.id)
      return {
        id: entry.id,
        component,
        order: Number.isFinite(Number(entry.order)) ? Number(entry.order) : 0,
        index,
      }
    })
    entries.sort((left, right) => left.order - right.order || left.index - right.index)
    out[key] = Object.freeze(
      entries.map(({ id, component, order }) => Object.freeze({ id, component, order }))
    )
  }
  return Object.freeze(out)
}

function normalizeNavigation(navigation) {
  for (const group of navigation) {
    if (!isPlainObject(group) || !Array.isArray(group.items)) continue
    for (const item of group.items) {
      if (!isPlainObject(item)) continue
      if (item.params !== undefined) {
        if (!isPlainObject(item.params)) {
          throw new Error(
            `Preview definition navigation item "${item.id}" params must be an object`
          )
        }
        for (const value of Object.values(item.params)) {
          if (value !== null && typeof value === 'object') {
            throw new Error(
              `Preview definition navigation item "${item.id}" params must be primitive values`
            )
          }
        }
      }
      for (const key of ['visibleWhen', 'disabledWhen']) {
        const value = item[key]
        if (value === undefined) continue
        if (typeof value !== 'function' && !isPlainObject(value)) {
          throw new Error(
            `Preview definition navigation item "${item.id}" ${key} must be a function or object`
          )
        }
      }
    }
  }
}

export function definePreview(definition) {
  if (!isPlainObject(definition)) {
    throw new Error('Preview definition must be an object')
  }

  const { navigation, scenarios, render } = definition

  if (!Array.isArray(navigation) || navigation.length === 0) {
    throw new Error('Preview definition "navigation" must be a non-empty array')
  }
  normalizeNavigation(navigation)
  if (!Array.isArray(scenarios) || scenarios.length === 0) {
    throw new Error('Preview definition "scenarios" must be a non-empty array')
  }

  const seenScenarioIds = new Set()
  for (const scenario of scenarios) {
    if (!isPlainObject(scenario)) {
      throw new Error('Preview definition scenarios must be objects with a non-empty id')
    }
    if (typeof scenario.id !== 'string' || scenario.id.trim() === '') {
      throw new Error('Preview definition scenario id must be a non-empty string')
    }
    if (seenScenarioIds.has(scenario.id)) {
      throw new Error(`Preview definition has duplicate scenario id "${scenario.id}"`)
    }
    seenScenarioIds.add(scenario.id)
  }

  if (typeof render !== 'function') {
    throw new Error('Preview definition "render" must be a function')
  }

  const locales = definition.locales === undefined ? DEFAULT_LOCALES : definition.locales
  if (!Array.isArray(locales)) {
    throw new Error('Preview definition "locales" must be an array')
  }

  const styles = definition.styles === undefined ? [] : definition.styles
  if (!Array.isArray(styles) || styles.some((style) => typeof style !== 'string')) {
    throw new Error('Preview definition "styles" must be an array of strings')
  }

  const i18n = definition.i18n === undefined ? {} : definition.i18n
  if (!isPlainObject(i18n)) {
    throw new Error('Preview definition "i18n" must be an object')
  }

  const setup = definition.setup === undefined ? () => ({}) : definition.setup
  if (typeof setup !== 'function') {
    throw new Error('Preview definition "setup" must be a function')
  }

  const sdk = definition.sdk === undefined ? {} : definition.sdk
  if (!isPlainObject(sdk)) {
    throw new Error('Preview definition "sdk" must be an object')
  }

  const staticBackend = definition.staticBackend === undefined ? null : definition.staticBackend
  if (staticBackend !== null && !isPlainObject(staticBackend)) {
    throw new Error('Preview definition "staticBackend" must be an object or null')
  }

  const controls = normalizeControls(definition.controls)
  const states = normalizeStates(definition.states, { controls })

  return Object.freeze({
    ...definition,
    navigation,
    scenarios,
    render,
    locales,
    styles,
    i18n,
    setup,
    sdk,
    staticBackend,
    controls,
    states,
    shell: normalizeShellSlots(definition.shell),
    __preview: true,
  })
}
