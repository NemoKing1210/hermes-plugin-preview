# Setup and commands

## Install

```bash
npm install --save-dev @nemoking/hermes-plugin-preview
```

Add the preview scripts to the plugin `package.json`:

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

Requirements: Node.js >= 20, Python >= 3.11 (stdlib only) for the default dev backend, and
`react`/`react-dom` `^19.2.7` available to the plugin UI.

## Scaffold

Run from the plugin root (`process.cwd()` is the plugin root):

```bash
npx hermes-preview init          # missing preview/config.json, preview.js, static-backend.js, backend.py
npx hermes-preview init --agents # also adds skill/rules files for AI agents
```

`init` never overwrites existing files and does not edit `package.json`, workflows or plugin
code. It prints created/skipped files.

## Plugin file layout

```text
preview/
  config.json          # optional identity/defaults and backend selection
  preview.js           # definePreview({...})
  static-backend.js    # defineStaticBackend({...})
  backend.py           # create_backend(context)
  scenarios.json       # optional shared scenario seeds
```

Generated directories (`preview/.build/`, `.preview-data/`) are transient and should be ignored
by git.

## Commands

| Command                                                              | Purpose                                                                                                                                          |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `hermes-preview dev [--open] [--port N] [--scenario id] [--verbose]` | Bundle in watch mode, run the Python backend and serve with live reload; config/scenarios/backend edits reload automatically (default port 4173) |
| `hermes-preview build`                                               | Build self-contained static output into `dist/preview/`                                                                                          |
| `hermes-preview init [--agents]`                                     | Create missing preview files (and optional agent guidance)                                                                                       |
| `hermes-preview --help`                                              | Show usage                                                                                                                                       |

`definePreview` also accepts optional `controls` (declarative controls shown in the right-hand
Controls panel, with values passed to `render({ controls, setControl, resetControls })`, exposed as
`services.controls` and persisted to `<storageKey>:controls` plus `c_<id>` URL keys) and `states`
(presets that apply controls, route and optional scenario together). See
`docs/browser-api.md` in the framework package for the control types and fields.

The dev server watches `preview/config.json`, `preview/scenarios.json` and Python adapter files:
config/scenario edits rebuild and reload the browser, backend edits restart the Python process,
and a crashed backend is restarted automatically. Pass `--verbose` to log proxied API requests
and reload details.

## Static build and GitHub Pages

`hermes-preview build` emits `preview.js`, `preview.css`, `shell.css`, `codicon.css`,
`codicon.ttf`, the plugin icon, `index.html` with relative `./` URLs and `.nojekyll`, so output
works at a domain root or a project subpath. In the static build `rest()` runs the bundled
`staticBackend`, state persists in `localStorage` under `<storageKey>-backend`, downloads use
Blob URLs, and same-origin `window.open` API URLs are intercepted.

A plugin Pages workflow runs `npm ci`, `npm run preview:build`, uploads `dist/preview` as the
Pages artifact and deploys it.
