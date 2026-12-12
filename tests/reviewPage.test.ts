import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ReviewPage from '~/pages/review.vue'
import type { UserProfile, UserRole } from '~/types/api'
import { createApiClient, type ApiTransport } from '~/utils/apiClient'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'

const mockRoute = reactive<{ query: Record<string, string> }>({
  query: {},
})

const mockRouterReplace = vi.fn(async (target: { query?: Record<string, string> }) => {
  mockRoute.query = { ...(target.query ?? {}) }
})

const currentRoleRef = ref<UserRole>('reviewer')
const currentUserRef = ref<UserProfile>({
  displayName: 'Dr. Marco Reyes',
  role: 'reviewer',
  attributionPreference: 'display_name',
  consentRequired: false,
  consentNoticeVersion: '2026-11-01',
  consentGivenAt: '2026-11-05T08:00:00Z',
  licenseAcceptedAt: '2026-11-05T08:00:00Z',
})

let activeApiClient = createApiClient({
  mode: 'mock',
  getAccessToken: () => 'mock-reviewer',
  mockTransport: mockApiTransport,
})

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
  useApiClient: () => activeApiClient,
  useAuthSession: () => ({
    user: currentUserRef,
    role: currentRoleRef,
    isAuthenticated: ref(true),
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

function setSessionRole(role: 'reviewer' | 'administrator') {
  currentRoleRef.value = role
  currentUserRef.value = {
    ...currentUserRef.value,
    role,
    displayName: role === 'administrator' ? 'Lina Cruz' : 'Dr. Marco Reyes',
  }
  activeApiClient = createApiClient({
    mode: 'mock',
    getAccessToken: () => (role === 'administrator' ? 'mock-administrator' : 'mock-reviewer'),
    mockTransport: mockApiTransport,
  })
}

function mountPage() {
  return mount(ReviewPage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
      },
    },
  })
}

describe('ReviewPage (/review)', () => {
  beforeEach(() => {
    resetMockApiState()
    mockRoute.query = {}
    mockRouterReplace.mockClear()
    setSessionRole('reviewer')
  })

  afterEach(() => {
    resetMockApiState()
  })

  it('displays queue groups, Sensitive Record badges, and Contributor display name only (no email, ID, or history links)', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('[data-testid="queue-group-waiting"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="queue-group-mine"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="queue-group-others"]').exists()).toBe(true)

    // Select the sensitive Rufous Hornbill submission
    await wrapper.find('[data-testid="select-item-obs-review-001"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-title"]').text()).toBe('Rufous Hornbill')
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Submitted')
    expect(wrapper.find('[data-testid="detail-sensitive-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-contributor-name"]').text()).toBe('Elena Santos')

    // Privacy invariant: never render contributor email, contributor ID, or per-person history links
    const fullText = wrapper.text()
    expect(fullText).not.toContain('@')
    expect(fullText).not.toContain('mock-contributor')
    expect(fullText).not.toContain('contributor-jun')
    expect(wrapper.find('[data-testid="detail-contributor-name"] a').exists()).toBe(false)
  })

  it('prevents self-claim on the Reviewer own Observation and hides Claim controls', async () => {
    const wrapper = mountPage()
    await flushPromises()

    // obs-review-003 was submitted by Dr. Marco Reyes (mock-reviewer)
    expect(wrapper.find('[data-testid="quick-claim-btn-obs-review-003"]').exists()).toBe(false)

    await wrapper.find('[data-testid="select-item-obs-review-003"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-claim-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="self-claim-notice"]').text()).toContain(
      'Reviewers cannot claim their own Observation',
    )
  })

  it('allows a Reviewer to Claim another Contributor Observation, links to /review/[id], and hides Unclaim', async () => {
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="select-item-obs-review-001"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-claim-btn"]').exists()).toBe(true)

    await wrapper.find('[data-testid="detail-claim-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="review-action-banner"]').text()).toContain(
      'Observation claimed',
    )
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Under Review')
    expect(wrapper.find('[data-testid="detail-holder-label"]').text()).toBe('Claimed by you')
    expect(wrapper.find('[data-testid="open-review-workspace-link"]').attributes('href')).toBe(
      '/review/obs-review-001',
    )

    // Reviewers cannot unclaim even their own claimed observation
    expect(wrapper.find('[data-testid="detail-unclaim-btn"]').exists()).toBe(false)
  })

  it('allows an Administrator to Unclaim another Reviewer claimed Observation via confirmation modal', async () => {
    setSessionRole('administrator')
    const wrapper = mountPage()
    await flushPromises()

    // obs-review-004 is claimed by Dr. Marco Reyes (another Reviewer from Lina Cruz's perspective)
    await wrapper.find('[data-testid="select-item-obs-review-004"]').trigger('click')
    expect(wrapper.find('[data-testid="detail-holder-label"]').text()).toBe(
      'Claimed by Dr. Marco Reyes',
    )
    expect(wrapper.find('[data-testid="detail-unclaim-btn"]').exists()).toBe(true)

    await wrapper.find('[data-testid="detail-unclaim-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="unclaim-modal"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="unclaim-modal"]').text()).toContain('Dr. Marco Reyes')

    await wrapper.find('[data-testid="unclaim-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="unclaim-modal"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="review-action-banner"]').text()).toContain('Claim released')
    expect(wrapper.find('[data-testid="detail-status-badge"]').text()).toBe('Submitted')
    expect(wrapper.find('[data-testid="detail-holder-label"]').text()).toBe('Unclaimed')
  })

  it('handles 409 ALREADY_CLAIMED concurrent conflicts using sentinel-api feedback and refreshes the queue', async () => {
    let listCalls = 0
    const conflictTransport: ApiTransport = async (request) => {
      if (request.method === 'GET' && request.path === '/v1/review/observations') {
        listCalls += 1
        const base = await mockApiTransport(request)
        if (listCalls >= 2) {
          const items = (base.body as { data: Array<Record<string, unknown>> }).data.map((item) =>
            item.id === 'obs-review-001'
              ? {
                  ...item,
                  status: 'claimed',
                  claimedByMe: false,
                  claimedByDisplayName: 'Lina Cruz',
                }
              : item,
          )
          return {
            status: 200,
            body: {
              data: items,
              feedback: { opCode: 'REVIEW_QUEUE_LISTED', message: 'Review Queue retrieved.' },
            },
          }
        }
        return base
      }

      if (request.method === 'POST' && request.path === '/v1/observations/obs-review-001/claim') {
        return {
          status: 409,
          body: {
            data: null,
            feedback: {
              opCode: 'ALREADY_CLAIMED',
              message: 'This Observation is already claimed by another Reviewer.',
            },
          },
        }
      }

      return mockApiTransport(request)
    }

    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-reviewer',
      mockTransport: conflictTransport,
    })

    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="select-item-obs-review-001"]').trigger('click')
    await wrapper.find('[data-testid="detail-claim-btn"]').trigger('click')
    await flushPromises()

    expect(listCalls).toBe(2)
    expect(wrapper.find('[data-testid="review-action-banner"]').text()).toContain(
      'This Observation is already claimed by another Reviewer.',
    )
    expect(wrapper.find('[data-testid="detail-holder-label"]').text()).toBe('Claimed by Lina Cruz')
  })

  it('handles server-side 403 SELF_CLAIM_NOT_ALLOWED gracefully when isOwnObservation was not pre-populated', async () => {
    const selfClaimTransport: ApiTransport = async (request) => {
      if (request.method === 'GET' && request.path === '/v1/review/observations') {
        const base = await mockApiTransport(request)
        const items = (base.body as { data: Array<Record<string, unknown>> }).data.map((item) => ({
          ...item,
          isOwnObservation: undefined,
        }))
        return {
          status: 200,
          body: {
            data: items,
            feedback: { opCode: 'REVIEW_QUEUE_LISTED', message: 'Review Queue retrieved.' },
          },
        }
      }

      return mockApiTransport(request)
    }

    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-reviewer',
      mockTransport: selfClaimTransport,
    })

    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('[data-testid="select-item-obs-review-003"]').trigger('click')
    await wrapper.find('[data-testid="detail-claim-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="review-action-banner"]').text()).toContain(
      'Reviewers cannot claim their own Observation.',
    )
    expect(wrapper.find('[data-testid="detail-claim-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="self-claim-notice"]').exists()).toBe(true)
  })
})
