import type { ReactNode } from 'react'
import type {
  PreviewDefinition,
  PreviewRenderContext,
  PreviewServices,
  StaticEngine,
} from './index.d.ts'

export interface RenderPreviewOptions {
  route?: { view?: string; section?: string; params?: Record<string, string> }
  controls?: Record<string, unknown>
  scenario?: string
  locale?: string
  services?: Partial<PreviewServices>
}

export function createTestServices(overrides?: Partial<PreviewServices>): PreviewServices
export function renderPreview(definition: PreviewDefinition, options?: RenderPreviewOptions): string

export interface TestBackendOptions {
  dataset?: { scenarios: Record<string, unknown> }
  scenario?: string
  config?: Record<string, unknown>
  storage?: {
    getItem(key: string): string | null
    setItem(key: string, value: string): void
    removeItem(key: string): void
  }
}

export interface TestBackend {
  engine: StaticEngine
  request<T = unknown>(path: string, options?: { method?: string; body?: unknown }): Promise<T>
  reset(scenario?: string): Promise<void>
  state(): Promise<{ scenario: string }>
}

export function createTestBackend(
  definition: PreviewDefinition,
  options?: TestBackendOptions
): Promise<TestBackend>

export type PreviewRenderNode = ReactNode
export type PreviewRenderContextValue = PreviewRenderContext
