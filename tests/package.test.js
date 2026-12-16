import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const binPath = fileURLToPath(new URL('../bin/hermes-preview.mjs', import.meta.url))

test('package.json declares the expected metadata', () => {
  assert.equal(pkg.name, '@nemoking1210/hermes-plugin-preview')
  assert.equal(pkg.version, '0.1.0')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'NemoKing1210 (https://github.com/NemoKing1210)')
  assert.equal(pkg.publishConfig?.access, 'public')
})

test('package.json wires the bin and exports to the expected files', () => {
  assert.equal(pkg.bin?.['hermes-preview'], './bin/hermes-preview.mjs')
  assert.equal(pkg.exports?.['.'], './src/browser/index.js')
  assert.equal(pkg.exports?.['./browser'], './src/browser/index.js')
})

test('package.json publishes the expected files', () => {
  for (const entry of ['bin', 'src', 'README.md', 'LICENSE']) {
    assert.ok(pkg.files?.includes(entry), `files should include ${entry}`)
  }
})

test('package.json declares runtime, peer and dev dependencies', () => {
  assert.ok(pkg.dependencies?.['@vscode/codicons'], 'missing @vscode/codicons dependency')
  assert.ok(pkg.dependencies?.esbuild, 'missing esbuild dependency')
  assert.ok(pkg.peerDependencies?.react, 'missing react peer dependency')
  assert.ok(pkg.peerDependencies?.['react-dom'], 'missing react-dom peer dependency')
  assert.equal(pkg.devDependencies?.react, '^19.2.7')
  assert.equal(pkg.devDependencies?.['react-dom'], '^19.2.7')
  assert.equal(pkg.devDependencies?.eslint, '^9.12.0')
})

test('package.json defines the expected scripts', () => {
  for (const name of ['test', 'test:python', 'lint', 'format', 'format:check']) {
    assert.equal(typeof pkg.scripts?.[name], 'string', `missing script ${name}`)
  }
  assert.equal(pkg.scripts.test, 'node scripts/test-js.mjs')
  assert.equal(pkg.scripts['test:python'], 'python -m pytest -q tests/python')
})

test('bin/hermes-preview.mjs prints help and exits 0 for --help and no args', () => {
  for (const args of [['--help'], []]) {
    const result = spawnSync(process.execPath, [binPath, ...args], { encoding: 'utf8' })
    assert.equal(result.status, 0)
    const output = `${result.stdout}${result.stderr}`.toLowerCase()
    for (const command of ['dev', 'build', 'init']) {
      assert.match(output, new RegExp(`\\b${command}\\b`))
    }
  }
})
