import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { frameworkStyleAssets } from '../framework/assets.mjs'
import { buildPreviewBundle } from '../framework/bundle.mjs'
import { renderIndexHtml } from '../framework/page.mjs'

function copyAsset(source, targetDir, name) {
  cpSync(source, join(targetDir, name))
  return name
}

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

  const files = ['preview.js']
  for (const asset of frameworkStyleAssets()) {
    files.push(copyAsset(asset.file, target, asset.name))
  }

  const iconName = basename(config.icon)
  files.push(copyAsset(config.iconFile, target, iconName))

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
