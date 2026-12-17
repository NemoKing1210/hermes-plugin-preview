import { resolve } from 'node:path'
import { parseArgs } from './args.mjs'

export const HELP = `hermes-plugin-preview

Usage: hermes-preview <command> [options]

Commands:
  dev    Start the local plugin preview development server
  build  Build the plugin preview bundle
  init   Scaffold preview files in a Hermes plugin
  doctor Validate preview configuration, files and bundling

Options:
  --open               Open the preview in the default browser (dev)
  --port <n>           Port for the dev server (dev)
  --host <host>        Host interface for the dev server (dev)
  --scenario <id>      Initial scenario (dev)
  --locale <id>        Initial locale query parameter (dev)
  --state <id>         Initial state preset query parameter (dev)
  --no-watch           Build the preview once without watching (dev)
  --out <dir>          Output directory for the static build (build)
  --verbose            Log proxy requests and dev reload details
  --agents             Also scaffold agent skill and editor rules (init)
  --json               Print machine-readable doctor output (doctor)
  -h, --help           Show this help message
`

async function runDev({ root, flags, stdout, stderr, processRef }) {
  const { startDevServer } = await import('./commands/dev.mjs')
  const server = await startDevServer({
    root,
    port: flags.port ?? 4173,
    scenario: flags.scenario ?? 'demo',
    host: flags.host ?? undefined,
    locale: flags.locale ?? undefined,
    state: flags.state ?? undefined,
    watch: flags.watch !== false,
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

async function runBuild({ root, flags, stdout }) {
  const { buildPreview } = await import('./commands/build.mjs')
  const result = await buildPreview({
    root,
    outDir: flags.out ? resolve(root, flags.out) : undefined,
  })
  stdout.write(`[preview:build] static preview built in ${result.outDir}\n`)
}

async function runInit({ root, flags, stdout }) {
  const { initPreview } = await import('./commands/init.mjs')
  const result = initPreview({ root, agents: Boolean(flags.agents) })
  for (const file of result.created || []) stdout.write(`[preview:init] created ${file}\n`)
  for (const file of result.skipped || []) stdout.write(`[preview:init] skipped ${file}\n`)
}

async function runDoctor({ root, flags, stdout }) {
  const { runDoctorCommand } = await import('./commands/doctor.mjs')
  return runDoctorCommand({ root, flags, stdout })
}

const COMMANDS = {
  dev: runDev,
  build: runBuild,
  init: runInit,
  doctor: runDoctor,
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
    const code = await COMMANDS[command]({ root: cwd(), flags, stdout, stderr, processRef })
    return typeof code === 'number' ? code : 0
  } catch (err) {
    stderr.write(`hermes-preview: ${err instanceof Error ? err.message : String(err)}\n`)
    return 1
  }
}
