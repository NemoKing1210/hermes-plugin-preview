import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { codiconDir } from './assets.mjs'
import { buildPreviewBundle } from './bundle.mjs'
import { renderIndexHtml } from './page.mjs'

const BROWSER_DIR = resolve(fileURLToPath(new URL('../browser', import.meta.url)))
const PREVIEW_CSS = join(BROWSER_DIR, 'styles.css')
const SHELL_CSS = join(BROWSER_DIR, 'shell.css')

export async function buildPreview({ root, outDir = join(root, 'dist', 'preview') }) {
  const rootPath = resolve(root)
  const target = resolve(outDir)

  rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })

  const { config } = await buildPreviewBundle({
    root: rootPath,
    outfile: join(target, 'preview.js'),
    staticMode: true,
    minify: true,
  })

  const iconsDir = codiconDir()
  const iconName = basename(config.icon)
  const files = ['preview.js']

  cpSync(PREVIEW_CSS, join(target, 'preview.css'))
  files.push('preview.css')
  cpSync(SHELL_CSS, join(target, 'shell.css'))
  files.push('shell.css')
  cpSync(join(iconsDir, 'codicon.css'), join(target, 'codicon.css'))
  files.push('codicon.css')
  cpSync(join(iconsDir, 'codicon.ttf'), join(target, 'codicon.ttf'))
  files.push('codicon.ttf')
  cpSync(config.iconFile, join(target, iconName))
  files.push(iconName)

  writeFileSync(
    join(target, 'index.html'),
    renderIndexHtml({
      title: `${config.title} · ${config.subtitle}`,
      iconHref: `./${iconName}`,
      base: './',
      scriptSrc: './preview.js',
    })
  )
  files.push('index.html')

  writeFileSync(join(target, '.nojekyll'), '')
  files.push('.nojekyll')

  return { outDir: target, files }
}
