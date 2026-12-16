import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPreviewBundle, watchPreviewBundle } from '../../src/cli/framework/bundle.mjs'

const FRAMEWORK_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SAMPLE_PLUGIN = join(FRAMEWORK_ROOT, 'examples', 'sample-plugin')
const roots = []

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'hermes-preview-bundle-'))
  roots.push(dir)
  return dir
}

function writeFiles(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = join(root, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
}

test('buildPreviewBundle bundles the sample plugin into an ESM bundle', async () => {
  const outDir = tempDir()
  const outfile = join(outDir, 'nested', 'preview.js')

  const result = await buildPreviewBundle({ root: SAMPLE_PLUGIN, outfile })

  assert.equal(result.outfile, resolve(outfile))
  assert.equal(result.config.title, 'Sample Plugin')
  assert.deepEqual(result.dataset.scenarios.demo.items, [
    { id: 1, name: 'Alpha' },
    { id: 2, name: 'Beta' },
  ])
  assert.ok(existsSync(outfile), 'expected bundle to be written')

  const code = readFileSync(outfile, 'utf8')
  assert.match(code, /Sample Plugin/)
  assert.match(code, /"demo"/)
  assert.match(code, /\/items/)
  assert.match(code, /Alpha/)
  assert.match(code, /export\s*\{/, 'bundle should be an ESM module')
  assert.match(code, /STATIC_MODE = false/)
  assert.doesNotMatch(code, /^\s*import\s/m, 'bundle should have no unbundled imports')
  assert.doesNotMatch(code, /process\.env\.PREVIEW_STATIC/, 'PREVIEW_STATIC should be replaced')
})

test('buildPreviewBundle replaces PREVIEW_STATIC both ways', async () => {
  const outDir = tempDir()
  const outfile = join(outDir, 'preview.js')
  const result = await buildPreviewBundle({ root: SAMPLE_PLUGIN, outfile, staticMode: true })
  assert.equal(result.config.pluginId, 'sample-plugin')
  const code = readFileSync(outfile, 'utf8')
  assert.doesNotMatch(code, /process\.env\.PREVIEW_STATIC/)
  assert.match(code, /STATIC_MODE = true/)
})

test('buildPreviewBundle rejects a plugin root missing preview/preview.js', async () => {
  const root = tempDir()
  writeFiles(root, {
    'plugin.yaml': 'name: no-preview\n',
    'docs/assets/plugin-icon.png': 'png',
  })

  await assert.rejects(
    () => buildPreviewBundle({ root, outfile: join(root, 'out', 'preview.js') }),
    /Preview config: missing preview\/preview\.js/
  )
})

test('watchPreviewBundle writes the initial bundle and rebuilds on change', async () => {
  const root = tempDir()
  writeFiles(root, {
    'plugin.yaml': 'name: watch-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/preview.js': "export default { title: 'first' }\n",
  })
  const outfile = join(root, 'out', 'preview.js')

  let rebuilt
  const rebuiltPromise = new Promise((resolvePromise) => {
    rebuilt = resolvePromise
  })
  const watcher = await watchPreviewBundle({
    root,
    outfile,
    onRebuild: () => rebuilt(),
  })
  try {
    assert.match(readFileSync(outfile, 'utf8'), /first/)

    writeFileSync(join(root, 'preview', 'preview.js'), "export default { title: 'second' }\n")
    let timer
    try {
      await Promise.race([
        rebuiltPromise,
        new Promise((_, rejectPromise) => {
          timer = setTimeout(() => rejectPromise(new Error('timed out waiting for rebuild')), 5000)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
    assert.match(readFileSync(outfile, 'utf8'), /second/)
  } finally {
    await watcher.dispose()
  }
})

test('watchPreviewBundle applies updated config and dataset', async () => {
  const root = tempDir()
  writeFiles(root, {
    'plugin.yaml': 'name: update-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({ title: 'First Title' }),
    'preview/scenarios.json': JSON.stringify({
      scenarios: { demo: { items: [{ name: 'Alpha' }] } },
    }),
    'preview/preview.js': "export default { title: 'first' }\n",
  })
  const outfile = join(root, 'out', 'preview.js')
  const watcher = await watchPreviewBundle({ root, outfile })
  try {
    let code = readFileSync(outfile, 'utf8')
    assert.match(code, /First Title/)
    assert.match(code, /Alpha/)

    await watcher.update({
      config: { ...watcher.config, title: 'Second Title' },
      dataset: { scenarios: { demo: { items: [{ name: 'Omega' }] } } },
    })
    assert.equal(watcher.config.title, 'Second Title')
    code = readFileSync(outfile, 'utf8')
    assert.match(code, /Second Title/)
    assert.match(code, /Omega/)

    rmSync(join(root, 'preview', 'preview.js'))
    await assert.rejects(
      () => watcher.update({ config: watcher.config }),
      /Preview config: missing preview\/preview\.js/
    )
  } finally {
    await watcher.dispose()
  }
})
