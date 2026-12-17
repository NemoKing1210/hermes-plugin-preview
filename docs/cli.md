# CLI reference

Run commands from the plugin root (`process.cwd()` is the plugin root).

- [`hermes-preview dev`](#hermes-preview-dev)
- [`hermes-preview build`](#hermes-preview-build)
- [`hermes-preview init`](#hermes-preview-init)
- [`hermes-preview doctor`](#hermes-preview-doctor)
- [Common flags and errors](#common-flags-and-errors)
- [Static build and GitHub Pages behavior](#static-build-and-github-pages-behavior)

## `hermes-preview dev [--open] [--port N] [--scenario id] [--verbose]`

Starts the local development preview:

`hermes-preview dev [--open] [--port N] [--host host] [--scenario id] [--locale id] [--state id] [--no-watch] [--verbose]`

- loads `preview/config.json` and `preview/scenarios.json`;
- bundles `preview/preview.js` with esbuild in watch mode to `preview/.build/preview.js`
  (aliasing `@hermes/plugin-sdk` to the mock SDK and CSS imports to text);
- starts the Python backend module (`preview.backend` by default) or `backend.command` with data
  in `.preview-data/`, and proxies `apiBase` and `/__preview/*` to it;
- serves the shell page, bundle, framework CSS, Codicon font assets and plugin icon, and reloads
  the browser over Server-Sent Events (`/__preview/events`) when the bundle rebuilds;
- watches `preview/config.json`, `preview/scenarios.json` and Python backend adapter files:
  config/dataset changes trigger a fresh esbuild rebuild and browser reload, and backend-related
  config/scenario changes or `backend.py` edits restart the backend process;
- restarts the backend automatically (with bounded backoff) if it exits unexpectedly and reports
  the exit reason and stderr on the console; proxy requests return `503 backend_unavailable`
  while a restart is in progress.

Flags:

- `--open` opens the default browser;
- `--port N` sets the starting port (default `4173`; the server tries the next free port up to 20
  above it, and `--port 0` picks an ephemeral port);
- `--scenario id` selects the initial scenario (default `demo`);
- `--host host` binds the server to a specific interface (default `127.0.0.1`; `0.0.0.0` binds all interfaces while printed URLs stay reachable);
- `--locale id` and `--state id` append `?locale=` and `?state=` bootstrap query parameters to the printed/opened preview URL; the preview entry applies the `state` preset on mount and removes the parameter from the address bar;
- `--no-watch` builds the preview bundle once instead of watching `preview.js` for rebuilds;
- `--verbose` logs proxied API requests (`[proxy] GET /api/... -> 200 (12ms)`), backend
  listening/restart details and preview file reload events.

The Python executable is `python` on Windows and `python3` elsewhere unless the `PYTHON`
environment variable is set.

`--verbose` logs proxied API requests and reload details. Runtime errors and unhandled rejections
are shown in a dismissible Error overlay in the preview shell with Reload and Dismiss actions.

## `hermes-preview build [--out dir] [--verbose]`

Builds the static preview into `dist/preview/` (the directory is recreated). Output:

- `preview.js` — minified ESM bundle including the plugin entry, static backend and dataset;
- `preview.css`, `shell.css`, `codicon.css`, `codicon.ttf`, and the configured plugin icon;
- `index.html` with relative `./` asset URLs;
- `.nojekyll`.

## `hermes-preview doctor [--json]`

Validates `preview/config.json`, `preview/scenarios.json`, the preview entry, icon and backend
adapter files and runs a silent production bundle check. Human output prints `error:`/`warning:`
lines and a summary; `--json` prints `{ ok, errors, warnings }`. Exits 1 when there are errors.

## `hermes-preview init [--agents]`

Creates missing files under `preview/`: `config.json`, `preview.js`, `static-backend.js` and
`backend.py`. Existing files are skipped and never overwritten, and the command prints which
files were created or skipped. It does not edit `package.json`, workflows or plugin code.

With `--agents`, it also scaffolds agent guidance for editors and coding assistants:
`.claude/skills/hermes-plugin-preview/` (`SKILL.md` and `references/`),
`.cursor/rules/hermes-plugin-preview.mdc` and
`.github/instructions/hermes-plugin-preview.instructions.md`. Existing agent files are skipped
too. See [Using with AI agents](./ai-agents.md).

## Common flags and errors

`hermes-preview --help` / `-h` and running with no arguments print the usage help and exit 0.
Unknown commands, unknown options and invalid option values print an error and exit 1.

## Static build and GitHub Pages behavior

`hermes-preview build` replaces the HTTP backend and loopback with the browser static engine:

- All generated asset URLs are relative (`./preview.js`, `./preview.css`, `./shell.css`,
  `./codicon.css`, `./plugin-icon.png`), so the output works at a domain root or under a GitHub
  Pages project subpath such as `https://user.github.io/repo/`.
- `.nojekyll` is included so Pages serves all files without Jekyll processing.
- There is no server: `rest()` calls run the bundled `staticBackend`, `localStorage` persists
  `{ version, scenario, state }` under `<storageKey>-backend`, and switching scenarios resets
  the engine and reloads the page. Reset/state endpoints are handled entirely client-side.
- If `localStorage` is unavailable (private mode, quota), storage is best-effort and state falls
  back to memory for the session.
- Downloads work through `reply.download` / `reply.bytes` and the browser Blob download helper.
  Same-origin `window.open` calls under `apiBase` are intercepted and routed to the static engine
  as `GET` requests; regular link navigations are not intercepted.
- The shell preferences (color mode, accent, text size, width, height, zoom, locale,
  sidebar/controls) persist in `localStorage` under `storageKey` and can be overridden with URL
  query parameters (`theme`, `accent`, `textSize`, `width`, `height`, `zoom`, `background`,
  `locale`, `view`, `section`, `sidebar`, `controls`, `frame`).

A typical plugin Pages workflow runs `npm ci`, `npm run preview:build` (mapping to
`hermes-preview build`), uploads `dist/preview` as the Pages artifact and deploys it. Each plugin
keeps its own Pages workflow.
