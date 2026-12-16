import { isPlainObject } from '../core/utils.js'

/**
 * @typedef {Object} PreviewApiErrorOptions
 * @property {number} [status]
 * @property {Record<string, unknown>} [params]
 * @property {string | null} [detail]
 */

/**
 * Error contract shared by static backend adapters and the engine.
 */
export class PreviewApiError extends Error {
  /**
   * @param {string} code
   * @param {PreviewApiErrorOptions} [options]
   */
  constructor(code, { status = 400, params = {}, detail = null } = {}) {
    super(detail || code)
    this.name = 'PreviewApiError'
    this.code = code
    this.status = status
    this.params = params
    this.detail = detail
  }
}

/**
 * @template State
 * @typedef {Object} StaticBackendContext
 * @property {object} dataset
 * @property {string} scenario
 * @property {typeof reply} reply
 * @property {(code: string, options?: PreviewApiErrorOptions) => PreviewApiError} error
 * @property {{ clone: <T>(value: T) => T, now: () => Date }} helpers
 */

/**
 * @template State
 * @typedef {StaticBackendContext & {
 *   method: string,
 *   path: string,
 *   query: URLSearchParams,
 *   body: unknown,
 *   state: State,
 * }} StaticBackendHandlerContext
 */

/**
 * @typedef {Object} StaticBackendDefinitionInput
 * @property {number} [version]
 * @property {(scenario: string, ctx: StaticBackendContext) => unknown} reset
 * @property {(ctx: StaticBackendHandlerContext) => unknown} handle
 * @property {((state: unknown, fromVersion: number) => unknown) | null} [migrate]
 */

/**
 * @typedef {Object} StaticBackendDefinition
 * @property {true} __hermesStaticBackend
 * @property {number} version
 * @property {(scenario: string, ctx: StaticBackendContext) => unknown} reset
 * @property {(ctx: StaticBackendHandlerContext) => unknown} handle
 * @property {((state: unknown, fromVersion: number) => unknown) | null} migrate
 */

/**
 * Define and validate a static preview backend adapter.
 *
 * @param {StaticBackendDefinitionInput} [definition]
 * @returns {StaticBackendDefinition}
 */
export function defineStaticBackend(definition = {}) {
  if (!isPlainObject(definition)) {
    throw new Error('Static backend definition must be an object')
  }

  const {
    version = 1,
    reset,
    handle,
    migrate = null,
  } = /** @type {StaticBackendDefinitionInput} */ (definition)

  if (typeof version !== 'number' || !Number.isFinite(version) || version < 1) {
    throw new Error('Static backend "version" must be a positive number')
  }
  if (typeof reset !== 'function') {
    throw new Error('Static backend "reset" must be a function')
  }
  if (typeof handle !== 'function') {
    throw new Error('Static backend "handle" must be a function')
  }
  if (migrate !== null && migrate !== undefined && typeof migrate !== 'function') {
    throw new Error('Static backend "migrate" must be a function or null')
  }

  return Object.freeze({
    __hermesStaticBackend: true,
    version,
    reset,
    handle,
    migrate: typeof migrate === 'function' ? migrate : null,
  })
}
