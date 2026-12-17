import { normalizeControls, normalizeStates } from './core/controls.js'
import { DEFAULT_LOCALES } from './locales.js'

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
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
    __preview: true,
  })
}
