import { parseArgs } from './args.mjs'

export const HELP = `hermes-plugin-preview

Usage: hermes-preview <command> [options]

Commands:
  dev    Start the local plugin preview development server
  build  Build the plugin preview bundle
  init   Scaffold preview files in a Hermes plugin

Options:
  --open               Open the preview in the default browser (dev)
  --port <n>           Port for the dev server (dev)
  --scenario <id>      Initial scenario (dev)
  --verbose            Log proxy requests and dev reload details (dev)
  --agents             Also scaffold agent skill and editor rules (init)
  -h, --help           Show this help message
`

async function runDev({ root, flags, stdout, stderr, processRef }) {
  const { startDevServer } = await import('./commands/dev.mjs')
  const server = await startDevServer({
    root,
    port: flags.port ?? 4173,
    scenario: flags.scenario ?? 'demo',
    open: flags.open,
    verbose: Boolean(flags.verbose),
    stdout,
    stderr,
  })
  stdout.write(`Preview running at ${server.url}\n`)
  let closing = false
  const stop = () => {
    if (closing) return
    closing = true
    void Promise.resolve(server.close()).finally(() => {
      processRef.exitCode = 0
    })
  }
  processRef.on('SIGINT', stop)
  processRef.on('SIGTERM', stop)
}

async function runBuild({ root, stdout }) {
  const { buildPreview } = await import('./commands/build.mjs')
  const result = await buildPreview({ root })
  stdout.write(`[preview:build] static preview built in ${result.outDir}\n`)
}

async function runInit({ root, flags, stdout }) {
  const { initPreview } = await import('./commands/init.mjs')
  const result = initPreview({ root, agents: Boolean(flags.agents) })
  for (const file of result.created || []) stdout.write(`[preview:init] created ${file}\n`)
  for (const file of result.skipped || []) stdout.write(`[preview:init] skipped ${file}\n`)
}

const COMMANDS = {
  dev: runDev,
  build: runBuild,
  init: runInit,
}

export async function runCli(
  argv = [],
  { cwd = process.cwd, stdout = process.stdout, stderr = process.stderr, processRef = process } = {}
) {
  try {
    if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
      stdout.write(`${HELP}\n`)
      return 0
    }
    const { command, flags } = parseArgs(argv)
    await COMMANDS[command]({ root: cwd(), flags, stdout, stderr, processRef })
    return 0
  } catch (err) {
    stderr.write(`hermes-preview: ${err instanceof Error ? err.message : String(err)}\n`)
    return 1
  }
}
