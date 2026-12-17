const ALLOWED = {
  dev: new Set([
    '--open',
    '--port',
    '--host',
    '--scenario',
    '--locale',
    '--state',
    '--no-watch',
    '--verbose',
  ]),
  build: new Set(['--out', '--verbose']),
  init: new Set(['--agents']),
  doctor: new Set(['--json', '--verbose']),
}

const VALUE_FLAGS = new Map([
  ['--port', 'port'],
  ['--host', 'host'],
  ['--scenario', 'scenario'],
  ['--locale', 'locale'],
  ['--state', 'state'],
  ['--out', 'out'],
])

function usageError(message) {
  return new Error(message)
}

export function parseArgs(argv = []) {
  const flags = { open: false, port: null, scenario: null }
  if (!argv.length) throw usageError('missing command (expected dev, build, init or doctor)')

  const [command, ...rest] = argv
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, command)) {
    throw usageError(`unknown command: ${command}`)
  }
  const allowed = ALLOWED[command]

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index]
    if (!allowed.has(token)) throw usageError(`unknown option: ${token}`)
    if (token === '--open') {
      flags.open = true
      continue
    }
    if (token === '--agents') {
      flags.agents = true
      continue
    }
    if (token === '--verbose') {
      flags.verbose = true
      continue
    }
    if (token === '--no-watch') {
      flags.watch = false
      continue
    }
    if (token === '--json') {
      flags.json = true
      continue
    }
    const key = VALUE_FLAGS.get(token)
    if (key) {
      const raw = rest[index + 1]
      if (raw === undefined || raw === '') throw usageError(`missing value for ${token}`)
      if (token === '--port') {
        if (!/^\d+$/.test(raw)) throw usageError(`invalid port: ${raw}`)
        const port = Number(raw)
        if (!Number.isInteger(port) || port < 0 || port > 65535) {
          throw usageError(`invalid port: ${raw}`)
        }
        flags.port = port
      } else {
        flags[key] = raw
      }
      index += 1
      continue
    }
    throw usageError(`unknown option: ${token}`)
  }

  return { command, flags }
}
