import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ReportsPage from '~/pages/reports.vue'
import { createApiClient } from '~/utils/apiClient'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'

const mockRoute = reactive<{ query: Record<string, string> }>({
  query: {},
})

const mockRouterReplace = vi.fn(async (target: { query?: Record<string, string> }) => {
  mockRoute.query = { ...(target.query ?? {}) }
})

const accessTokenRef = ref<string | null>('mock-administrator')

let activeApiClient = createApiClient({
  mode: 'mock',
  getAccessToken: () => accessTokenRef.value,
  mockTransport: mockApiTransport,
})

const runtimeConfig = {
  public: {
    apiBaseUrl: 'https://api.example.test',
    apiMode: 'mock',
  },
}

Object.assign(globalThis, {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  useRoute: () => mockRoute,
  useRouter: () => ({
    replace: mockRouterReplace,
  }),
  useRuntimeConfig: () => runtimeConfig,
  useApiClient: () => activeApiClient,
  useAuthSession: () => ({
    accessToken: accessTokenRef,
    role: ref('administrator'),
    isAuthenticated: ref(true),
  }),
})

const UiDatePickerStub = {
  props: ['modelValue', 'label', 'testId', 'invalid'],
  emits: ['update:modelValue', 'change'],
  template: `
    <input
      :data-testid="testId"
      :aria-label="label"
      :value="modelValue"
      @input="$emit('update:modelValue', $event.target.value); $emit('change', $event.target.value)"
    />
  `,
}

function mountPage() {
  return mount(ReportsPage, {
    global: {
      stubs: {
        UiDatePicker: UiDatePickerStub,
      },
    },
  })
}

describe('ReportsPage (/reports)', () => {
  const createdBlobs: Blob[] = []
  let originalCreateObjectURL: typeof URL.createObjectURL | undefined
  let originalRevokeObjectURL: typeof URL.revokeObjectURL | undefined

  beforeEach(() => {
    resetMockApiState()
    createdBlobs.length = 0
    mockRoute.query = {
      date_from: '2026-09-01',
      date_to: '2026-12-06',
    }
    mockRouterReplace.mockClear()
    accessTokenRef.value = 'mock-administrator'
    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => accessTokenRef.value,
      mockTransport: mockApiTransport,
    })

    originalCreateObjectURL = URL.createObjectURL
    originalRevokeObjectURL = URL.revokeObjectURL
    URL.createObjectURL = vi.fn((blob: Blob) => {
      createdBlobs.push(blob)
      return 'blob:mock-report'
    })
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    resetMockApiState()
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL
    vi.restoreAllMocks()
  })

  it('renders Contributors, Approved in range, breakdown tables, and strict <5 suppression without inferring totalObservations', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('[data-testid="reports-sample-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="kpi-contributors"]').text()).toContain('38')
    expect(wrapper.find('[data-testid="kpi-approved"]').text()).toContain('71')
    expect(wrapper.find('[data-testid="kpi-total-observations"]').exists()).toBe(false)

    // <5 suppression across status, category, and month tables
    expect(wrapper.find('[data-testid="status-row-withdrawn"]').text()).toContain('<5')
    expect(wrapper.find('[data-testid="category-row-other"]').text()).toContain('<5')
    expect(wrapper.find('[data-testid="month-row-2026-12"]').text()).toContain('<5')

    // Suppressed month uses muted dashed track rather than a filled proportional bar
    expect(
      wrapper.find('[data-testid="month-row-2026-12"] [data-testid="month-bar-suppressed"]').exists(),
    ).toBe(true)
    expect(
      wrapper.find('[data-testid="month-row-2026-12"] [data-testid="month-bar-fill"]').exists(),
    ).toBe(false)
    expect(
      wrapper.find('[data-testid="month-row-2026-11"] [data-testid="month-bar-fill"]').exists(),
    ).toBe(true)
  })

  it('rejects an inverted date range before calling the API and disables CSV export', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="report-date-from"]').setValue('2026-12-10')
    await flushPromises()

    expect(wrapper.find('[data-testid="reports-range-error"]').text()).toContain(
      'Start date must be on or before the end date.',
    )
    expect(
      (wrapper.find('[data-testid="export-csv-btn"]').element as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('exports a thresholded CSV preserving <5 cells verbatim in mock mode', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="export-csv-btn"]').trigger('click')
    await flushPromises()

    expect(createdBlobs.length).toBe(1)
    const exportedText = await createdBlobs[0]!.text()
    expect(exportedText).toContain('section,bucket,count')
    expect(exportedText).toContain('status,Withdrawn,<5')
    expect(exportedText).toContain('category,Other,<5')
    expect(exportedText).toContain('month,2026-12,<5')
    expect(wrapper.find('[data-testid="reports-export-banner"]').text()).toContain(
      'CSV export downloaded',
    )
  })

  it('uses server-first GET /v1/reports/export.csv in live mode and falls back to client CSV on 404', async () => {
    const liveFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/v1/reports/export.csv')) {
        return new Response('Not found', { status: 404 })
      }
      return new Response(
        JSON.stringify({
          data: {
            dateFrom: '2026-09-01',
            dateTo: '2026-12-06',
            totalContributors: 38,
            totalObservations: 124,
            byStatus: {
              approved: 71,
              pending: 22,
              claimed: 14,
              needs_changes: 9,
              rejected: 6,
              withdrawn: '<5',
            },
            byCategory: {
              bird: 48,
              insect: 27,
              mammal: 19,
              reptile: 16,
              amphibian: 11,
              other: '<5',
            },
            byMonth: [{ month: '2026-12', count: '<5' }],
          },
          feedback: { opCode: 'REPORT_GENERATED', message: 'Report generated.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    vi.stubGlobal('fetch', liveFetch)
    activeApiClient = createApiClient({
      mode: 'live',
      baseUrl: 'https://api.example.test',
      getAccessToken: () => 'live-admin-token',
      fetchImpl: liveFetch as unknown as typeof fetch,
    })

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('[data-testid="reports-sample-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="kpi-total-observations"]').text()).toContain('124')

    await wrapper.find('[data-testid="export-csv-btn"]').trigger('click')
    await flushPromises()

    expect(liveFetch).toHaveBeenCalledWith(
      'https://api.example.test/v1/reports/export.csv?date_from=2026-09-01&date_to=2026-12-06',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Accept: 'text/csv',
          Authorization: 'Bearer mock-administrator',
        }),
      }),
    )
    expect(createdBlobs.length).toBe(1)
    expect(await createdBlobs[0]!.text()).toContain('month,2026-12,<5')
  })
})
