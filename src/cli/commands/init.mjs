import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildAgentTemplates, buildScaffoldTemplates } from '../project/templates.mjs'

export function initPreview({ root, agents = false }) {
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

  const templates = buildScaffoldTemplates(rootPath)
  if (agents) templates.push(...buildAgentTemplates())

  const created = []
  const skipped = []
  for (const [relative, content] of templates) {
    const target = join(rootPath, ...relative.split('/'))
    if (existsSync(target)) {
      skipped.push(relative)
      continue
    }
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, content)
    created.push(relative)
  }

  return { created, skipped }
}
