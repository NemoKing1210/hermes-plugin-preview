import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from '../../src/cli/args.mjs'

const BIN = fileURLToPath(new URL('../../bin/hermes-preview.mjs', import.meta.url))

test('parseArgs returns default flags for a command', () => {
  assert.deepEqual(parseArgs(['build']), {
    command: 'build',
    flags: { open: false, port: null, scenario: null },
  })
})

test('parseArgs parses dev flags', () => {
  assert.deepEqual(parseArgs(['dev', '--open', '--port', '4180', '--scenario', 'empty']), {
    command: 'dev',
    flags: { open: true, port: 4180, scenario: 'empty' },
  })
})

test('parseArgs accepts init and build commands', () => {
  assert.equal(parseArgs(['init']).command, 'init')
  assert.equal(parseArgs(['build']).command, 'build')
})

test('parseArgs parses the dev --verbose flag', () => {
  assert.deepEqual(parseArgs(['dev', '--verbose']), {
    command: 'dev',
    flags: { open: false, port: null, scenario: null, verbose: true },
  })
})

test('parseArgs parses the init --agents flag', () => {
  assert.deepEqual(parseArgs(['init', '--agents']), {
    command: 'init',
    flags: { open: false, port: null, scenario: null, agents: true },
  })
})

test('parseArgs rejects unknown commands, unknown flags and bad values', () => {
  assert.throws(() => parseArgs([]), /command/i)
  assert.throws(() => parseArgs(['nope']), /unknown command/i)
  assert.throws(() => parseArgs(['dev', '--bogus']), /unknown option/i)
  assert.throws(() => parseArgs(['dev', '--port']), /port/i)
  assert.throws(() => parseArgs(['dev', '--port', 'abc']), /port/i)
  assert.throws(() => parseArgs(['dev', '--port', '70000']), /port/i)
  assert.throws(() => parseArgs(['dev', '--scenario']), /scenario/i)
})

test('CLI --help exits 0 and lists commands', () => {
  const result = spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  assert.match(result.stdout, /\bdev\b/)
  assert.match(result.stdout, /\bbuild\b/)
  assert.match(result.stdout, /\binit\b/)
  assert.match(result.stdout, /--agents/)
})

test('CLI errors on an unknown subcommand', () => {
  const result = spawnSync(process.execPath, [BIN, 'nope'], { encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /hermes-preview:/)
})

test('parseArgs parses new dev, build and doctor flags per command', () => {
  assert.deepEqual(
    parseArgs([
      'dev',
      '--host',
      '0.0.0.0',
      '--locale',
      'ru',
      '--state',
      'loading-app',
      '--no-watch',
    ]),
    {
      command: 'dev',
      flags: {
        open: false,
        port: null,
        scenario: null,
        host: '0.0.0.0',
        locale: 'ru',
        state: 'loading-app',
        watch: false,
      },
    }
  )
  assert.deepEqual(parseArgs(['build', '--out', 'out']), {
    command: 'build',
    flags: { open: false, port: null, scenario: null, out: 'out' },
  })
  assert.deepEqual(parseArgs(['doctor', '--json']), {
    command: 'doctor',
    flags: { open: false, port: null, scenario: null, json: true },
  })
  assert.throws(() => parseArgs(['dev', '--out', 'x']), /unknown option.*--out/i)
  assert.throws(() => parseArgs(['build', '--open']), /unknown option.*--open/i)
  assert.throws(() => parseArgs(['dev', '--host']), /host/i)
})

test('CLI help lists doctor and new flags', () => {
  const result = spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8' })
  assert.equal(result.status, 0)
  for (const token of ['doctor', '--host', '--no-watch', '--out', '--json']) {
    assert.ok(result.stdout.includes(token), `help should mention ${token}`)
  }
})
