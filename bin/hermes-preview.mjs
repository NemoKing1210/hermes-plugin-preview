#!/usr/bin/env node
import { parseArgs } from '../src/cli/args.mjs'

const HELP = `hermes-plugin-preview

Usage: hermes-preview <command> [options]

Commands:
  dev    Start the local plugin preview development server
  build  Build the plugin preview bundle
  init   Scaffold preview files in a Hermes plugin

Options:
  --open               Open the preview in the default browser (dev)
  --port <n>           Port for the dev server (dev)
  --scenario <id>      Initial scenario (dev)
  -h, --help           Show this help message
`

async function runDev({ root, flags }) {
  const { startDevServer } = await import('../src/cli/dev.mjs')
  const server = await startDevServer({
    root,
    port: flags.port ?? 4173,
    scenario: flags.scenario ?? 'demo',
    open: flags.open,
  })
  console.log(`Preview running at ${server.url}`)
  let closing = false
  const stop = () => {
    if (closing) return
    closing = true
    void Promise.resolve(server.close()).finally(() => {
      process.exitCode = 0
    })
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

async function runBuild({ root }) {
  const { buildPreview } = await import('../src/cli/build.mjs')
  const result = await buildPreview({ root })
  console.log(`[preview:build] static preview built in ${result.outDir}`)
}

async function runInit({ root }) {
  const { initPreview } = await import('../src/cli/init.mjs')
  const result = initPreview({ root })
  for (const file of result.created || []) console.log(`[preview:init] created ${file}`)
  for (const file of result.skipped || []) console.log(`[preview:init] skipped ${file}`)
}

async function main(argv) {
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP)
    return 0
  }
  const { command, flags } = parseArgs(argv)
  const root = process.cwd()
  if (command === 'dev') await runDev({ root, flags })
  else if (command === 'build') await runBuild({ root, flags })
  else if (command === 'init') await runInit({ root, flags })
  return 0
}

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (err) {
  console.error(`hermes-preview: ${err instanceof Error ? err.message : String(err)}`)
  process.exitCode = 1
}
