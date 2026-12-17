import { existsSync } from 'node:fs'
import { join } from 'node:path'
import * as esbuild from 'esbuild'

export async function loadStaticBackend(root) {
  const entry = join(root, 'preview', 'static-backend.js')
  if (!existsSync(entry)) {
    throw new Error(
      `Preview config: missing preview/static-backend.js for backend.runtime "static"`
    )
  }
  const frameworkUrl = new URL('../../browser/index.js', import.meta.url).href
  let result
  try {
    result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      sourcemap: false,
      logLevel: 'silent',
      plugins: [
        {
          name: 'framework-external',
          setup(build) {
            build.onResolve({ filter: /^@nemoking\/hermes-plugin-preview(\/browser)?$/ }, () => ({
              path: frameworkUrl,
              external: true,
            }))
          },
        },
      ],
    })
  } catch (error) {
    const message = error && error.errors ? error.errors.map((item) => item.text).join('; ') : ''
    throw new Error(`Preview config: could not load static backend: ${message || error.message}`)
  }
  const output = result.outputFiles && result.outputFiles[0]
  if (!output) throw new Error('Preview config: static backend build produced no output')
  const url = `data:text/javascript;base64,${Buffer.from(output.text).toString('base64')}`
  let mod
  try {
    mod = await import(url)
  } catch (error) {
    throw new Error(`Preview config: could not load static backend: ${error.message}`)
  }
  const backend = mod.default
  if (!backend || typeof backend.reset !== 'function' || typeof backend.handle !== 'function') {
    throw new Error('Preview config: static backend must export a defineStaticBackend definition')
  }
  return backend
}
