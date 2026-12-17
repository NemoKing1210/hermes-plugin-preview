import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { validatePreviewBundle } from '../framework/bundle.mjs'
import { loadConfig, loadDataset } from './config.mjs'

function adapterPath(root, config) {
  const adapter = config.backend && config.backend.adapter
  if (typeof adapter !== 'string' || !adapter.trim()) return null
  const parts = adapter.trim().split('.')
  if (parts.length === 2 && parts[0] === 'preview') {
    return join(config.previewDir || join(root, 'preview'), `${parts[1]}.py`)
  }
  if (parts.length > 0) {
    return join(root, ...parts.slice(0, -1), `${parts[parts.length - 1]}.py`)
  }
  return null
}

export async function runDoctor({ root: rootInput }) {
  const root = resolve(rootInput)
  const errors = []
  const warnings = []
  let config = null
  let dataset = null

  try {
    config = loadConfig(root)
  } catch (error) {
    const message = String(error && error.message ? error.message : error)
    const code = /icon/i.test(message) ? 'missing_icon' : 'invalid_config'
    errors.push({ code, message, path: 'preview/config.json' })
  }
  try {
    dataset = loadDataset(root)
  } catch (error) {
    errors.push({
      code: 'invalid_scenarios',
      message: String(error && error.message ? error.message : error),
      path: 'preview/scenarios.json',
    })
  }

  if (config) {
    if (!config.previewEntry || !existsSync(config.previewEntry)) {
      errors.push({
        code: 'missing_entry',
        message: 'preview/preview.js not found',
        path: 'preview/preview.js',
      })
    }
    if (!config.iconFile || !existsSync(config.iconFile)) {
      errors.push({
        code: 'missing_icon',
        message: 'Icon file not found',
        path: config.iconFile,
      })
    }
    const backend = config.backend || {}
    if (backend.runtime === 'static') {
      const staticEntry = join(config.previewDir || join(root, 'preview'), 'static-backend.js')
      if (!existsSync(staticEntry)) {
        errors.push({
          code: 'missing_backend',
          message: 'preview/static-backend.js not found for backend.runtime "static"',
          path: 'preview/static-backend.js',
        })
      }
    } else if (!Array.isArray(backend.command) || backend.command.length === 0) {
      const adapterFile = adapterPath(root, config)
      if (!adapterFile || !existsSync(adapterFile)) {
        errors.push({
          code: 'missing_backend',
          message: `Python adapter not found (${backend.adapter || 'preview.backend'})`,
          path: adapterFile || 'preview/backend.py',
        })
      }
    }
    if (
      config.previewEntry &&
      existsSync(config.previewEntry) &&
      !errors.some((error) => error.code === 'missing_entry')
    ) {
      try {
        const result = await validatePreviewBundle({ root })
        for (const message of result.errors) {
          errors.push({ code: 'bundle_error', message })
        }
      } catch (error) {
        errors.push({
          code: 'bundle_error',
          message: String(error && error.message ? error.message : error),
        })
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings }
}
