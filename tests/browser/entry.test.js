import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const entrySource = readFileSync(new URL('../../src/browser/entry.js', import.meta.url), 'utf8')

test('RouteStory subscribes to control values and passes setters to render', () => {
  assert.match(entrySource, /import \{[^}]*useValue[^}]*\} from '\.\/sdk\/index\.js'/)
  assert.match(entrySource, /const controlValues = useValue\(runtime\.controls\.atom\)/)
  assert.match(entrySource, /controls: controlValues/)
  assert.match(entrySource, /setControl: \(id, value\) => runtime\.controls\.set\(id, value\)/)
  assert.match(entrySource, /resetControls: \(id\) => runtime\.controls\.reset\(id\)/)
})

test('PreviewEntry persists and consumes pending state across scenario reload', () => {
  assert.match(entrySource, /pending-state/)
  assert.match(entrySource, /runtime\.services\.storage\.removeItem/)
  assert.match(entrySource, /runtime\.emit\('onStateChange'/)
  assert.match(entrySource, /switchScenario\(state\.scenario\)/)
  assert.match(entrySource, /runtime\.emit\('onStateChange'/)
})

test('PreviewEntry passes controls, states and queryExtra to the shell', () => {
  assert.match(entrySource, /queryExtra/)
  assert.match(entrySource, /controlsToQuery/)
  assert.match(entrySource, /controls: definition\.controls/)
  assert.match(entrySource, /states: definition\.states/)
  assert.match(entrySource, /onSelectState/)
  assert.match(entrySource, /routeRequest/)
})

test('RouteStory stays memoized with stable props so control changes do not remount it', () => {
  assert.match(entrySource, /const RouteStory = memo\(function RouteStory/)
  assert.match(
    entrySource,
    /jsx\(RouteStory, \{\s*view,\s*section,\s*definition,\s*services: runtime\.services,\s*runtime,/
  )
})

test('PreviewEntry builds slotContext and passes shell definitions', () => {
  assert.match(entrySource, /shell: definition\.shell/)
  assert.match(entrySource, /slotContext: \{/)
  assert.match(entrySource, /services: runtime\.services/)
  assert.match(entrySource, /controls: controlValues/)
})

test('PreviewEntry consumes the --state bootstrap query parameter once', () => {
  assert.match(entrySource, /searchParams\.get\('state'\)/)
  assert.match(entrySource, /searchParams\.delete\('state'\)/)
})

test('PreviewEntry persists and restores the active state preset across reloads', () => {
  assert.match(entrySource, /:active-state/)
  assert.match(entrySource, /storeActiveState/)
  assert.match(entrySource, /runtime\.services\.storage\.setItem\(activeStateKey/)
  assert.match(entrySource, /runtime\.services\.storage\.removeItem\(activeStateKey/)
})

test('PreviewEntry toggles the active state off when selected again', () => {
  assert.match(entrySource, /activeState === stateId/)
  assert.match(entrySource, /runtime\.controls\.reset\(controlId\)/)
  assert.match(entrySource, /state: null/)
})
