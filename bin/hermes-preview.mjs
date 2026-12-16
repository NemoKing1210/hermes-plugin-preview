#!/usr/bin/env node

const HELP = `hermes-plugin-preview

Usage: hermes-preview <command> [options]

Commands:
  dev    Start the local plugin preview development server
  build  Build the plugin preview bundle
  init   Scaffold preview files in a Hermes plugin

Options:
  -h, --help  Show this help message
`

const args = process.argv.slice(2)
const command = args[0]

if (!command || command === '--help' || command === '-h') {
  console.log(HELP)
  process.exit(0)
}

console.error(`Unknown command: ${command}`)
console.error(HELP)
process.exit(1)
