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

export interface PreviewNavigationContext {
  controls: Record<string, unknown>
  scenario: string
  route: PreviewRoute
  [key: string]: unknown
}

export interface NavigationItem {
  id: string
  label: string | ((ctx: PreviewNavigationContext) => string)
  view: string
  section?: string
  params?: Record<string, string | number | boolean>
  visibleWhen?: PreviewConditionInput
  disabledWhen?: PreviewConditionInput
  badge?: string | number | ((ctx: PreviewNavigationContext) => string | number | null | undefined)
  description?: string | ((ctx: PreviewNavigationContext) => string)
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

export interface PreviewRestRequest {
  path: string
  method: string
  body?: unknown
}

export type PreviewRestMiddleware = (
  request: PreviewRestRequest,
  next: (request?: PreviewRestRequest) => Promise<unknown>
) => Promise<unknown>

export interface PreviewRest {
  <T = unknown>(path: string, options?: PreviewRestOptions): Promise<T>
  use(middleware: PreviewRestMiddleware): () => void
}

export interface PreviewNetworkEntry {
  id: string
  path: string
  method: string
  body?: unknown
  startedAt: number
  durationMs: number
  status: 'pending' | 'ok' | 'error'
  result?: unknown
  error?: unknown
}

export interface PreviewNetworkLog {
  list(): PreviewNetworkEntry[]
  get(id: string): PreviewNetworkEntry | undefined
  clear(): void
  subscribe(listener: () => void): () => void
  atom: PreviewAtom<PreviewNetworkEntry[]>
  replay(id: string): Promise<unknown> | undefined
}

export interface PreviewClock {
  offsetMs(): number
  setOffset(ms: number | string): void
  advance(ms: number | string): void
  reset(): void
  now(): Date
  atom: PreviewAtom<number>
}

export interface PreviewSimulationRule {
  path: string
  method?: string | null
  delayMs?: number | null
  hang?: boolean
  status?: number
  code?: string
  params?: Record<string, unknown>
  detail?: string | null
}

export interface PreviewSimulationConfig {
  delayMs: number
  rules: PreviewSimulationRule[]
}

export interface PreviewHost {
  notify(options: { kind?: string; message?: string }): void
  navigate(path: string): void
  openExternal(url: string): boolean
}

export interface PreviewQueryClient {
  invalidateQueries(filters?: { queryKey?: unknown }): Promise<unknown>
  setQueryData<T>(key: unknown, updater: T | ((previous: T | undefined) => T)): T
  getQueryData<T = unknown>(key: unknown): T | undefined
  removeQueries(filters?: { queryKey?: unknown }): void
  clear(): void
}

export interface PreviewStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void | boolean
  removeItem(key: string): void
  keys(): string[]
  getJSON<T = unknown>(key: string, fallback?: T): T
  setJSON(key: string, value: unknown): boolean
  clear(prefix?: string): void
}

export interface PreviewEventBus {
  on(type: string, listener: (payload: unknown) => void): () => void
  once(type: string, listener: (payload: unknown) => void): () => void
  emit(type: string, payload?: unknown): void
  listenerCount(type: string): number
  clear(): void
}

export interface PreviewFileInfo {
  name: string
  size: number
  type: string
  text(): Promise<string>
}

export interface PreviewFilesService {
  pick(options?: { accept?: string; multiple?: boolean }): Promise<PreviewFileInfo[]>
  download(filename: string, contentType: string, content: string | ArrayBufferView): boolean
}

export interface PreviewHostLogEntry {
  id: string
  kind: 'notify' | 'navigate' | 'openExternal'
  args: unknown[]
  at: number
}

export interface PreviewHostLog {
  list(): PreviewHostLogEntry[]
  clear(): void
  subscribe(listener: () => void): () => void
  atom: PreviewAtom<PreviewHostLogEntry[]>
}

export interface PreviewQueryOptions<T = unknown> {
  queryKey: unknown
  queryFn: () => Promise<T> | T
  enabled?: boolean
  refetchInterval?: number | ((ctx: { state: { data: T | undefined } }) => number | undefined)
  initialData?: T
  staleTime?: number
  retry?: number
  retryDelay?: number
}

export interface PreviewMutationOptions<TData = unknown, TVariables = unknown> {
  mutationFn: (variables: TVariables) => Promise<TData> | TData
  onSuccess?: (data: TData, variables: TVariables) => void | Promise<void>
  onError?: (error: unknown, variables: TVariables) => void | Promise<void>
  onSettled?: (
    data: TData | undefined,
    error: unknown,
    variables: TVariables
  ) => void | Promise<void>
}

export interface PreviewMutationResult<TData = unknown, TVariables = unknown> {
  mutate(variables: TVariables): void
  mutateAsync(variables: TVariables): Promise<TData>
  data: TData | undefined
  error: unknown
  isPending: boolean
  isSuccess: boolean
  reset(): void
}

export function useQuery<T = unknown>(
  options: PreviewQueryOptions<T>
): {
  data: T | undefined
  error: unknown
  isPending: boolean
  isFetching: boolean
  refetch(): Promise<T | undefined>
}
export function useMutation<TData = unknown, TVariables = unknown>(
  options: PreviewMutationOptions<TData, TVariables>
): PreviewMutationResult<TData, TVariables>
export const hostLog: PreviewHostLog
export function resetHostLog(): void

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
  runtime: 'python' | 'static'
}

export interface PreviewPreferences {
  theme: 'light' | 'dark' | 'system'
  accent: string
  textSize: number
  width: number | 'full'
  height: number | 'fit'
  zoom: number
  background: 'plain' | 'dots' | 'grid'
  frame: boolean
  windowRadius: number
  rtl: boolean
  reducedMotion: boolean
  locale: string
  view: string
  section: string
  params: Record<string, string>
  sidebar: boolean
  controls: boolean
  sidebarWidth: number
  controlsWidth: number
}

export interface PreviewFeatureFlags {
  canvasWidth: boolean
  canvasHeight: boolean
  zoom: boolean
  background: boolean
  frame: boolean
  windowRadius: boolean
  orientation: boolean
  rtl: boolean
  reducedMotion: boolean
  appearance: boolean
  locale: boolean
  scenario: boolean
  scenarioReset: boolean
  network: boolean
}

export interface PreviewThemeAccent {
  id: string
  label: string
  color: string
  light: string
  dark: string
}

export interface PreviewThemeConfig {
  light: Record<string, string>
  dark: Record<string, string>
  accents: PreviewThemeAccent[]
}

export interface PreviewViewportPreset {
  id: string
  label: string
  value: number | 'full' | 'fit'
  hint?: string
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
  simulation: PreviewSimulationConfig
  defaults: Partial<PreviewPreferences>
  features: Partial<PreviewFeatureFlags>
  theme: Partial<PreviewThemeConfig>
  viewports: { widths?: PreviewViewportPreset[]; heights?: PreviewViewportPreset[] }
  pseudoLocale: boolean
  previewDir: string
  previewEntry: string
}

export type PreviewControlType =
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'text'
  | 'textarea'
  | 'number'
  | 'slider'
  | 'color'
  | 'date'
  | 'time'
  | 'chips'
  | 'json'
  | 'file'
  | 'action'
  | 'status'
  | 'separator'
  | 'heading'
  | 'callout'
  | 'custom'

export interface PreviewControlOption {
  value: string | number | boolean
  label?: string
  description?: string
  disabled?: boolean
  icon?: string
}

export interface PreviewCondition {
  control?: string
  equals?: unknown
  notEquals?: unknown
  in?: readonly unknown[]
  all?: readonly (
    PreviewCondition | ((values: Record<string, unknown>, ctx?: unknown) => boolean)
  )[]
  any?: readonly (
    PreviewCondition | ((values: Record<string, unknown>, ctx?: unknown) => boolean)
  )[]
}

export type PreviewConditionInput =
  PreviewCondition | ((values: Record<string, unknown>, ctx?: unknown) => boolean)

export interface PreviewControl {
  id: string
  type: PreviewControlType
  label: string
  description?: string
  hint?: string
  group?: string
  order?: number
  persist?: boolean
  defaultValue?: unknown
  defaultsByScenario?: Record<string, unknown>
  options?: readonly (PreviewControlOption | string)[]
  min?: number
  max?: number
  step?: number
  rows?: number
  maxLength?: number
  unit?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  visibleWhen?: PreviewConditionInput
  disabledWhen?: PreviewConditionInput
  validate?: (value: unknown, ctx?: unknown) => string | null
  format?: (value: unknown, ctx?: unknown) => string
  onClick?: (ctx: Record<string, unknown>) => unknown
  component?: ComponentType<Record<string, unknown>>
}

export interface PreviewStateRoute {
  view: string
  section?: string
}

export interface PreviewState {
  id: string
  label: string
  description?: string
  icon?: string
  controls?: Record<string, unknown> | null
  route?: PreviewStateRoute | null
  scenario?: string | null
  onSelect?: (ctx: Record<string, unknown>) => unknown
}

export interface PreviewAtom<T> {
  get(): T
  set(next: T | ((previous: T) => T)): void
  subscribe(listener: () => void): () => void
}

export interface PreviewControlResult {
  ok: boolean
  value?: unknown
  error?: string
}

export interface PreviewControlsService {
  get(id: string): unknown
  getAll(): Record<string, unknown>
  set(id: string, value: unknown): PreviewControlResult
  reset(id?: string): { ok: boolean; values: Record<string, unknown> }
  subscribe(listener: () => void): () => void
  atom: PreviewAtom<Record<string, unknown>>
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
  controls: PreviewControlsService
  network: PreviewNetworkLog
  clock: PreviewClock
  events: PreviewEventBus
  files: PreviewFilesService
  hostLog: PreviewHostLog
}

export interface PreviewRoute {
  view: string
  section?: string
  params?: Record<string, string>
}

export interface PreviewRenderContext extends PreviewRoute {
  services: PreviewServices
  controls: Record<string, unknown>
  setControl(id: string, value: unknown): PreviewControlResult
  resetControls(id?: string): { ok: boolean; values: Record<string, unknown> }
}

export interface PreviewLifecycleHooks {
  onLocaleChange?(locale: string, services: PreviewServices): void | Promise<void>
  onRouteChange?(route: PreviewRoute, services: PreviewServices): void | Promise<void>
  onScenarioChange?(scenario: string, services: PreviewServices): void | Promise<void>
  onControlChange?(
    payload: { id: string; value: unknown; previous: unknown; values: Record<string, unknown> },
    services: PreviewServices
  ): void | Promise<void>
  onStateChange?(
    payload: {
      state: PreviewState | null
      controls: Record<string, unknown>
      route: PreviewStateRoute | null
      scenario: string
    },
    services: PreviewServices
  ): void | Promise<void>
}

export interface PreviewSlotEntry {
  id: string
  component: ComponentType<PreviewSlotContext>
  order?: number
}

export interface PreviewSlotContext extends PreviewNavigationContext {
  services: PreviewServices
  config: PreviewResolvedConfig
  controls: Record<string, unknown>
  setControl(id: string, value: unknown): PreviewControlResult
  resetControls(id?: string): { ok: boolean; values: Record<string, unknown> }
  setLocale(locale: string): void
}

export interface PreviewPanelTab {
  id: string
  label: string | ((ctx: PreviewSlotContext) => string)
  component: ComponentType<PreviewSlotContext & { tab: { id: string; label: string } }>
  icon?: PreviewIcon | string
  order?: number
}

export interface PreviewShellSlots {
  toolbar: readonly PreviewSlotEntry[]
  controlsBefore: readonly PreviewSlotEntry[]
  controlsAfter: readonly PreviewSlotEntry[]
  sidebarFooter: readonly PreviewSlotEntry[]
  sidebarTabs: readonly PreviewPanelTab[]
  controlsTabs: readonly PreviewPanelTab[]
}

export interface PreviewShellInput {
  toolbar?: readonly PreviewSlotEntry[]
  controlsBefore?: readonly PreviewSlotEntry[]
  controlsAfter?: readonly PreviewSlotEntry[]
  sidebarFooter?: readonly PreviewSlotEntry[]
  sidebarTabs?: readonly PreviewPanelTab[]
  controlsTabs?: readonly PreviewPanelTab[]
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
  controls?: readonly PreviewControl[]
  states?: readonly PreviewState[]
  shell?: PreviewShellInput
}

export interface PreviewDefinition extends PreviewDefinitionInput {
  readonly __preview: true
  readonly locales: readonly PreviewLocale[]
  readonly styles: readonly string[]
  readonly i18n: Record<string, unknown>
  readonly setup: (services: PreviewServices) => PreviewLifecycleHooks | void
  readonly sdk: SdkConfigOptions
  readonly staticBackend: StaticBackendDefinition<unknown> | null
  readonly controls: readonly PreviewControl[]
  readonly states: readonly PreviewState[]
  readonly shell: PreviewShellSlots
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
