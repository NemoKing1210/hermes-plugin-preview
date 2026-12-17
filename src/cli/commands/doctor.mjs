import { runDoctor } from '../project/doctor.mjs'

export async function runDoctorCommand({ root, flags = {}, stdout = process.stdout } = {}) {
  const result = await runDoctor({ root })
  if (flags.json) {
    stdout.write(`${JSON.stringify(result, null, 2)}\n`)
  } else {
    for (const error of result.errors) {
      stdout.write(
        `error: ${error.code}: ${error.message}${error.path ? ` (${error.path})` : ''}\n`
      )
    }
    for (const warning of result.warnings) {
      stdout.write(
        `warning: ${warning.code}: ${warning.message}${warning.path ? ` (${warning.path})` : ''}\n`
      )
    }
    stdout.write(`doctor: ${result.errors.length} error(s), ${result.warnings.length} warning(s)\n`)
  }
  return result.ok ? 0 : 1
}
