import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
const binPath = fileURLToPath(new URL('../../bin/hermes-preview.mjs', import.meta.url))

function runNpmPack() {
  if (process.platform === 'win32') {
    if (process.env.npm_execpath) {
      return execFileSync(
        process.execPath,
        [process.env.npm_execpath, 'pack', '--dry-run', '--json'],
        { cwd: repoRoot, encoding: 'utf8' }
      )
    }
    return execFileSync('npm', ['pack', '--dry-run', '--json'], {
      cwd: repoRoot,
      encoding: 'utf8',
      shell: true,
    })
  }
  return execFileSync('npm', ['pack', '--dry-run', '--json'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
}

function packedFiles() {
  const output = runNpmPack()
  const parsed = JSON.parse(output)
  assert.ok(Array.isArray(parsed) && parsed.length > 0, 'npm pack should report one package')
  return parsed[0].files.map((entry) => entry.path)
}

test('package.json declares the expected metadata', () => {
  assert.equal(pkg.name, '@nemoking/hermes-plugin-preview')
  assert.equal(pkg.version, '0.2.0')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'NemoKing1210 (https://github.com/NemoKing1210)')
  assert.equal(pkg.publishConfig?.access, 'public')
})

test('package.json wires the bin and exports to the expected files', () => {
  assert.equal(pkg.bin?.['hermes-preview'], 'bin/hermes-preview.mjs')
  assert.equal(pkg.types, './types/index.d.ts')
  assert.equal(pkg.exports?.['.']?.types, './types/index.d.ts')
  assert.equal(pkg.exports?.['.']?.default, './src/browser/index.js')
  assert.equal(pkg.exports?.['./browser']?.types, './types/index.d.ts')
  assert.equal(pkg.exports?.['./browser']?.default, './src/browser/index.js')
})

test('package.json publishes the expected files', () => {
  for (const entry of [
    'bin',
    'src',
    'docs',
    'skills',
    'types',
    'schemas',
    'README.md',
    'LICENSE',
  ]) {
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
  for (const name of ['test', 'test:python', 'lint', 'format', 'format:check', 'typecheck']) {
    assert.equal(typeof pkg.scripts?.[name], 'string', `missing script ${name}`)
  }
  assert.equal(pkg.scripts.test, 'node scripts/test-js.mjs')
  assert.equal(pkg.scripts['test:python'], 'python -m pytest -q tests/python')
  assert.equal(pkg.scripts.typecheck, 'tsc --noEmit -p tsconfig.json')
})

test('README documents installation, CLI commands and the plugin contract', () => {
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8')
  for (const needle of [
    '@nemoking/hermes-plugin-preview',
    'hermes-preview dev',
    'hermes-preview build',
    'hermes-preview init',
    'definePreview',
    'defineStaticBackend',
    'backend.command',
    'preview/scenarios.json',
  ]) {
    assert.ok(readme.includes(needle), `README should document ${needle}`)
  }
})

test('CHANGELOG records the 0.2.0, 0.1.1 and 0.1.0 releases', () => {
  const changelog = readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8')
  assert.ok(changelog.includes('## [0.2.0] - 2026-12-16'))
  assert.ok(changelog.includes('## [0.1.1] - 2026-12-16'))
  assert.ok(changelog.includes('## [0.1.0] - 2026-12-16'))
})

test('CI workflow covers Node 20 and Python 3.11 gates', () => {
  const ci = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')
  assert.match(ci, /node-version:\s*\[[^\]]*["']?20["']?/)
  assert.match(ci, /python-version:\s*\[[^\]]*["']?3\.11["']?/)
  assert.match(ci, /npm test/)
  assert.match(ci, /test:python/)
  assert.match(ci, /typecheck/)
})

test('Pages workflow builds and deploys the sample plugin static preview', () => {
  const pages = readFileSync(new URL('../../.github/workflows/pages.yml', import.meta.url), 'utf8')
  assert.match(pages, /actions\/configure-pages@/)
  assert.match(pages, /actions\/upload-pages-artifact@/)
  assert.match(pages, /path:\s*examples\/sample-plugin\/dist\/preview/)
  assert.match(pages, /actions\/deploy-pages@/)
  assert.match(pages, /npm run build:demo/)
  assert.equal(
    pkg.scripts?.['build:demo'],
    'cd examples/sample-plugin && node ../../bin/hermes-preview.mjs build'
  )
})

test('npm pack ships runtime files and excludes tests, examples and caches', () => {
  const files = packedFiles()
  for (const required of [
    'src/python/hermes_preview/__main__.py',
    'bin/hermes-preview.mjs',
    'src/browser/shell/shell.js',
    'skills/hermes-plugin-preview/SKILL.md',
    'skills/hermes-plugin-preview/references/setup.md',
    'types/index.d.ts',
    'schemas/config.schema.json',
    'schemas/scenarios.schema.json',
  ]) {
    assert.ok(files.includes(required), `packed tarball should include ${required}`)
  }
  assert.ok(
    !files.some((file) => file.startsWith('tests/')),
    'packed tarball must not include tests'
  )
  assert.ok(
    !files.some((file) => file.startsWith('examples/')),
    'packed tarball must not include examples'
  )
  assert.ok(
    !files.some((file) => file.includes('__pycache__') || file.endsWith('.pyc')),
    'packed tarball must not include Python bytecode caches'
  )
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
