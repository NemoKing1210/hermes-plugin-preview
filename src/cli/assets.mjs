import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)

export function codiconDir() {
  return join(dirname(require.resolve('@vscode/codicons/package.json')), 'dist')
}
