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

export function loadConfig(rootInput) {
  const root = resolve(rootInput)
  const pluginId = readPluginId(root)
  const raw = readPreviewConfig(root)

  const iconFile = resolveIconFile(root, raw)
  const backend = resolveBackend(raw)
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
