import { existsSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { ICON_CANDIDATES, isFile, readPluginName } from './manifest.mjs'

function configError(message) {
  return new Error(`Preview config: ${message}`)
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readPluginId(root) {
  const manifest = readPluginName(root)
  if (manifest.name) return manifest.name
  if (manifest.error) {
    throw configError(`invalid package.json: ${manifest.error.message}`)
  }
  throw configError(
    'missing plugin name (expected a top-level name in plugin.yaml or package.json)'
  )
}

function readPreviewConfig(root) {
  const configPath = join(root, 'preview', 'config.json')
  if (!existsSync(configPath)) return {}
  let parsed
  try {
    parsed = JSON.parse(readFileSync(configPath, 'utf8'))
  } catch (err) {
    throw configError(`invalid preview/config.json: ${err.message}`)
  }
  if (!isPlainObject(parsed)) {
    throw configError('invalid preview/config.json: expected a JSON object')
  }
  return parsed
}

function readStringOption(raw, key, fallback) {
  const value = raw[key]
  if (value === undefined) return fallback
  if (typeof value !== 'string') {
    throw configError(`invalid preview/config.json: ${key} must be a string`)
  }
  return value
}

function normalizeApiBase(value) {
  if (value === '') return value
  const stripped = value.replace(/\/+$/, '')
  return stripped === '' ? '/' : stripped
}

function resolveIconFile(root, raw) {
  if (raw.iconFile !== undefined) {
    if (typeof raw.iconFile !== 'string' || !raw.iconFile.trim()) {
      throw configError('invalid preview/config.json: iconFile must be a non-empty string')
    }
    const iconFile = resolve(root, raw.iconFile)
    if (!isFile(iconFile)) {
      throw configError(`icon file not found: ${iconFile}`)
    }
    return iconFile
  }

  for (const relative of ICON_CANDIDATES) {
    const candidate = join(root, relative)
    if (isFile(candidate)) return candidate
  }
  throw configError(`icon file not found (tried ${ICON_CANDIDATES.join(', ')})`)
}

function resolveBackend(raw) {
  const backend = raw.backend
  if (backend === undefined || backend === null) {
    return { adapter: 'preview.backend', command: null }
  }
  if (!isPlainObject(backend)) {
    throw configError('invalid preview/config.json: backend must be an object')
  }

  let adapter = 'preview.backend'
  if (backend.adapter !== undefined) {
    if (typeof backend.adapter !== 'string' || !backend.adapter.trim()) {
      throw configError('invalid preview/config.json: backend.adapter must be a non-empty string')
    }
    adapter = backend.adapter
  }

  let command = null
  if (backend.command !== undefined && backend.command !== null) {
    const value = backend.command
    const valid =
      Array.isArray(value) &&
      value.length > 0 &&
      value.every((part) => typeof part === 'string' && part.trim() !== '')
    if (!valid) {
      throw configError('backend.command must be a non-empty array of strings')
    }
    command = [...value]
  }

  return { adapter, command }
}

function resolveSimulation(raw) {
  if (raw === undefined || raw === null) return { delayMs: 0, rules: [] }
  if (!isPlainObject(raw)) {
    throw configError('invalid preview/config.json: simulation must be an object')
  }
  const readDelay = (value, field) => {
    if (value === undefined) return 0
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw configError(
        `invalid preview/config.json: simulation.${field} must be a non-negative number`
      )
    }
    return value
  }
  const delayMs = readDelay(raw.delayMs, 'delayMs')
  let rules = []
  if (raw.rules !== undefined) {
    if (!Array.isArray(raw.rules)) {
      throw configError('invalid preview/config.json: simulation.rules must be an array')
    }
    const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])
    rules = raw.rules.map((rule, index) => {
      if (!isPlainObject(rule)) {
        throw configError(`invalid preview/config.json: simulation rule ${index} must be an object`)
      }
      if (typeof rule.path !== 'string' || !rule.path.trim()) {
        throw configError(
          `invalid preview/config.json: simulation rule ${index} path must be a non-empty string`
        )
      }
      const out = { path: rule.path.trim(), method: null, delayMs: null }
      if (rule.method !== undefined && rule.method !== null) {
        if (typeof rule.method !== 'string' || !methods.has(rule.method.toUpperCase())) {
          throw configError(
            `invalid preview/config.json: simulation rule ${index} method is invalid`
          )
        }
        out.method = rule.method.toUpperCase()
      }
      if (rule.delayMs !== undefined)
        out.delayMs = readDelay(rule.delayMs, `rules[${index}].delayMs`)
      if (rule.hang !== undefined) out.hang = Boolean(rule.hang)
      if (rule.status !== undefined) {
        if (!Number.isInteger(rule.status) || rule.status < 400 || rule.status > 599) {
          throw configError(
            `invalid preview/config.json: simulation rule ${index} status is invalid`
          )
        }
        out.status = rule.status
      }
      if (rule.code !== undefined) {
        if (typeof rule.code !== 'string' || !rule.code) {
          throw configError(`invalid preview/config.json: simulation rule ${index} code is invalid`)
        }
        out.code = rule.code
      }
      if (rule.params !== undefined) {
        if (!isPlainObject(rule.params)) {
          throw configError(
            `invalid preview/config.json: simulation rule ${index} params must be an object`
          )
        }
        out.params = { ...rule.params }
      }
      if (rule.detail !== undefined && rule.detail !== null) {
        if (typeof rule.detail !== 'string') {
          throw configError(
            `invalid preview/config.json: simulation rule ${index} detail must be a string`
          )
        }
        out.detail = rule.detail
      }
      return out
    })
  }
  return { delayMs, rules }
}

export function loadConfig(rootInput) {
  const root = resolve(rootInput)
  const pluginId = readPluginId(root)
  const raw = readPreviewConfig(root)

  const iconFile = resolveIconFile(root, raw)
  const backend = resolveBackend(raw)
  const simulation = resolveSimulation(raw.simulation)
  const previewDir = join(root, 'preview')

  return {
    root,
    pluginId,
    title: readStringOption(raw, 'title', pluginId),
    subtitle: readStringOption(raw, 'subtitle', 'Preview sandbox'),
    icon: readStringOption(raw, 'icon', `./${basename(iconFile)}`),
    iconFile,
    apiBase: normalizeApiBase(readStringOption(raw, 'apiBase', `/api/plugins/${pluginId}`)),
    storageKey: readStringOption(raw, 'storageKey', `${pluginId}-preview`),
    backend,
    simulation,
    previewDir,
    previewEntry: join(previewDir, 'preview.js'),
  }
}

export function loadDataset(rootInput) {
  const root = resolve(rootInput)
  const datasetPath = join(root, 'preview', 'scenarios.json')
  if (!existsSync(datasetPath)) return { scenarios: {} }

  let dataset
  try {
    dataset = JSON.parse(readFileSync(datasetPath, 'utf8'))
  } catch (err) {
    throw configError(`invalid preview/scenarios.json: ${err.message}`)
  }
  if (!isPlainObject(dataset)) {
    throw configError('invalid preview/scenarios.json: expected a JSON object')
  }
  if (!isPlainObject(dataset.scenarios)) {
    throw configError('invalid preview/scenarios.json: missing or invalid "scenarios" object')
  }
  return dataset
}
