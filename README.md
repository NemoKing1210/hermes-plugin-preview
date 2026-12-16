# Hermes Plugin Preview

[![npm version](https://img.shields.io/npm/v/@nemoking/hermes-plugin-preview?logo=npm&label=npm)](https://www.npmjs.com/package/@nemoking/hermes-plugin-preview)
[![GitHub](https://img.shields.io/badge/GitHub-NemoKing1210%2Fhermes--plugin--preview-181717?logo=github)](https://github.com/NemoKing1210/hermes-plugin-preview)
[![CI](https://github.com/NemoKing1210/hermes-plugin-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/NemoKing1210/hermes-plugin-preview/actions/workflows/ci.yml)
[![Demo preview](https://img.shields.io/badge/demo-preview-blue)](https://nemoking1210.github.io/hermes-plugin-preview/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](./package.json)
[![Python](https://img.shields.io/badge/python-%3E%3D3.11-3776AB?logo=python&logoColor=white)](./docs/python-backend.md)

A framework and CLI for previewing Hermes plugin UIs. It provides a Storybook-style preview
shell, a mock of `@hermes/plugin-sdk`, an in-browser static backend engine and a shared Python
dev backend runner — so a plugin only keeps a thin preview adapter instead of copying shell,
theme, SDK and server code.

- **Dev mode** runs the real Python backend through a local HTTP server with live reload,
  reloads preview config/scenarios on change and restarts the backend after crashes or adapter
  edits.
- **Static mode** builds a fully self-contained bundle that runs entirely in the browser with a
  JavaScript static backend, ready for GitHub Pages.

TypeScript declarations (`types/index.d.ts`) and JSON Schemas for `preview/config.json` and
`preview/scenarios.json` ship with the package.

## Table of contents

- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Plugin preview files](#plugin-preview-files)
- [CLI at a glance](#cli-at-a-glance)
- [Plugin contract](#plugin-contract)
- [Documentation](#documentation)
- [Contributing and security](#contributing-and-security)
- [License](#license)

## Requirements

| Tool                 | Version                                    |
| -------------------- | ------------------------------------------ |
| Node.js              | >= 20 (ESM)                                |
| Python               | >= 3.11 (stdlib only; default dev backend) |
| Peer dependencies    | `react` and `react-dom` `^19.2.7`          |
| Bundled with the CLI | `esbuild` and `@vscode/codicons`           |

## Quick start

Install the framework as a dev dependency in your plugin and add the preview scripts to the
plugin `package.json`:

```bash
npm install --save-dev @nemoking/hermes-plugin-preview
```

```json
{
  "scripts": {
    "preview": "hermes-preview dev",
    "preview:open": "hermes-preview dev --open",
    "preview:build": "hermes-preview build"
  },
  "devDependencies": {
    "@nemoking/hermes-plugin-preview": "^0.2.0"
  }
}
```

The plugin should also provide `react` and `react-dom` (`^19.2.7`) as peer dependencies (or dev
dependencies used by its desktop bundle).

Scaffold any missing preview files from the plugin root:

```bash
npx hermes-preview init
```

Then run:

```bash
npm run preview        # dev server with live reload
npm run preview:open   # dev server + open browser
npm run preview:build  # static bundle in dist/preview/
```

## Plugin preview files

A minimal plugin keeps only its own wiring under `preview/`:

```text
preview/
  config.json          # identity, defaults and optional backend.command escape hatch
  preview.js           # definePreview({...}) wiring navigation, scenarios, render, setup
  static-backend.js    # defineStaticBackend({...}) domain routes for the static build
  backend.py           # create_backend(context) domain routes for the dev Python runner
  scenarios.json       # optional shared scenario seed data
```

Shared shell, theme, SDK mock, Python HTTP server and build tooling live in this framework
package. Do not copy them into the plugin.

## CLI at a glance

| Command                        | Purpose                                                                   |
| ------------------------------ | ------------------------------------------------------------------------- |
| `hermes-preview dev [options]` | Bundle in watch mode, start the Python backend and serve with live reload |
| `hermes-preview build`         | Build a self-contained static preview into `dist/preview/`                |
| `hermes-preview init`          | Create missing files under `preview/` without overwriting existing ones   |
| `hermes-preview --help`        | Print usage and exit                                                      |

See the [CLI reference](./docs/cli.md) for flags, output layout and static GitHub Pages behavior.

## Plugin contract

Import browser helpers from `@nemoking/hermes-plugin-preview` (the `/browser` subpath is an
alias). During preview bundling, `@hermes/plugin-sdk` is aliased to the framework's mock SDK, so
plugin components can keep importing `@hermes/plugin-sdk`.

The entry point of `preview/preview.js` is a default export created with `definePreview`:

```js
import { jsx } from 'react/jsx-runtime'
import { definePreview, icons } from '@nemoking/hermes-plugin-preview'
import { setRest } from '../desktop/src/api.js'
import { App } from '../desktop/src/pages/App.js'
import pluginStyles from '../desktop/src/styles.css'
import staticBackend from './static-backend.js'

export default definePreview({
  navigation: [
    {
      id: 'views',
      label: 'Views',
      items: [
        { id: 'items', label: 'Items', view: 'page', section: 'general', icon: icons.Layers3 },
      ],
    },
    {
      id: 'settings',
      label: 'Settings',
      nested: true,
      items: [{ id: 'settings', label: 'General', view: 'settings', section: 'general' }],
    },
  ],
  scenarios: [
    { id: 'demo', label: 'Demo' },
    { id: 'empty', label: 'Empty' },
  ],
  styles: [pluginStyles],
  staticBackend,
  setup(services) {
    setRest(services.rest)
  },
  render({ view, section, services }) {
    return jsx(App, { section, services })
  },
})
```

The static backend is created with `defineStaticBackend`:

```js
import { PreviewApiError, defineStaticBackend } from '@nemoking/hermes-plugin-preview'

export default defineStaticBackend({
  version: 1,
  reset(scenario, ctx) {
    return ctx.helpers.clone(ctx.dataset.scenarios?.[scenario] || { items: [] })
  },
  handle(ctx) {
    if (ctx.method === 'GET' && ctx.path === '/items') return { items: ctx.state.items }
    throw new PreviewApiError('not_found', { status: 404 })
  },
})
```

Configuration lives in `preview/config.json` (all fields optional, defaults derived from the
plugin manifest; `backend.command` is an escape hatch for custom dev backends). Shared scenario
seed data lives in `preview/scenarios.json` and is passed to both adapters as a dataset.

Full API and adapter references are in the docs below.

## Documentation

| Document                                           | Contents                                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [Browser API reference](./docs/browser-api.md)     | `definePreview`, services and lifecycle hooks, `defineStaticBackend`, state envelope, errors and replies |
| [Configuration](./docs/configuration.md)           | `preview/config.json` fields and defaults, `backend.command`, `preview/scenarios.json`                   |
| [Python backend adapter](./docs/python-backend.md) | `create_backend(context)`, `PreviewBackend`, `PreviewError`, `FileResponse`, runner CLI                  |
| [CLI reference](./docs/cli.md)                     | `dev`, `build`, `init`, flags, static build layout and GitHub Pages behavior                             |
| [Migration guide](./docs/migration.md)             | Moving from a copied preview folder to the framework                                                     |
| [Using with AI agents](./docs/ai-agents.md)        | Building the agent skill and editor rules into a plugin with `hermes-preview init --agents`              |
| [Architecture](./docs/architecture.md)             | Module map, layers, dependency direction and extension points                                            |
| [Releasing and publishing](./docs/releasing.md)    | Maintainer checklist for versioning, gates and npm publishing                                            |

## Contributing and security

Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup, tests and
pull request expectations, and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for community
guidelines.

Please report security vulnerabilities privately as described in [SECURITY.md](./SECURITY.md).
Do not open public issues for security problems. For questions and support, see
[SUPPORT.md](./SUPPORT.md).

## License

MIT © [NemoKing1210](https://github.com/NemoKing1210). See [LICENSE](./LICENSE).
