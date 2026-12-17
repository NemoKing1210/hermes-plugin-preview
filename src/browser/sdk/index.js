import { resetIcons } from './icons.js'
import { setBundles } from './i18n.js'
import { resetHost } from './host.js'

export { atom } from '../core/state.js'
export { useValue } from '../core/hooks.js'
export { Codicon, icons } from './icons.js'
export { translate, useI18n, usePluginI18n } from './i18n.js'
export { queryClient, useMutation, useQuery } from './query.js'
export { host, hostLog, pluginSettingsHref, resetHostLog } from './host.js'
export * from './primitives.js'
export * from './overlays.js'
export * from './constants.js'

export function configureSdk({
  bundles = {},
  host: hostOverrides = {},
  icons: extraIcons = {},
} = {}) {
  setBundles(bundles)
  resetHost(hostOverrides)
  resetIcons(extraIcons)
}
