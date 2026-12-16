import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'
import { initPreview } from '../../src/cli/commands/init.mjs'

const FRAMEWORK_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const BIN = join(FRAMEWORK_ROOT, 'bin', 'hermes-preview.mjs')
const EXPECTED_FILES = [
  'preview/config.json',
  'preview/preview.js',
  'preview/static-backend.js',
  'preview/backend.py',
]
const EXPECTED_AGENT_FILES = [
  '.claude/skills/hermes-plugin-preview/SKILL.md',
  '.claude/skills/hermes-plugin-preview/references/setup.md',
  '.claude/skills/hermes-plugin-preview/references/configuration.md',
  '.claude/skills/hermes-plugin-preview/references/adapters.md',
  '.claude/skills/hermes-plugin-preview/references/troubleshooting.md',
  '.cursor/rules/hermes-plugin-preview.mdc',
  '.github/instructions/hermes-plugin-preview.instructions.md',
]
const roots = []

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'hermes-preview-init-'))
  roots.push(dir)
  return dir
}

function writePlugin(root) {
  writeFileSync(join(root, 'plugin.yaml'), 'name: sample-plugin\nversion: 0.1.0\n')
  const icon = join(root, 'docs', 'assets', 'plugin-icon.png')
  mkdirSync(dirname(icon), { recursive: true })
  writeFileSync(icon, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
}

test('initPreview scaffolds the four preview files into an empty plugin', () => {
  const root = tempDir()
  writePlugin(root)

  const result = initPreview({ root })

  assert.deepEqual([...result.created].sort(), [...EXPECTED_FILES].sort())
  assert.deepEqual(result.skipped, [])
  for (const file of EXPECTED_FILES) {
    assert.ok(existsSync(join(root, file)), `expected ${file} to be created`)
  }

  const config = JSON.parse(readFileSync(join(root, 'preview/config.json'), 'utf8'))
  assert.equal(typeof config.title, 'string')
  assert.ok(config.title.length > 0)
  assert.equal(config.subtitle, 'Preview sandbox')
  assert.equal(
    config.$schema,
    '../node_modules/@nemoking1210/hermes-plugin-preview/schemas/config.schema.json'
  )

  const previewCode = readFileSync(join(root, 'preview/preview.js'), 'utf8')
  assert.match(previewCode, /from '@nemoking1210\/hermes-plugin-preview'/)
  assert.match(previewCode, /\bdefinePreview\b/)
  assert.doesNotThrow(() => transformSync(previewCode, { loader: 'js' }))

  const staticCode = readFileSync(join(root, 'preview/static-backend.js'), 'utf8')
  assert.match(staticCode, /\bdefineStaticBackend\b/)
  assert.match(
    staticCode,
    /import \{[^}]*defineStaticBackend[^}]*\} from '@nemoking1210\/hermes-plugin-preview'/
  )
  assert.doesNotThrow(() => transformSync(staticCode, { loader: 'js' }))

  const pythonPath = join(root, 'preview/backend.py')
  const pythonCode = readFileSync(pythonPath, 'utf8')
  assert.match(pythonCode, /def create_backend\b/)
  const compiled = spawnSync('python', ['-m', 'py_compile', pythonPath], { encoding: 'utf8' })
  assert.equal(compiled.status, 0, compiled.stderr)
})

test('initPreview never overwrites existing files', () => {
  const root = tempDir()
  writePlugin(root)

  const first = initPreview({ root })
  assert.deepEqual([...first.created].sort(), [...EXPECTED_FILES].sort())

  for (const file of EXPECTED_FILES) {
    writeFileSync(join(root, file), readFileSync(join(root, file), 'utf8') + '\nSENTINEL\n')
  }

  const second = initPreview({ root })
  assert.deepEqual(second.created, [])
  assert.deepEqual([...second.skipped].sort(), [...EXPECTED_FILES].sort())
  for (const file of EXPECTED_FILES) {
    assert.match(readFileSync(join(root, file), 'utf8'), /SENTINEL/)
  }
})

test('initPreview only creates missing files in a partially scaffolded plugin', () => {
  const root = tempDir()
  writePlugin(root)
  mkdirSync(join(root, 'preview'), { recursive: true })
  writeFileSync(join(root, 'preview/config.json'), '{"title":"Custom"}\n')

  const result = initPreview({ root })

  assert.deepEqual([...result.skipped], ['preview/config.json'])
  assert.deepEqual(
    [...result.created].sort(),
    EXPECTED_FILES.filter((file) => file !== 'preview/config.json').sort()
  )
  assert.equal(readFileSync(join(root, 'preview/config.json'), 'utf8'), '{"title":"Custom"}\n')
})

test('CLI init logs created and skipped files', () => {
  const root = tempDir()
  writePlugin(root)

  const first = spawnSync(process.execPath, [BIN, 'init'], { cwd: root, encoding: 'utf8' })
  assert.equal(first.status, 0, first.stderr)
  for (const file of EXPECTED_FILES) {
    assert.match(first.stdout, new RegExp(`\\[preview:init\\] created ${file}`))
  }

  const second = spawnSync(process.execPath, [BIN, 'init'], { cwd: root, encoding: 'utf8' })
  assert.equal(second.status, 0, second.stderr)
  assert.match(second.stdout, /\[preview:init\] skipped preview\/config\.json/)
  assert.doesNotMatch(second.stdout, /created/)
})

test('initPreview does not scaffold agent guidance by default', () => {
  const root = tempDir()
  writePlugin(root)

  const result = initPreview({ root })

  assert.ok(result.created.every((file) => !file.startsWith('.')))
  assert.equal(existsSync(join(root, '.claude')), false)
  assert.equal(existsSync(join(root, '.cursor')), false)
  assert.equal(existsSync(join(root, '.github')), false)
})

test('initPreview with agents scaffolds the skill and editor rules', () => {
  const root = tempDir()
  writePlugin(root)

  const result = initPreview({ root, agents: true })

  assert.deepEqual([...result.created].sort(), [...EXPECTED_FILES, ...EXPECTED_AGENT_FILES].sort())
  const skill = readFileSync(join(root, EXPECTED_AGENT_FILES[0]), 'utf8')
  assert.match(skill, /^---\nname: hermes-plugin-preview\n/)
  assert.match(skill, /references\/setup\.md/)
  assert.match(skill, /\bdefinePreview\b/)
  const cursor = readFileSync(join(root, '.cursor/rules/hermes-plugin-preview.mdc'), 'utf8')
  assert.match(cursor, /^---\n/)
  assert.match(cursor, /\.claude\/skills\/hermes-plugin-preview\/SKILL\.md/)
  const copilot = readFileSync(
    join(root, '.github/instructions/hermes-plugin-preview.instructions.md'),
    'utf8'
  )
  assert.match(copilot, /^---\napplyTo:/)
  assert.match(copilot, /\.claude\/skills\/hermes-plugin-preview\/SKILL\.md/)
})

test('initPreview with agents never overwrites existing agent files', () => {
  const root = tempDir()
  writePlugin(root)
  const cursorPath = join(root, '.cursor/rules/hermes-plugin-preview.mdc')
  mkdirSync(dirname(cursorPath), { recursive: true })
  writeFileSync(cursorPath, 'CUSTOM RULE\n')

  const first = initPreview({ root, agents: true })
  assert.ok(first.skipped.includes('.cursor/rules/hermes-plugin-preview.mdc'))
  assert.equal(readFileSync(cursorPath, 'utf8'), 'CUSTOM RULE\n')

  const second = initPreview({ root, agents: true })
  assert.deepEqual(second.created, [])
  assert.ok(second.skipped.includes(EXPECTED_AGENT_FILES[0]))
  assert.equal(readFileSync(cursorPath, 'utf8'), 'CUSTOM RULE\n')
})

test('CLI init --agents logs agent guidance files', () => {
  const root = tempDir()
  writePlugin(root)

  const result = spawnSync(process.execPath, [BIN, 'init', '--agents'], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(
    result.stdout,
    /\[preview:init\] created \.claude\/skills\/hermes-plugin-preview\/SKILL\.md/
  )
  assert.match(
    result.stdout,
    /\[preview:init\] created \.cursor\/rules\/hermes-plugin-preview\.mdc/
  )
})
