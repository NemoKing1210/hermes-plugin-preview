import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { configureSdk, translate } from '../../src/browser/sdk/index.js'
import { PSEUDO_LOCALE, pseudoLocalize } from '../../src/browser/sdk/i18n.js'

test('pseudoLocalize wraps text and accents vowels while preserving placeholders', () => {
  assert.equal(pseudoLocalize('Save'), '[Sávé]')
  assert.equal(pseudoLocalize(''), '')
  assert.equal(pseudoLocalize('A{name}'), '[Á{name}]')
  assert.equal(pseudoLocalize('Hello, world!'), '[Hélló, wórld!]')
})

test('translate routes en-XA through the English bundle', () => {
  configureSdk({ bundles: { en: { settings: 'Settings {name}' } } })
  assert.equal(translate('en-XA', 'settings'), '[Séttíngs {name}]')
  assert.equal(translate(PSEUDO_LOCALE, 'settings'), '[Séttíngs {name}]')
  configureSdk({ bundles: { ru: { settings: 'Настройки' } } })
  assert.equal(translate('ru', 'settings'), 'Настройки')
})

test('entry adds the pseudo locale only when configured', () => {
  const entry = readFileSync(new URL('../../src/browser/entry.js', import.meta.url), 'utf8')
  assert.match(entry, /PSEUDO_LOCALE/)
  assert.match(entry, /config\.pseudoLocale/)
})
