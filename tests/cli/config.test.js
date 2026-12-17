import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { loadConfig, loadDataset } from '../../src/cli/project/config.mjs'

const roots = []

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hermes-preview-config-'))
  roots.push(root)
  return root
}

function writeFiles(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = join(root, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
}

function expectsConfigError(fn, pattern) {
  assert.throws(fn, (err) => {
    assert.ok(err instanceof Error, 'expected an Error instance')
    assert.ok(
      err.message.startsWith('Preview config:'),
      `expected message to start with "Preview config:", got "${err.message}"`
    )
    assert.match(err.message, pattern)
    return true
  })
}

test('loadConfig derives defaults from plugin.yaml and docs icon', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'name: demo-plugin\nversion: 1.2.3\n',
    'docs/assets/plugin-icon.png': 'png',
  })

  const config = loadConfig(dir)
  const root = resolve(dir)

  assert.deepEqual(config, {
    root,
    pluginId: 'demo-plugin',
    title: 'demo-plugin',
    subtitle: 'Preview sandbox',
    icon: './plugin-icon.png',
    iconFile: join(root, 'docs', 'assets', 'plugin-icon.png'),
    apiBase: '/api/plugins/demo-plugin',
    storageKey: 'demo-plugin-preview',
    backend: { adapter: 'preview.backend', command: null, runtime: 'python' },
    simulation: { delayMs: 0, rules: [] },
    defaults: {},
    features: {},
    theme: {},
    viewports: {},
    pseudoLocale: false,
    previewDir: join(root, 'preview'),
    previewEntry: join(root, 'preview', 'preview.js'),
  })
})

test('loadConfig parses top-level quoted plugin.yaml scalars only', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': [
      '# plugin manifest',
      'version: "1.0.0"',
      "name: 'quoted-plugin' # trailing comment",
      'metadata:',
      '  name: nested-plugin',
      '',
    ].join('\n'),
    'docs/assets/plugin-icon.png': 'png',
  })

  const config = loadConfig(dir)
  assert.equal(config.pluginId, 'quoted-plugin')
  assert.equal(config.title, 'quoted-plugin')
})

test('loadConfig falls back to package.json name and desktop icon', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'version: 1.0.0\nmetadata:\n  name: nested-plugin\n',
    'package.json': JSON.stringify({ name: 'from-package' }),
    'desktop/assets/plugin-icon.png': 'png',
  })

  const config = loadConfig(dir)
  const root = resolve(dir)

  assert.equal(config.pluginId, 'from-package')
  assert.equal(config.title, 'from-package')
  assert.equal(config.apiBase, '/api/plugins/from-package')
  assert.equal(config.storageKey, 'from-package-preview')
  assert.equal(config.iconFile, join(root, 'desktop', 'assets', 'plugin-icon.png'))
  assert.equal(config.icon, './plugin-icon.png')
})

test('loadConfig applies explicit preview/config.json overrides', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'name: demo-plugin\n',
    'assets/custom-logo.png': 'png',
    'preview/config.json': JSON.stringify({
      title: 'Custom Title',
      subtitle: 'Custom subtitle',
      icon: './custom-icon.png',
      iconFile: 'assets/custom-logo.png',
      apiBase: '/custom/api',
      storageKey: 'custom-storage',
      backend: {
        adapter: 'custom.backend',
        command: ['node', 'server.mjs', '--flag'],
      },
    }),
  })

  const config = loadConfig(dir)
  const root = resolve(dir)

  assert.equal(config.root, root)
  assert.equal(config.pluginId, 'demo-plugin')
  assert.equal(config.title, 'Custom Title')
  assert.equal(config.subtitle, 'Custom subtitle')
  assert.equal(config.icon, './custom-icon.png')
  assert.equal(config.iconFile, join(root, 'assets', 'custom-logo.png'))
  assert.equal(config.apiBase, '/custom/api')
  assert.equal(config.storageKey, 'custom-storage')
  assert.deepEqual(config.backend, {
    adapter: 'custom.backend',
    command: ['node', 'server.mjs', '--flag'],
    runtime: 'python',
  })
  assert.equal(config.previewDir, join(root, 'preview'))
  assert.equal(config.previewEntry, join(root, 'preview', 'preview.js'))
})

test('loadConfig normalizes apiBase trailing slashes', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({ apiBase: '/api/plugins/demo/' }),
  })
  assert.equal(loadConfig(dir).apiBase, '/api/plugins/demo')

  writeFiles(dir, {
    'preview/config.json': JSON.stringify({ apiBase: '/api/plugins/demo///' }),
  })
  assert.equal(loadConfig(dir).apiBase, '/api/plugins/demo')

  writeFiles(dir, { 'preview/config.json': JSON.stringify({ apiBase: '/' }) })
  assert.equal(loadConfig(dir).apiBase, '/')
})

test('loadConfig rejects missing plugin name everywhere', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'version: 1.0.0\nmetadata:\n  name: nested-plugin\n',
    'package.json': JSON.stringify({ version: '1.0.0' }),
  })

  expectsConfigError(() => loadConfig(dir), /plugin name/)
})

test('loadConfig rejects an explicit missing icon file', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({ iconFile: 'missing/icon.png' }),
  })

  expectsConfigError(() => loadConfig(dir), /icon file not found/)
})

test('loadConfig rejects missing default icon files', () => {
  const dir = tempRoot()
  writeFiles(dir, { 'plugin.yaml': 'name: demo-plugin\n' })

  expectsConfigError(() => loadConfig(dir), /icon file not found/)
})

test('loadConfig rejects invalid preview/config.json', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': '{ not json',
  })

  expectsConfigError(() => loadConfig(dir), /invalid preview\/config\.json/)
})

test('loadConfig rejects invalid backend.command values', () => {
  const dir = tempRoot()
  writeFiles(dir, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
  })

  for (const command of [[], 'node server.js', ['node', 42], ['node', '']]) {
    writeFiles(dir, {
      'preview/config.json': JSON.stringify({ backend: { command } }),
    })
    expectsConfigError(() => loadConfig(dir), /backend\.command/)
  }
})

test('loadDataset returns empty scenarios when file is missing', () => {
  const dir = tempRoot()
  assert.deepEqual(loadDataset(dir), { scenarios: {} })
})

test('loadDataset returns parsed preview/scenarios.json', () => {
  const dir = tempRoot()
  const dataset = {
    scenarios: {
      demo: { label: 'Demo', description: 'Sample data' },
      empty: { label: 'Empty', description: 'No records' },
    },
  }
  writeFiles(dir, {
    'preview/scenarios.json': JSON.stringify(dataset),
  })

  assert.deepEqual(loadDataset(dir), dataset)
})

test('loadDataset preserves plugin-specific top-level fields', () => {
  const dir = tempRoot()
  const dataset = {
    scenarios: {
      demo: { items: [{ id: 1, name: 'Alpha' }] },
    },
    account: { currency: 'USD' },
    rates: { USD: 1 },
    games: [{ id: 1, title: 'Demo' }],
  }
  writeFiles(dir, {
    'preview/scenarios.json': JSON.stringify(dataset),
  })

  assert.deepEqual(loadDataset(dir), dataset)
})

test('loadDataset rejects invalid JSON', () => {
  const dir = tempRoot()
  writeFiles(dir, { 'preview/scenarios.json': '{ nope' })

  expectsConfigError(() => loadDataset(dir), /invalid preview\/scenarios\.json/)
})

test('loadDataset rejects missing or invalid scenarios object', () => {
  const dir = tempRoot()

  for (const content of [
    JSON.stringify({}),
    JSON.stringify({ scenarios: null }),
    JSON.stringify({ scenarios: [] }),
    JSON.stringify({ scenarios: 'demo' }),
    JSON.stringify([]),
  ]) {
    writeFiles(dir, { 'preview/scenarios.json': content })
    expectsConfigError(() => loadDataset(dir), /invalid preview\/scenarios\.json/)
  }
})

test('loadConfig validates and preserves simulation rules', () => {
  const root = tempRoot()
  writeFiles(root, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({
      simulation: {
        delayMs: 25,
        rules: [{ path: '/overview', method: 'GET', delayMs: 100, status: 503, code: 'offline' }],
      },
    }),
  })
  const config = loadConfig(root)
  assert.equal(config.simulation.delayMs, 25)
  assert.equal(config.simulation.rules[0].path, '/overview')
  assert.equal(config.simulation.rules[0].method, 'GET')
  assert.equal(config.simulation.rules[0].status, 503)

  const bad = tempRoot()
  writeFiles(bad, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({ simulation: { delayMs: -5 } }),
  })
  expectsConfigError(() => loadConfig(bad), /simulation/i)
})

test('loadConfig validates shell configuration fields', () => {
  const validRoot = tempRoot()
  writeFiles(validRoot, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({
      defaults: { theme: 'dark', width: 720, accent: 'purple', locale: 'ru' },
      features: { zoom: false, scenarioReset: false },
      theme: {
        light: { '--theme-primary': '#f00' },
        dark: { '--theme-primary': '#0ff' },
        accents: [
          { id: 'brand', label: 'Brand', color: '#123456', light: '#123456', dark: '#abcdef' },
        ],
      },
      viewports: { widths: [{ id: 'phone', label: 'Phone', value: 390 }] },
      pseudoLocale: true,
    }),
  })
  const config = loadConfig(validRoot)
  assert.equal(config.defaults.theme, 'dark')
  assert.equal(config.defaults.width, 720)
  assert.equal(config.features.zoom, false)
  assert.equal(config.theme.accents[0].id, 'brand')
  assert.equal(config.viewports.widths[0].value, 390)
  assert.equal(config.pseudoLocale, true)

  const invalid = [
    { defaults: [] },
    { defaults: { unknown: 1 } },
    { defaults: { frame: 'yes' } },
    { features: [] },
    { features: { zoom: 'no' } },
    { features: { bogus: true } },
    { theme: [] },
    { theme: { light: { a: 1 } } },
    { theme: { accents: 'x' } },
    { viewports: { widths: [{ id: 'x', value: -1 }] } },
    { pseudoLocale: 'yes' },
  ]
  for (const shell of invalid) {
    const root = tempRoot()
    writeFiles(root, {
      'plugin.yaml': 'name: demo-plugin\n',
      'docs/assets/plugin-icon.png': 'png',
      'preview/config.json': JSON.stringify(shell),
    })
    expectsConfigError(() => loadConfig(root), /Preview config:/)
  }
})

test('loadConfig validates backend runtime', () => {
  const valid = tempRoot()
  writeFiles(valid, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({ backend: { runtime: 'static' } }),
  })
  assert.equal(loadConfig(valid).backend.runtime, 'static')

  const invalid = tempRoot()
  writeFiles(invalid, {
    'plugin.yaml': 'name: demo-plugin\n',
    'docs/assets/plugin-icon.png': 'png',
    'preview/config.json': JSON.stringify({ backend: { runtime: 'nope' } }),
  })
  expectsConfigError(() => loadConfig(invalid), /runtime/i)
})
