import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { formatError, installErrorListeners, runtimeErrors } from '../../src/browser/core/errors.js'
import { ErrorOverlay } from '../../src/browser/shell/error-overlay.js'

test('formatError normalizes errors, strings and plain objects', () => {
  const error = formatError(new Error('boom'))
  assert.equal(error.message, 'boom')
  assert.match(error.stack, /boom/)
  assert.deepEqual(formatError('text'), { message: 'text', stack: '' })
  assert.deepEqual(formatError({ message: 'x', stack: 's' }), { message: 'x', stack: 's' })
  assert.deepEqual(formatError(null), { message: 'Unknown error', stack: '' })
})

test('runtimeErrors stores recent errors and clears on dismiss', () => {
  runtimeErrors.dismiss()
  runtimeErrors.push(new Error('one'))
  runtimeErrors.push('two')
  const list = runtimeErrors.list()
  assert.equal(list.length, 2)
  assert.equal(list[0].message, 'one')
  assert.equal(list[1].message, 'two')
  assert.equal(typeof list[0].id, 'number')
  runtimeErrors.dismiss()
  assert.deepEqual(runtimeErrors.list(), [])
})

test('installErrorListeners wires window events and returns a disposer', () => {
  runtimeErrors.dismiss()
  const listeners = {}
  const windowLike = {
    addEventListener(type, listener) {
      listeners[type] = listener
    },
    removeEventListener(type, listener) {
      if (listeners[type] === listener) delete listeners[type]
    },
  }
  const dispose = installErrorListeners(windowLike)
  listeners.error({ error: new Error('window fail') })
  listeners.unhandledrejection({ reason: 'rejected' })
  assert.deepEqual(
    runtimeErrors.list().map((entry) => entry.message),
    ['window fail', 'rejected']
  )
  dispose()
  assert.equal(listeners.error, undefined)
  assert.equal(listeners.unhandledrejection, undefined)
  runtimeErrors.dismiss()
})

test('ErrorOverlay renders message, stack and action buttons', () => {
  assert.equal(renderToStaticMarkup(createElement(ErrorOverlay, { errors: [] })), '')
  const markup = renderToStaticMarkup(
    createElement(ErrorOverlay, {
      errors: [{ id: 1, message: 'Boom', stack: 'Error: Boom\n    at x' }],
      onDismiss: () => {},
      onReload: () => {},
    })
  )
  assert.match(markup, /role="alert"/)
  assert.match(markup, /Boom/)
  assert.match(markup, /Error: Boom/)
  assert.match(markup, />Dismiss</)
  assert.match(markup, />Reload</)
})
