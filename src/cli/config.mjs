import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const DEFAULT_ICON_CANDIDATES = ['docs/assets/plugin-icon.png', 'desktop/assets/plugin-icon.png']

function configError(message) {
  return new Error(`Preview config: ${message}`)
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isFile(path) {
  try {
    return existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

function parseScalar(raw) {
  const value = raw.trim()
  if (!value) return ''
  const quote = value[0]
  if (quote === '"' || quote === "'") {
    const end = value.indexOf(quote, 1)
    return end === -1 ? value.slice(1) : value.slice(1, end)
  }
  const comment = value.search(/\s#/)
  return (comment === -1 ? value : value.slice(0, comment)).trim()
}

function parsePluginYaml(text) {
  const scalars = {}
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
    if (!match) continue
    const [, key, raw] = match
    if (key === 'name' || key === 'version') scalars[key] = parseScalar(raw)
  }
  return scalars
}

function readPluginId(root) {
  const yamlPath = join(root, 'plugin.yaml')
  if (isFile(yamlPath)) {
    const manifest = parsePluginYaml(readFileSync(yamlPath, 'utf8'))
    if (manifest.name) return manifest.name
  }

  const packagePath = join(root, 'package.json')
  if (isFile(packagePath)) {
    let pkg
    try {
      pkg = JSON.parse(readFileSync(packagePath, 'utf8'))
    } catch (err) {
      throw configError(`invalid package.json: ${err.message}`)
    }
    if (isPlainObject(pkg) && typeof pkg.name === 'string' && pkg.name.trim()) {
      return pkg.name.trim()
    }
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

  for (const relative of DEFAULT_ICON_CANDIDATES) {
    const candidate = join(root, relative)
    if (isFile(candidate)) return candidate
  }
  throw configError(`icon file not found (tried ${DEFAULT_ICON_CANDIDATES.join(', ')})`)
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
    apiBase: readStringOption(raw, 'apiBase', `/api/plugins/${pluginId}`),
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
