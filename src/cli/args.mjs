const COMMANDS = new Set(['dev', 'build', 'init'])

function usageError(message) {
  return new Error(message)
}

export function parseArgs(argv = []) {
  const flags = { open: false, port: null, scenario: null }
  if (!argv.length) throw usageError('missing command (expected dev, build or init)')

  const [command, ...rest] = argv
  if (!COMMANDS.has(command)) throw usageError(`unknown command: ${command}`)

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index]
    if (token === '--open') {
      flags.open = true
      continue
    }
    if (token === '--port') {
      const raw = rest[index + 1]
      if (raw === undefined) throw usageError('missing value for --port')
      if (!/^\d+$/.test(raw)) throw usageError(`invalid port: ${raw}`)
      const port = Number(raw)
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw usageError(`invalid port: ${raw}`)
      }
      flags.port = port
      index += 1
      continue
    }
    if (token === '--scenario') {
      const raw = rest[index + 1]
      if (raw === undefined || raw === '') throw usageError('missing value for --scenario')
      flags.scenario = raw
      index += 1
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
    throw usageError(`unknown option: ${token}`)
  }

  return { command, flags }
}
