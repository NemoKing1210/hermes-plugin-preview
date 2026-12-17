import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import * as esbuild from 'esbuild'
import { loadConfig, loadDataset } from '../project/config.mjs'
import { BROWSER_DIR, ENTRY_PATH, NODE_MODULES_DIR, PACKAGE_ROOT } from './paths.mjs'

const ALIASES = {
  '@hermes/plugin-sdk': join(BROWSER_DIR, 'sdk', 'index.js'),
  '@nemoking/hermes-plugin-preview': join(BROWSER_DIR, 'index.js'),
  '@nemoking/hermes-plugin-preview/browser': join(BROWSER_DIR, 'index.js'),
}

function ensurePreviewEntry(config) {
  if (!existsSync(config.previewEntry)) {
    throw new Error('Preview config: missing preview/preview.js')
  }
}

function createPlugin({ getConfig, getDataset, onEnd }) {
  return {
    name: 'hermes-preview-virtual',
    setup(build) {
      build.onResolve({ filter: /^hermes-preview-plugin$/ }, () => ({
        path: getConfig().previewEntry,
      }))
      build.onResolve({ filter: /^hermes-preview-config$/ }, () => ({
        path: 'hermes-preview-config',
        namespace: 'hermes-preview',
      }))
      build.onResolve({ filter: /^hermes-preview-dataset$/ }, () => ({
        path: 'hermes-preview-dataset',
        namespace: 'hermes-preview',
      }))
      build.onLoad({ filter: /^hermes-preview-config$/, namespace: 'hermes-preview' }, () => ({
        contents: `export default ${JSON.stringify(getConfig())}`,
        loader: 'js',
      }))
      build.onLoad({ filter: /^hermes-preview-dataset$/, namespace: 'hermes-preview' }, () => ({
        contents: `export default ${JSON.stringify(getDataset())}`,
        loader: 'js',
      }))
      build.onResolve(
        { filter: /^(@hermes\/plugin-sdk|@nemoking\/hermes-plugin-preview(\/browser)?)$/ },
        (args) => ({ path: ALIASES[args.path] })
      )
      if (onEnd) {
        build.onEnd((result) => {
          onEnd(result)
        })
      }
    },
  }
}

function bundleOptions({ getConfig, getDataset, outfile, staticMode, minify, onEnd }) {
  const entry = [
    `import { mountPreview } from ${JSON.stringify(ENTRY_PATH)}`,
    "import definition from 'hermes-preview-plugin'",
    "import config from 'hermes-preview-config'",
    "import dataset from 'hermes-preview-dataset'",
    '',
    'const preview = mountPreview(definition, config, dataset)',
    'export { preview }',
    '',
  ].join('\n')

  return {
    stdin: {
      contents: entry,
      resolveDir: PACKAGE_ROOT,
      sourcefile: 'hermes-preview-entry.js',
      loader: 'js',
    },
    outfile,
    bundle: true,
    write: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    jsx: 'automatic',
    charset: 'utf8',
    minify,
    define: {
      'process.env.PREVIEW_STATIC': JSON.stringify(staticMode ? 'true' : 'false'),
    },
    loader: {
      '.css': 'text',
      '.png': 'dataurl',
    },
    nodePaths: [NODE_MODULES_DIR],
    plugins: [createPlugin({ getConfig, getDataset, onEnd })],
  }
}

export async function buildPreviewBundle({ root, outfile, staticMode = false, minify = false }) {
  const config = loadConfig(root)
  ensurePreviewEntry(config)
  const dataset = loadDataset(root)
  const target = resolve(outfile)
  mkdirSync(dirname(target), { recursive: true })

  await esbuild.build(
    bundleOptions({
      getConfig: () => config,
      getDataset: () => dataset,
      outfile: target,
      staticMode,
      minify,
    })
  )

  return { config, dataset, outfile: target }
}

export async function watchPreviewBundle({
  root,
  outfile,
  staticMode = false,
  onRebuild,
  onError,
  config: initialConfig,
  dataset: initialDataset,
}) {
  let currentConfig = initialConfig ?? loadConfig(root)
  ensurePreviewEntry(currentConfig)
  let currentDataset = initialDataset ?? loadDataset(root)
  const target = resolve(outfile)
  mkdirSync(dirname(target), { recursive: true })

  let initialSettled = false
  let resolveInitial
  let rejectInitial
  let suppressErrorCallback = false
  const initial = new Promise((resolvePromise, rejectPromise) => {
    resolveInitial = resolvePromise
    rejectInitial = rejectPromise
  })

  const onEnd = (result) => {
    if (!initialSettled) {
      initialSettled = true
      if (result.errors.length > 0) {
        const messages = result.errors.map((error) => error.text).join('\n')
        rejectInitial(new Error(messages || 'Preview bundle failed'))
        return
      }
      resolveInitial(result)
      return
    }
    if (result.errors.length > 0) {
      if (!suppressErrorCallback && onError) {
        onError(result.errors.map((error) => error.text).join('\n') || 'Preview bundle failed')
      }
      return
    }
    if (onRebuild) onRebuild(result)
  }

  const context = await esbuild.context(
    bundleOptions({
      getConfig: () => currentConfig,
      getDataset: () => currentDataset,
      outfile: target,
      staticMode,
      minify: false,
      onEnd,
    })
  )
  try {
    await context.watch()
    await initial
  } catch (err) {
    await context.dispose()
    throw err
  }

  return {
    get config() {
      return currentConfig
    },
    get dataset() {
      return currentDataset
    },
    async update({ config, dataset } = {}) {
      const nextConfig = config ?? currentConfig
      const nextDataset = dataset ?? currentDataset
      ensurePreviewEntry(nextConfig)
      const previousConfig = currentConfig
      const previousDataset = currentDataset
      currentConfig = nextConfig
      currentDataset = nextDataset
      suppressErrorCallback = true
      try {
        const result = await context.rebuild()
        if (result.errors.length > 0) {
          throw new Error(
            result.errors.map((error) => error.text).join('\n') || 'Preview bundle failed'
          )
        }
        return { config: nextConfig, dataset: nextDataset }
      } catch (error) {
        currentConfig = previousConfig
        currentDataset = previousDataset
        throw error
      } finally {
        suppressErrorCallback = false
      }
    },
    dispose: () => context.dispose(),
  }
}

export async function validatePreviewBundle({ root }) {
  const config = loadConfig(root)
  ensurePreviewEntry(config)
  const dataset = loadDataset(root)
  const target = resolve(root, '.preview-data', 'doctor-preview.js')
  try {
    await esbuild.build({
      ...bundleOptions({
        getConfig: () => config,
        getDataset: () => dataset,
        outfile: target,
        staticMode: false,
        minify: false,
      }),
      write: false,
      logLevel: 'silent',
    })
    return { errors: [] }
  } catch (error) {
    const messages =
      error && Array.isArray(error.errors)
        ? error.errors.map((item) => item.text).filter(Boolean)
        : []
    return {
      errors: messages.length ? messages : [String(error && error.message ? error.message : error)],
    }
  }
}
