import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildScaffoldTemplates } from '../project/templates.mjs'

export function initPreview({ root }) {
  const rootPath = resolve(root)
  let rootStat
  try {
    rootStat = statSync(rootPath)
  } catch {
    throw new Error(`Plugin root not found: ${rootPath}`)
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`Plugin root is not a directory: ${rootPath}`)
  }

  const previewDir = join(rootPath, 'preview')
  mkdirSync(previewDir, { recursive: true })

  const created = []
  const skipped = []
  for (const [relative, content] of buildScaffoldTemplates(rootPath)) {
    const target = join(rootPath, ...relative.split('/'))
    if (existsSync(target)) {
      skipped.push(relative)
      continue
    }
    writeFileSync(target, content)
    created.push(relative)
  }

  return { created, skipped }
}
