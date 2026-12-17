import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runDoctor } from '../../src/cli/project/doctor.mjs'

const FRAMEWORK_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SAMPLE_PLUGIN = join(FRAMEWORK_ROOT, 'examples', 'sample-plugin')
const BIN = join(FRAMEWORK_ROOT, 'bin', 'hermes-preview.mjs')

function tempPlugin() {
  const dir = mkdtempSync(join(tmpdir(), 'hermes-doctor-'))
  cpSync(SAMPLE_PLUGIN, dir, { recursive: true })
  return dir
}

function writeFile(root, name, content) {
  const file = join(root, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

test('doctor passes for the sample plugin', async () => {
  const result = await runDoctor({ root: SAMPLE_PLUGIN })
  assert.equal(result.ok, true)
  assert.deepEqual(result.errors, [])
  assert.ok(Array.isArray(result.warnings))
})

test('doctor reports missing entry, icon, backend and broken bundle', async () => {
  const missingEntry = tempPlugin()
  try {
    rmSync(join(missingEntry, 'preview', 'preview.js'))
    const result = await runDoctor({ root: missingEntry })
    assert.equal(result.ok, false)
    assert.ok(result.errors.some((error) => error.code === 'missing_entry'))
  } finally {
    rmSync(missingEntry, { recursive: true, force: true })
  }

  const missingIcon = tempPlugin()
  try {
    rmSync(join(missingIcon, 'docs', 'assets', 'plugin-icon.png'))
    const result = await runDoctor({ root: missingIcon })
    assert.equal(result.ok, false)
    assert.ok(result.errors.some((error) => error.code === 'missing_icon'))
  } finally {
    rmSync(missingIcon, { recursive: true, force: true })
  }

  const missingBackend = tempPlugin()
  try {
    writeFile(
      missingBackend,
      'preview/config.json',
      JSON.stringify({ backend: { runtime: 'static' } })
    )
    rmSync(join(missingBackend, 'preview', 'static-backend.js'), { force: true })
    const result = await runDoctor({ root: missingBackend })
    assert.equal(result.ok, false)
    assert.ok(result.errors.some((error) => error.code === 'missing_backend'))
  } finally {
    rmSync(missingBackend, { recursive: true, force: true })
  }

  const broken = tempPlugin()
  try {
    writeFile(broken, 'preview/preview.js', 'export default {{{')
    const result = await runDoctor({ root: broken })
    assert.equal(result.ok, false)
    assert.ok(result.errors.some((error) => error.code === 'bundle_error'))
  } finally {
    rmSync(broken, { recursive: true, force: true })
  }
})

test('CLI doctor supports text, json and exit codes', () => {
  const ok = spawnSync(process.execPath, [BIN, 'doctor', '--json'], {
    cwd: SAMPLE_PLUGIN,
    encoding: 'utf8',
  })
  assert.equal(ok.status, 0, ok.stderr)
  const parsed = JSON.parse(ok.stdout)
  assert.equal(parsed.ok, true)

  const dir = tempPlugin()
  try {
    rmSync(join(dir, 'preview', 'preview.js'))
    const failed = spawnSync(process.execPath, [BIN, 'doctor'], {
      cwd: dir,
      encoding: 'utf8',
    })
    assert.equal(failed.status, 1)
    assert.match(failed.stdout, /error: missing_entry/)
    assert.match(failed.stdout, /doctor: 1 error/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
