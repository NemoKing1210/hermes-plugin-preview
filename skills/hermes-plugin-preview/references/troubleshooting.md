# Troubleshooting

## Preview config errors

| Error                                         | Fix                                                                                                               |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `Preview config: missing plugin name`         | Add top-level `name:` to `plugin.yaml` or `name` to `package.json`                                                |
| `Preview config: icon file not found`         | Add `docs/assets/plugin-icon.png` or `desktop/assets/plugin-icon.png`, or set `iconFile` in `preview/config.json` |
| `Preview config: invalid preview/config.json` | Fix the JSON; top-level must be an object and string options must be strings                                      |
| `Preview config: backend.command ...`         | `backend.command` must be a non-empty array of non-empty strings                                                  |
| `Preview config: missing preview/preview.js`  | Run `hermes-preview init` or create the entry file                                                                |

## Backend does not start

- Default backend: ensure `preview/backend.py` exists and exports `create_backend(context)`;
  the runner uses `python` on Windows and `python3` elsewhere unless `PYTHON` is set.
- `backend.command`: the process must print `PORT <n>` to stdout within 15 seconds. Check stderr
  output prefixed with `[api]`. For `node -e ...`, `--eval`, `-p` or `--print`, the CLI inserts a
  `--` separator before appended arguments.
- The backend is bound to `127.0.0.1` and spawned with the plugin root as cwd.

## Build or runtime issues

- `preview definition is missing staticBackend` — pass a backend from `defineStaticBackend` to
  `definePreview.staticBackend`; `hermes-preview build` requires it.
- Static build assets 404 under GitHub Pages subpath — output uses relative `./` URLs; deploy the
  whole `dist/preview/` including `.nojekyll`.
- `localStorage` unavailable (private mode/quota) — reads return `null` and writes are
  best-effort; static state falls back to memory for the session.
- Scenario switch resets state — expected; scenario reset reseeds from `scenarios.json`.
- Downloads do nothing in static mode — return `reply.download`/`reply.bytes` from `handle`
  instead of calling `window.open` directly; same-origin `window.open` calls under `apiBase` are
  intercepted.
- API requests reject with `{ code, params, detail }` — non-2xx responses and `PreviewApiError`
  surfaces this shape; check the adapter route and scenario seed.
- Dev server port busy — it tries the next free port up to 20 above the requested one; pass
  `--port 0` for an ephemeral port.

## Verification checklist before finishing

- `npm run preview` loads the shell with the plugin icon and title.
- Every navigation view and settings section renders.
- Locale/theme/viewport controls work, and preferences persist.
- Scenarios switch/reset with the expected seed data.
- Create/update/delete actions survive reload in dev and static builds.
- Export/download routes work in both dev and static builds.
- `npm run preview:build` succeeds and `dist/preview/` contains `preview.js`, CSS, font, icon,
  `index.html` and `.nojekyll`.
- Plugin tests and the framework preview checks pass.
