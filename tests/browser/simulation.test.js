import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PreviewApiError } from '../../src/browser/static/backend.js'
import {
  createSimulationMiddleware,
  matchSimulationRule,
  normalizeSimulation,
} from '../../src/browser/runtime/simulation.js'

test('normalizeSimulation defaults and validates rules', () => {
  assert.deepEqual(normalizeSimulation(undefined), { delayMs: 0, rules: [] })
  assert.deepEqual(
    normalizeSimulation({ delayMs: 20, rules: [{ path: '/overview', delayMs: 10 }] }),
    { delayMs: 20, rules: [{ path: '/overview', delayMs: 10, method: null }] }
  )
  assert.throws(() => normalizeSimulation({ delayMs: -1 }), /delayMs/i)
  assert.throws(() => normalizeSimulation({ rules: 'nope' }), /rules/i)
  assert.throws(() => normalizeSimulation({ rules: [{ path: '' }] }), /path/i)
  assert.throws(() => normalizeSimulation({ rules: [{ path: '/x', method: 'TRACE' }] }), /method/i)
  assert.throws(() => normalizeSimulation({ rules: [{ path: '/x', status: 200 }] }), /status/i)
  assert.throws(() => normalizeSimulation({ rules: [{ path: '/x', params: [] }] }), /params/i)
})

test('matchSimulationRule supports exact paths, prefix globs and methods', () => {
  assert.equal(
    matchSimulationRule({ path: '/overview' }, { path: '/overview', method: 'GET' }),
    true
  )
  assert.equal(
    matchSimulationRule(
      { path: '/integrations/*' },
      { path: '/integrations/google', method: 'GET' }
    ),
    true
  )
  assert.equal(
    matchSimulationRule(
      { path: '/overview', method: 'POST' },
      { path: '/overview', method: 'GET' }
    ),
    false
  )
  assert.equal(
    matchSimulationRule({ path: '/overview' }, { path: '/overview/x', method: 'GET' }),
    false
  )
})

test('simulation middleware hangs, errors and delays matching requests', async () => {
  const next = async (request) => ({ forwarded: request.path })
  const hang = createSimulationMiddleware({
    delayMs: 0,
    rules: [{ path: '/overview', hang: true }],
  })
  let timer
  const outcome = await Promise.race([
    hang({ path: '/overview', method: 'GET' }, next).then(() => 'resolved'),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve('pending'), 10)
    }),
  ])
  clearTimeout(timer)
  assert.equal(outcome, 'pending')

  const failing = createSimulationMiddleware({
    delayMs: 0,
    rules: [{ path: '/overview', status: 500, code: 'boom', params: { x: 1 }, detail: 'bad' }],
  })
  await assert.rejects(
    () => failing({ path: '/overview', method: 'GET' }, next),
    (error) =>
      error instanceof PreviewApiError &&
      error.code === 'boom' &&
      error.status === 500 &&
      error.params.x === 1 &&
      error.detail === 'bad'
  )

  const delayed = createSimulationMiddleware({
    delayMs: 30,
    rules: [{ path: '/overview', delayMs: 15 }],
  })
  const started = Date.now()
  assert.deepEqual(await delayed({ path: '/overview', method: 'GET' }, next), {
    forwarded: '/overview',
  })
  assert.ok(Date.now() - started >= 12)
})

test('simulation path matching normalizes trailing slashes', () => {
  assert.equal(
    matchSimulationRule({ path: '/overview/' }, { path: '/overview', method: 'GET' }),
    true
  )
  assert.equal(
    matchSimulationRule({ path: '/overview' }, { path: '/overview/', method: 'GET' }),
    true
  )
  assert.equal(
    matchSimulationRule(
      { path: '/integrations/*' },
      { path: '/integrations/google/', method: 'GET' }
    ),
    true
  )
})
