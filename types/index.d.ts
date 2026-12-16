import type { ComponentType, CSSProperties, ReactElement, ReactNode } from 'react'

export type PreviewLocale = readonly [id: string, label: string]
export const DEFAULT_LOCALES: readonly PreviewLocale[]

export interface PreviewIconProps {
  size?: number | string
  className?: string
  style?: CSSProperties
  [key: string]: unknown
}

export type PreviewIcon = ComponentType<PreviewIconProps>

export interface CodiconProps {
  name: string
  size?: number | string
  spinning?: boolean
  className?: string
  style?: CSSProperties
  [key: string]: unknown
}

export function Codicon(props: CodiconProps): ReactElement
export const icons: Record<string, PreviewIcon>
export function translate(locale: string, key: string): string

export interface SdkConfigOptions {
  bundles?: Record<string, unknown>
  host?: Partial<PreviewHost> & Record<string, unknown>
  icons?: Record<string, PreviewIcon | readonly string[] | { paths: readonly string[] }>
}

export function configureSdk(options?: SdkConfigOptions): void

export interface NavigationItem {
  id: string
  label: string
  view: string
  section?: string
  icon?: PreviewIcon | string
}

export interface NavigationGroup {
  id: string
  label: string
  nested?: boolean
  items: readonly NavigationItem[]
}

export interface PreviewScenario {
  id: string
  label?: string
  description?: string
}

export interface PreviewRestOptions {
  method?: string
  body?: unknown
}

export interface PreviewRest {
  <T = unknown>(path: string, options?: PreviewRestOptions): Promise<T>
}

export interface PreviewHost {
  notify(options: { kind?: string; message?: string }): void
  navigate(path: string): void
  openExternal(url: string): boolean
}

export interface PreviewQueryClient {
  invalidateQueries(filters?: { queryKey?: unknown }): Promise<unknown>
  setQueryData<T>(key: unknown, updater: T | ((previous: T | undefined) => T)): T
}

export interface PreviewStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface PreviewClipboard {
  writeText(text: string): Promise<boolean>
}

export interface PreviewTimers {
  setInterval(fn: () => void, ms: number): () => void
}

export interface PreviewStylesService {
  inject(css: string): () => void
}

export interface PreviewOs {
  openExternal(url: string): boolean
  writeClipboard(text: string): Promise<boolean>
}

export interface PreviewBackendConfig {
  adapter: string
  command: string[] | null
}

export interface PreviewResolvedConfig {
  root: string
  pluginId: string
  title: string
  subtitle: string
  icon: string
  iconFile: string
  apiBase: string
  storageKey: string
  backend: PreviewBackendConfig
  previewDir: string
  previewEntry: string
}

export interface PreviewServices {
  rest: PreviewRest
  host: PreviewHost
  icons: Record<string, PreviewIcon>
  queryClient: PreviewQueryClient
  config: PreviewResolvedConfig
  storage: PreviewStorage
  clipboard: PreviewClipboard
  timers: PreviewTimers
  os: PreviewOs
  styles: PreviewStylesService
}

export interface PreviewRoute {
  view: string
  section?: string
}

export interface PreviewRenderContext extends PreviewRoute {
  services: PreviewServices
}

export interface PreviewLifecycleHooks {
  onLocaleChange?(locale: string, services: PreviewServices): void | Promise<void>
  onRouteChange?(route: PreviewRoute, services: PreviewServices): void | Promise<void>
  onScenarioChange?(scenario: string, services: PreviewServices): void | Promise<void>
}

export interface PreviewDefinitionInput {
  navigation: readonly NavigationGroup[]
  scenarios: readonly PreviewScenario[]
  render(context: PreviewRenderContext): ReactNode
  locales?: readonly PreviewLocale[]
  styles?: readonly string[]
  i18n?: Record<string, unknown>
  setup?: (services: PreviewServices) => PreviewLifecycleHooks | void
  sdk?: SdkConfigOptions
  staticBackend?: StaticBackendDefinition<unknown> | null
}

export interface PreviewDefinition extends PreviewDefinitionInput {
  readonly __preview: true
  readonly locales: readonly PreviewLocale[]
  readonly styles: readonly string[]
  readonly i18n: Record<string, unknown>
  readonly setup: (services: PreviewServices) => PreviewLifecycleHooks | void
  readonly sdk: SdkConfigOptions
  readonly staticBackend: StaticBackendDefinition<unknown> | null
}

export function definePreview(definition: PreviewDefinitionInput): PreviewDefinition

export interface PreviewApiErrorOptions {
  status?: number
  params?: Record<string, unknown>
  detail?: string | null
}

export class PreviewApiError extends Error {
  readonly code: string
  readonly status: number
  readonly params: Record<string, unknown>
  readonly detail: string | null
  constructor(code: string, options?: PreviewApiErrorOptions)
}

export interface PreviewReplyDownload {
  readonly __previewReply: 'download' | 'bytes'
  readonly filename: string
  readonly contentType: string
  readonly content: string | ArrayBufferView
}

export interface PreviewReplyStatus {
  readonly __previewReply: 'status'
  readonly status: number
  readonly body: unknown
  readonly headers: Record<string, string>
}

export type PreviewReplyResult = PreviewReplyDownload | PreviewReplyStatus

export interface PreviewReplyConstructors {
  download(
    filename: string,
    contentType: string,
    content: string | ArrayBufferView
  ): PreviewReplyDownload
  bytes(
    contentType: string,
    content: string | ArrayBufferView,
    filename?: string
  ): PreviewReplyDownload
  status(status: number, body?: unknown, headers?: Record<string, string>): PreviewReplyStatus
}

export const reply: PreviewReplyConstructors

export interface PreviewDataset {
  scenarios: Record<string, unknown>
}

export interface StaticBackendHelpers {
  clone<T>(value: T): T
  now(): Date
}

export interface StaticBackendContext {
  dataset: PreviewDataset
  scenario: string
  reply: PreviewReplyConstructors
  error(code: string, options?: PreviewApiErrorOptions): PreviewApiError
  helpers: StaticBackendHelpers
}

export interface StaticBackendHandlerContext<
  State = Record<string, unknown>,
> extends StaticBackendContext {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
  state: State
}

export interface StaticBackendDefinitionInput<State = Record<string, unknown>> {
  version?: number
  reset(scenario: string, ctx: StaticBackendContext): State | Promise<State>
  handle(ctx: StaticBackendHandlerContext<State>): unknown | Promise<unknown>
  migrate?: ((state: unknown, fromVersion: number) => State | Promise<State>) | null
}

export interface StaticBackendDefinition<State = Record<string, unknown>> {
  readonly __hermesStaticBackend: true
  readonly version: number
  reset(scenario: string, ctx: StaticBackendContext): State | Promise<State>
  handle(ctx: StaticBackendHandlerContext<State>): unknown | Promise<unknown>
  readonly migrate: ((state: unknown, fromVersion: number) => State | Promise<State>) | null
}

export function defineStaticBackend<State = Record<string, unknown>>(
  definition: StaticBackendDefinitionInput<State>
): StaticBackendDefinition<State>

export interface StaticEngineConfig {
  storageKey?: string
  apiBase?: string
}

export interface StaticEngineStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface StaticEngineOptions<State = Record<string, unknown>> {
  backend: StaticBackendDefinition<State>
  config?: StaticEngineConfig
  dataset?: Partial<PreviewDataset>
  scenarios?: ReadonlyArray<string | { id: string }>
  storage?: StaticEngineStorage | null
  download?: (payload: {
    filename: string
    contentType: string
    content: string | ArrayBufferView
  }) => unknown
  now?: () => Date
}

export interface StaticEngine {
  state(): Promise<{ scenario: string }>
  reset(scenario?: string): Promise<void>
  request<T = unknown>(path: string, options?: PreviewRestOptions): Promise<T>
}

export function createStaticEngine<State = Record<string, unknown>>(
  options: StaticEngineOptions<State>
): StaticEngine
