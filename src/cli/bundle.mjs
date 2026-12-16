import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'
import { loadConfig, loadDataset } from './config.mjs'

const PACKAGE_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const BROWSER_DIR = join(PACKAGE_ROOT, 'src', 'browser')
const ENTRY_PATH = join(BROWSER_DIR, 'entry.js')

const ALIASES = {
  '@hermes/plugin-sdk': join(BROWSER_DIR, 'sdk.js'),
  '@nemoking1210/hermes-plugin-preview': join(BROWSER_DIR, 'index.js'),
  '@nemoking1210/hermes-plugin-preview/browser': join(BROWSER_DIR, 'index.js'),
}

function ensurePreviewEntry(config) {
  if (!existsSync(config.previewEntry)) {
    throw new Error('Preview config: missing preview/preview.js')
  }
}

function createPlugin({ config, dataset, onEnd }) {
  return {
    name: 'hermes-preview-virtual',
    setup(build) {
      build.onResolve({ filter: /^hermes-preview-plugin$/ }, () => ({
        path: config.previewEntry,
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
        contents: `export default ${JSON.stringify(config)}`,
        loader: 'js',
      }))
      build.onLoad({ filter: /^hermes-preview-dataset$/, namespace: 'hermes-preview' }, () => ({
        contents: `export default ${JSON.stringify(dataset)}`,
        loader: 'js',
      }))
      build.onResolve(
        { filter: /^(@hermes\/plugin-sdk|@nemoking1210\/hermes-plugin-preview(\/browser)?)$/ },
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

function bundleOptions({ config, dataset, outfile, staticMode, minify, onEnd }) {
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
    nodePaths: [join(PACKAGE_ROOT, 'node_modules')],
    plugins: [createPlugin({ config, dataset, onEnd })],
  }
}

export async function buildPreviewBundle({ root, outfile, staticMode = false, minify = false }) {
  const config = loadConfig(root)
  ensurePreviewEntry(config)
  const dataset = loadDataset(root)
  const target = resolve(outfile)
  mkdirSync(dirname(target), { recursive: true })

  await esbuild.build(bundleOptions({ config, dataset, outfile: target, staticMode, minify }))

  return { config, dataset, outfile: target }
}

export async function watchPreviewBundle({ root, outfile, staticMode = false, onRebuild }) {
  const config = loadConfig(root)
  ensurePreviewEntry(config)
  const dataset = loadDataset(root)
  const target = resolve(outfile)
  mkdirSync(dirname(target), { recursive: true })

  let initialSettled = false
  let resolveInitial
  let rejectInitial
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
    if (result.errors.length === 0 && onRebuild) onRebuild(result)
  }

  const context = await esbuild.context(
    bundleOptions({
      config,
      dataset,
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
    config,
    dataset,
    dispose: () => context.dispose(),
  }
}
