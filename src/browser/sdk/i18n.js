import { useMemo } from 'react'
import { $locale } from '../core/state.js'
import { useValue } from '../core/hooks.js'

// -- i18n -------------------------------------------------------------------

function lookup(catalog, key) {
  let cursor = catalog
  for (const part of String(key).split('.')) {
    if (
      cursor &&
      typeof cursor === 'object' &&
      Object.prototype.hasOwnProperty.call(cursor, part)
    ) {
      cursor = cursor[part]
    } else {
      return undefined
    }
  }
  return typeof cursor === 'string' ? cursor : undefined
}

let configuredBundles = {}

export function setBundles(bundles) {
  configuredBundles = bundles && typeof bundles === 'object' ? bundles : {}
}

export const PSEUDO_LOCALE = 'en-XA'

const VOWELS = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú',
}

export function pseudoLocalize(text) {
  const value = String(text ?? '')
  if (!value) return ''
  let out = ''
  let inPlaceholder = false
  for (const ch of value) {
    if (ch === '{') {
      inPlaceholder = true
      out += ch
      continue
    }
    if (ch === '}') {
      inPlaceholder = false
      out += ch
      continue
    }
    out += inPlaceholder ? ch : VOWELS[ch] || ch
  }
  return `[${out}]`
}

export function translate(locale, key) {
  if (locale === PSEUDO_LOCALE) {
    const base = lookup(configuredBundles.en, key) ?? key
    return pseudoLocalize(base)
  }
  return lookup(configuredBundles[locale], key) ?? lookup(configuredBundles.en, key) ?? key
}

export function usePluginI18n() {
  const locale = useValue($locale)
  return useMemo(() => (key) => translate(locale, key), [locale])
}

export function useI18n() {
  const locale = useValue($locale)
  return { locale }
}
