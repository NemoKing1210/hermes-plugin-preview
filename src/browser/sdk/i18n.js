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

export function translate(locale, key) {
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
