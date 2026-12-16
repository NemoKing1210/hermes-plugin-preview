import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
const dts = readFileSync(new URL('../../types/index.d.ts', import.meta.url), 'utf8')
const tsconfig = JSON.parse(readFileSync(new URL('../../tsconfig.json', import.meta.url), 'utf8'))

test('package declares TypeScript declarations for root and browser exports', () => {
  assert.equal(pkg.types, './types/index.d.ts')
  assert.equal(pkg.exports['.'].types, './types/index.d.ts')
  assert.equal(pkg.exports['./browser'].types, './types/index.d.ts')
})

test('declarations cover the public browser API', () => {
  for (const name of [
    'definePreview',
    'DEFAULT_LOCALES',
    'defineStaticBackend',
    'PreviewApiError',
    'createStaticEngine',
    'reply',
    'configureSdk',
    'Codicon',
    'icons',
    'translate',
  ]) {
    assert.match(dts, new RegExp(`export (?:function|const|class) ${name}\\b`), `missing ${name}`)
  }
})

test('typecheck config includes declarations and usage fixture', () => {
  assert.equal(tsconfig.compilerOptions.noEmit, true)
  assert.ok(tsconfig.include.includes('types/index.d.ts'))
  assert.ok(tsconfig.include.some((pattern) => pattern.startsWith('tests/types/')))
})
