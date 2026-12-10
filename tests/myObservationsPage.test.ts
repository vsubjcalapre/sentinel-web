import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MyObservationsPage from '~/pages/my-observations.vue'
import { createApiClient, type ApiTransport } from '~/utils/apiClient'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'

const mockRoute = reactive<{ query: Record<string, string> }>({
  query: {},
})

const mockRouterReplace = vi.fn(async (target: { query?: Record<string, string> }) => {
  mockRoute.query = { ...(target.query ?? {}) }
})

const needsConsentRef = ref(false)

let activeApiClient = createApiClient({
  mode: 'mock',
  getAccessToken: () => 'mock-contributor',
  mockTransport: mockApiTransport,
})

Object.assign(globalThis, {
  ref,
  computed,
  watch,
  useId,
  onMounted,
  onBeforeUnmount,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  useRoute: () => mockRoute,
  useRouter: () => ({
    replace: mockRouterReplace,
  }),
  useApiClient: () => activeApiClient,
  useAuthSession: () => ({
    needsConsent: needsConsentRef,
    isAuthenticated: ref(true),
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

const ClientOnlyStub = {
  template: '<div><slot /></div>',
}

const MapLocationPickerMapStub = {
  props: ['location', 'defaultCenter'],
  emits: ['select'],
  template: '<div data-testid="location-picker-stub" />',
}

function mountPage() {
  return mount(MyObservationsPage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
        ClientOnly: ClientOnlyStub,
        MapLocationPickerMap: MapLocationPickerMapStub,
      },
    },
  })
}

describe('MyObservationsPage (/my-observations)', () => {
  beforeEach(() => {
    resetMockApiState()
    mockRoute.query = {}
    mockRouterReplace.mockClear()
    needsConsentRef.value = false
    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-contributor',
      mockTransport: mockApiTransport,
    })
  })

  afterEach(() => {
    resetMockApiState()
    vi.useRealTimers()
  })

  it('displays status badges, Reviewer reason, Exact Location, and strict AI suggestion disclaimer', async () => {
    const wrapper = mountPage()
    await flushPromises()

    // First item (newest: obs-mine-001 in needs_changes) is selected by default
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Needs Changes')
    expect(wrapper.find('[data-testid="detail-title"]').text()).toBe('Rufous Hornbill')
    expect(wrapper.find('[data-testid="detail-reviewer-reason"]').text()).toContain(
      'Please add a photo that shows the head and bill clearly',
    )
    expect(wrapper.find('[data-testid="detail-exact-location"]').text()).toContain(
      '10.7461, 124.7984 (±12 m)',
    )
    expect(wrapper.find('[data-testid="detail-sensitive-badge"]').exists()).toBe(true)

    // AI Analysis disclaimer must strictly be "AI-assisted suggestion — not verified"
    expect(wrapper.find('[data-testid="detail-ai-disclaimer"]').text()).toBe(
      'AI-assisted suggestion — not verified',
    )
    expect(wrapper.find('[data-testid="detail-ai-suggestions"]').text()).toContain('Rufous Hornbill')
    expect(wrapper.find('[data-testid="detail-ai-suggestions"]').text()).toContain('87% match')
  })

  it('enforces status-based action gating across Needs Changes, Submitted, Under Review, Approved, and Rejected', async () => {
    const wrapper = mountPage()
    await flushPromises()

    // Needs Changes: both Edit and Withdraw are available
    expect(wrapper.find('[data-testid="edit-resubmit-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="withdraw-btn"]').exists()).toBe(true)

    // Submitted (obs-mine-002): Edit is hidden, Withdraw is available
    await wrapper.find('[data-testid="observation-row-obs-mine-002"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Submitted')
    expect(wrapper.find('[data-testid="edit-resubmit-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="withdraw-btn"]').exists()).toBe(true)

    // Under Review / Claimed (obs-mine-003): Edit is hidden, Withdraw is disabled/hidden with locked note
    await wrapper.find('[data-testid="observation-row-obs-mine-003"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Under Review')
    expect(wrapper.find('[data-testid="edit-resubmit-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="withdraw-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="withdraw-locked-note"]').exists()).toBe(true)

    // Approved (obs-mine-004): neither Edit nor Withdraw
    await wrapper.find('[data-testid="observation-row-obs-mine-004"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Approved')
    expect(wrapper.find('[data-testid="edit-resubmit-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="withdraw-btn"]').exists()).toBe(false)

    // Rejected (obs-mine-005): shows Reviewer reason, neither Edit nor Withdraw, no Retry AI on terminal status
    await wrapper.find('[data-testid="observation-row-obs-mine-005"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Rejected')
    expect(wrapper.find('[data-testid="detail-reviewer-reason"]').text()).toContain('too blurry')
    expect(wrapper.find('[data-testid="edit-resubmit-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="withdraw-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="retry-ai-btn"]').exists()).toBe(false)
  })

  it('retries failed AI Analysis and renders updated unverified suggestions', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="observation-row-obs-mine-002"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-ai-failed"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="retry-ai-btn"]').exists()).toBe(true)

    await wrapper.find('[data-testid="retry-ai-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="detail-ai-disclaimer"]').text()).toBe(
      'AI-assisted suggestion — not verified',
    )
    expect(wrapper.find('[data-testid="detail-ai-suggestions"]').text()).toContain('Common Tree Frog')
    expect(wrapper.find('[data-testid="retry-ai-btn"]').exists()).toBe(false)
  })

  it('shows a Retry-After countdown when AI retry returns 429 RATE_LIMITED', async () => {
    vi.useFakeTimers()
    const rateLimitedTransport: ApiTransport = (req) => {
      if (req.method === 'POST' && req.path === '/v1/me/observations/obs-mine-002/ai/retry') {
        return {
          status: 429,
          headers: { 'Retry-After': '30' },
          body: {
            data: null,
            feedback: {
              opCode: 'RATE_LIMITED',
              message: 'Please wait before retrying AI Analysis.',
            },
          },
        }
      }
      return mockApiTransport(req)
    }

    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-contributor',
      mockTransport: rateLimitedTransport,
    })

    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="observation-row-obs-mine-002"]').trigger('click')
    await wrapper.find('[data-testid="retry-ai-btn"]').trigger('click')
    await flushPromises()

    const retryBtn = wrapper.find('[data-testid="retry-ai-btn"]')
    expect(retryBtn.text()).toContain('30s')
    expect(retryBtn.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="detail-ai-error"]').text()).toContain('Please wait')

    vi.advanceTimersByTime(2000)
    await flushPromises()
    expect(wrapper.find('[data-testid="retry-ai-btn"]').text()).toContain('28s')
  })

  it('edits an observation in Needs Changes and resubmits it back to Submitted', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="edit-resubmit-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="observation-edit-form"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="edit-reviewer-reason"]').text()).toContain('head and bill')

    const notesInput = wrapper.find('[data-testid="edit-field-notes-input"]')
    await notesInput.setValue('Added clear canopy note describing the rufous head and casque.')
    await wrapper.find('[data-testid="observation-edit-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="observation-edit-form"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Submitted')
    expect(wrapper.find('[data-testid="detail-reviewer-reason"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="my-observations-action-banner"]').text()).toContain(
      'Observation resubmitted',
    )
  })

  it('opens confirmation modal before withdrawing and updates status to Withdrawn', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="observation-row-obs-mine-002"]').trigger('click')
    await wrapper.find('[data-testid="withdraw-btn"]').trigger('click')

    const modal = wrapper.find('[data-testid="withdraw-modal"]')
    expect(modal.exists()).toBe(true)
    expect(modal.attributes('role')).toBe('dialog')
    expect(modal.text()).toContain('90 days')

    await wrapper.find('[data-testid="withdraw-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="withdraw-modal"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Withdrawn')
    expect(wrapper.find('[data-testid="withdraw-btn"]').exists()).toBe(false)
  })

  it('refreshes observations and shows an alert when Withdraw hits 409 ALREADY_CLAIMED', async () => {
    let listCalls = 0
    const conflictTransport: ApiTransport = (req) => {
      if (req.method === 'GET' && req.path === '/v1/me/observations') {
        listCalls += 1
        return mockApiTransport(req)
      }
      if (req.method === 'POST' && req.path === '/v1/observations/obs-mine-002/withdraw') {
        return {
          status: 409,
          body: {
            data: null,
            feedback: {
              opCode: 'ALREADY_CLAIMED',
              message: 'A Reviewer claimed this observation just before your request.',
            },
          },
        }
      }
      return mockApiTransport(req)
    }

    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-contributor',
      mockTransport: conflictTransport,
    })

    const wrapper = mountPage()
    await flushPromises()
    expect(listCalls).toBe(1)

    await wrapper.find('[data-testid="observation-row-obs-mine-002"]').trigger('click')
    await wrapper.find('[data-testid="withdraw-btn"]').trigger('click')
    await wrapper.find('[data-testid="withdraw-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(listCalls).toBe(2)
    expect(wrapper.find('[data-testid="my-observations-action-banner"]').text()).toContain(
      'Observation status changed',
    )
  })

  it('keeps observations viewable during a Consent Re-prompt while disabling mutations (ADR 0004)', async () => {
    needsConsentRef.value = true
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('[data-testid="my-observations-consent-banner"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="my-observations-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-exact-location"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="edit-resubmit-btn"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="withdraw-btn"]').attributes('disabled')).toBeDefined()

    await wrapper.find('[data-testid="observation-row-obs-mine-002"]').trigger('click')
    expect(wrapper.find('[data-testid="retry-ai-btn"]').attributes('disabled')).toBeDefined()
  })
})
