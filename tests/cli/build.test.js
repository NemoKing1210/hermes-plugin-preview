import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPreview } from '../../src/cli/commands/build.mjs'

const FRAMEWORK_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SAMPLE_PLUGIN = join(FRAMEWORK_ROOT, 'examples', 'sample-plugin')
const BIN = join(FRAMEWORK_ROOT, 'bin', 'hermes-preview.mjs')
const roots = []

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'hermes-preview-build-'))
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

test('buildPreview writes a self-contained static preview for the sample plugin', async () => {
  const outDir = tempDir()
  writeFileSync(join(outDir, 'stale.txt'), 'old output')

  const result = await buildPreview({ root: SAMPLE_PLUGIN, outDir })

  assert.equal(result.outDir, resolve(outDir))
  const expected = [
    'preview.js',
    'preview.css',
    'shell.css',
    'codicon.css',
    'codicon.ttf',
    'index.html',
    'plugin-icon.png',
    '.nojekyll',
  ]
  for (const file of expected) {
    assert.ok(result.files.includes(file), `expected files to include ${file}`)
    assert.ok(existsSync(join(outDir, file)), `expected ${file} to be written`)
  }
  assert.equal(existsSync(join(outDir, 'stale.txt')), false, 'outDir should be cleaned')

  const html = readFileSync(join(outDir, 'index.html'), 'utf8')
  assert.match(html, /<title>Sample Plugin · Preview sandbox<\/title>/)
  assert.match(html, /href="\.\/codicon\.css"/)
  assert.match(html, /href="\.\/preview\.css"/)
  assert.match(html, /href="\.\/shell\.css"/)
  assert.match(html, /src="\.\/preview\.js"/)
  assert.match(html, /href="\.\/plugin-icon\.png"/)
  assert.doesNotMatch(html, /http:\/\/localhost/)
  assert.doesNotMatch(html, /https?:\/\//)
  assert.doesNotMatch(html, /(?:href|src)="\/(?!\/)/, 'asset URLs must be relative')

  assert.match(readFileSync(join(outDir, 'preview.css'), 'utf8'), /--theme-primary/)
  assert.match(readFileSync(join(outDir, 'shell.css'), 'utf8'), /--pv-chrome-height/)
  assert.match(readFileSync(join(outDir, 'codicon.css'), 'utf8'), /codicon/)

  const code = readFileSync(join(outDir, 'preview.js'), 'utf8')
  assert.match(code, /Sample Plugin/)
  assert.match(code, /Alpha/)
  assert.match(code, /items\.json/)
  assert.doesNotMatch(code, /^\s*import\s/m, 'bundle should have no unbundled imports')
  const lines = code.split('\n')
  assert.ok(lines.length < 3000, 'expected static preview bundle to be minified-ish')
  assert.ok(
    lines.some((line) => line.length > 10000),
    'expected minified code without line breaks'
  )
})

test('buildPreview copies the configured plugin icon basename', async () => {
  const root = tempDir()
  const outDir = tempDir()
  writeFiles(root, {
    'plugin.yaml': 'name: custom-icon\n',
    'preview/config.json': JSON.stringify({
      icon: './my-icon.png',
      iconFile: 'assets/real-icon.png',
    }),
    'preview/preview.js': "export default { title: 'custom' }\n",
    'assets/real-icon.png': 'png',
  })

  const result = await buildPreview({ root, outDir })

  assert.ok(existsSync(join(outDir, 'my-icon.png')))
  assert.equal(existsSync(join(outDir, 'real-icon.png')), false)
  assert.ok(result.files.includes('my-icon.png'))
  assert.match(readFileSync(join(outDir, 'index.html'), 'utf8'), /href="\.\/my-icon\.png"/)
})

test('CLI build writes the static preview and logs the output directory', () => {
  const root = tempDir()
  cpSync(SAMPLE_PLUGIN, root, {
    recursive: true,
    filter: (source) => !source.includes('__pycache__'),
  })

  const result = spawnSync(process.execPath, [BIN, 'build'], {
    cwd: root,
    encoding: 'utf8',
  })

  assert.equal(result.status, 0, result.stderr)
  const outDir = join(root, 'dist', 'preview')
  assert.match(result.stdout, /\[preview:build\] static preview built in /)
  assert.ok(result.stdout.includes(outDir))
  assert.ok(existsSync(join(outDir, 'index.html')))
})

test('CLI build honors --out relative to the plugin root', () => {
  const out = join('relative-out')
  const target = join(SAMPLE_PLUGIN, out)
  try {
    const result = spawnSync(process.execPath, [BIN, 'build', '--out', out], {
      cwd: SAMPLE_PLUGIN,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr)
    assert.ok(existsSync(join(target, 'index.html')))
  } finally {
    rmSync(target, { recursive: true, force: true })
  }
})

test('CLI build rejects flags from other commands', () => {
  const result = spawnSync(process.execPath, [BIN, 'build', '--open'], {
    cwd: SAMPLE_PLUGIN,
    encoding: 'utf8',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /unknown option/i)
})
