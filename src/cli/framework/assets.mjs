import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { BROWSER_DIR } from './paths.mjs'

const require = createRequire(import.meta.url)

export function codiconDir() {
  return join(dirname(require.resolve('@vscode/codicons/package.json')), 'dist')
}

/**
 * Shared framework stylesheets/fonts served by the dev server and copied by the static build.
 * Keeping one manifest avoids divergence between `dev` routes and `build` output.
 */
export function frameworkStyleAssets() {
  const iconsDir = codiconDir()
  return [
    {
      name: 'preview.css',
      file: join(BROWSER_DIR, 'styles', 'preview.css'),
      contentType: 'text/css; charset=utf-8',
    },
    {
      name: 'shell.css',
      file: join(BROWSER_DIR, 'shell', 'shell.css'),
      contentType: 'text/css; charset=utf-8',
    },
    {
      name: 'codicon.css',
      file: join(iconsDir, 'codicon.css'),
      contentType: 'text/css; charset=utf-8',
    },
    {
      name: 'codicon.ttf',
      file: join(iconsDir, 'codicon.ttf'),
      contentType: 'font/ttf',
    },
  ]
}
