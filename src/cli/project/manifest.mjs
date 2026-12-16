import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const ICON_CANDIDATES = ['docs/assets/plugin-icon.png', 'desktop/assets/plugin-icon.png']

export function isFile(path) {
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

export function parsePluginYaml(text) {
  const scalars = {}
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
    if (!match) continue
    const [, key, raw] = match
    if (key === 'name' || key === 'version') scalars[key] = parseScalar(raw)
  }
  return scalars
}

/**
 * Read the plugin name from plugin.yaml (top-level `name`) or package.json (`name`).
 * Returns `{ name, error }` so callers can either fail strictly (config) or fall back (init).
 */
export function readPluginName(root) {
  const yamlPath = join(root, 'plugin.yaml')
  if (isFile(yamlPath)) {
    const manifest = parsePluginYaml(readFileSync(yamlPath, 'utf8'))
    if (manifest.name) return { name: manifest.name, error: null }
  }

  const packagePath = join(root, 'package.json')
  if (isFile(packagePath)) {
    let pkg
    try {
      pkg = JSON.parse(readFileSync(packagePath, 'utf8'))
    } catch (error) {
      return { name: null, error }
    }
    if (pkg && typeof pkg.name === 'string' && pkg.name.trim()) {
      return { name: pkg.name.trim(), error: null }
    }
  }

  return { name: null, error: null }
}

export function pickIconFile(root) {
  for (const relative of ICON_CANDIDATES) {
    if (isFile(join(root, relative))) return relative
  }
  return null
}

export function formatPluginTitle(pluginId) {
  const words = pluginId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
  return words.length > 0 ? words.join(' ') : 'Plugin Preview'
}
