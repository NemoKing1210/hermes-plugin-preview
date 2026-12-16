import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const CONFIG_SCHEMA = JSON.parse(
  readFileSync(new URL('../../schemas/config.schema.json', import.meta.url), 'utf8')
)
const SCENARIOS_SCHEMA = JSON.parse(
  readFileSync(new URL('../../schemas/scenarios.schema.json', import.meta.url), 'utf8')
)
const SAMPLE_CONFIG = JSON.parse(
  readFileSync(new URL('../../examples/sample-plugin/preview/config.json', import.meta.url), 'utf8')
)
const SAMPLE_SCENARIOS = JSON.parse(
  readFileSync(
    new URL('../../examples/sample-plugin/preview/scenarios.json', import.meta.url),
    'utf8'
  )
)

test('config schema describes all preview config fields', () => {
  assert.match(CONFIG_SCHEMA.$schema, /json-schema\.org\/draft-07/)
  assert.equal(CONFIG_SCHEMA.type, 'object')
  assert.equal(CONFIG_SCHEMA.additionalProperties, false)
  for (const field of [
    '$schema',
    'title',
    'subtitle',
    'icon',
    'iconFile',
    'apiBase',
    'storageKey',
    'backend',
  ]) {
    assert.ok(CONFIG_SCHEMA.properties[field], `config schema missing ${field}`)
  }
  assert.equal(CONFIG_SCHEMA.properties.backend.properties.adapter.type, 'string')
  assert.equal(CONFIG_SCHEMA.properties.backend.properties.command.oneOf.length, 2)
  for (const key of Object.keys(SAMPLE_CONFIG)) {
    assert.ok(CONFIG_SCHEMA.properties[key], `sample config key ${key} is not in schema`)
  }
})

test('scenarios schema requires a scenarios object', () => {
  assert.match(SCENARIOS_SCHEMA.$schema, /json-schema\.org\/draft-07/)
  assert.equal(SCENARIOS_SCHEMA.type, 'object')
  assert.deepEqual(SCENARIOS_SCHEMA.required, ['scenarios'])
  assert.equal(SCENARIOS_SCHEMA.properties.scenarios.type, 'object')
  assert.ok(SAMPLE_SCENARIOS.scenarios.demo)
  assert.ok(SAMPLE_SCENARIOS.scenarios.empty)
})

test('scenarios schema allows plugin-specific top-level dataset fields', () => {
  assert.equal(SCENARIOS_SCHEMA.additionalProperties, true)
  const dataset = {
    scenarios: SAMPLE_SCENARIOS.scenarios,
    account: { currency: 'USD' },
    rates: { USD: 1 },
    games: [{ id: 1, title: 'Demo' }],
  }
  for (const key of ['account', 'rates', 'games']) {
    assert.ok(key in dataset)
  }
})
