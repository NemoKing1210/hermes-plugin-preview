import {
  Codicon,
  DEFAULT_LOCALES,
  PreviewApiError,
  configureSdk,
  createStaticEngine,
  hostLog,
  definePreview,
  defineStaticBackend,
  icons,
  reply,
  translate,
  useMutation,
  useQuery,
} from '@nemoking/hermes-plugin-preview'
import type {
  PreviewControl,
  PreviewLifecycleHooks,
  PreviewServices,
  PreviewState,
  StaticBackendContext,
  StaticBackendHandlerContext,
} from '@nemoking/hermes-plugin-preview'

interface State {
  items: Array<{ id: number; name: string }>
}

const backend = defineStaticBackend<State>({
  version: 1,
  reset(scenario: string, ctx: StaticBackendContext): State {
    const datasets = ctx.dataset.scenarios as Record<string, Partial<State>>
    const seed = datasets[scenario] || datasets.demo || { items: [] }
    return ctx.helpers.clone({ items: seed.items || [] })
  },
  handle(ctx: StaticBackendHandlerContext<State>) {
    if (ctx.method === 'GET' && ctx.path === '/items') return { items: ctx.state.items }
    if (ctx.method === 'GET' && ctx.path === '/export') {
      return reply.download('items.json', 'application/json', JSON.stringify(ctx.state.items))
    }
    if (ctx.method === 'GET' && ctx.path === '/bad') {
      throw new PreviewApiError('bad_request', { status: 400, params: { field: 'name' } })
    }
    return reply.status(404, {
      code: 'not_found',
      params: {},
      detail: null,
    })
  },
})

const controls: PreviewControl[] = [
  {
    id: 'loading',
    type: 'select',
    label: 'Loading target',
    description: 'Request kept pending',
    options: [
      { value: 'none', label: 'Off' },
      { value: 'app', label: 'App' },
    ],
  },
]

const states: PreviewState[] = [
  {
    id: 'loading-app',
    label: 'App loading',
    controls: { loading: 'app' },
    route: { view: 'page', section: 'general' },
    scenario: 'demo',
  },
]

const definition = definePreview({
  navigation: [
    {
      id: 'main',
      label: 'Main',
      items: [
        {
          id: 'home',
          label: 'Home',
          view: 'page',
          section: 'general',
          icon: icons.Layers3,
          params: { tab: 'main' },
          badge: () => 'new',
          visibleWhen: { control: 'loading', equals: 'app' },
        },
        { id: 'custom', label: 'Custom', view: 'page', icon: 'Custom' },
      ],
    },
  ],
  scenarios: [{ id: 'demo', label: 'Demo' }],
  locales: DEFAULT_LOCALES,
  staticBackend: backend,
  controls,
  states,
  shell: {
    toolbar: [
      {
        id: 'tool',
        component: ({ controls, setLocale }) => {
          void controls.loading
          setLocale('en')
          return null
        },
      },
    ],
  },
  setup(services: PreviewServices): PreviewLifecycleHooks {
    services.storage.setItem('key', 'value')
    services.controls.set('loading', 'app')
    void services.controls.getAll().loading
    void services.rest<{ items: Array<{ id: number; name: string }> }>('/items', { method: 'GET' })
    services.host.notify({ kind: 'info', message: 'ready' })
    services.timers.setInterval(() => {}, 1000)
    services.rest.use(async (request, next) => {
      if (request.path === '/overview') throw new Error('pending')
      return next(request)
    })
    void services.network.list()
    services.network.replay('request-1')
    services.clock.setOffset(60000)
    void services.clock.now()
    services.events.on('ready', () => {})
    services.events.emit('ready', { ok: true })
    void services.files.pick({ multiple: true })
    void services.hostLog.list()
    services.storage.setJSON('key', { ok: true })
    void services.storage.getJSON('key', {})
    return {
      onRouteChange(route) {
        void route.view
      },
      onControlChange(payload) {
        void payload.id
      },
      onStateChange(payload) {
        void payload.state?.id
      },
    }
  },
  render({ services, controls: values, setControl, resetControls, params }) {
    void params?.tab
    void setControl('loading', 'app')
    void resetControls('loading')
    return `${services.config.title}:${translate('en', 'hello')}:${String(values.loading)}`
  },
})

configureSdk({
  bundles: { en: { hello: 'Hello' } },
  icons: { Custom: ['M0 0h24v24H0z'] },
  host: { openExternal: () => true },
})

const engine = createStaticEngine<State>({ backend })
void engine.state()

const codicon = Codicon({ name: 'search', size: 14 })
void hostLog.list()
void definition
void codicon
function HookProbe() {
  const query = useQuery({ queryKey: ['items'], queryFn: async () => [1] })
  const mutation = useMutation({ mutationFn: async (value: number) => value * 2 })
  void query.isFetching
  void mutation.isPending
}
