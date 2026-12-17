import { definePreview } from '@nemoking/hermes-plugin-preview'
import type { PreviewServices } from '@nemoking/hermes-plugin-preview'
import {
  createTestBackend,
  createTestServices,
  renderPreview,
} from '@nemoking/hermes-plugin-preview/testing'

const definition = definePreview({
  navigation: [{ id: 'v', label: 'V', items: [{ id: 'p', label: 'P', view: 'page' }] }],
  scenarios: [{ id: 'demo', label: 'Demo' }],
  render: ({ controls }) => String(controls.loading),
})

const markup: string = renderPreview(definition, { controls: { loading: 'app' } })
const services = createTestServices({
  rest: Object.assign(async () => ({}), {
    use: () => () => {},
  }) as unknown as PreviewServices['rest'],
})
void markup
void services
void createTestBackend(definition)
