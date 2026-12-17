import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ReviewDetailPage from '~/pages/review/[id].vue'
import type { UserProfile, UserRole } from '~/types/api'
import { createApiClient, type ApiTransport } from '~/utils/apiClient'
import { MOCK_TAXA, mockApiTransport, resetMockApiState } from '~/utils/mockApi'

const mockRoute = reactive<{
  params: { id: string }
  fullPath: string
}>({
  params: { id: 'obs-review-004' },
  fullPath: '/review/obs-review-004',
})

const mockRouterPush = vi.fn(async () => {})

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
  useId,
  onMounted,
  onBeforeUnmount,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  useRoute: () => mockRoute,
  useRouter: () => ({
    push: mockRouterPush,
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

const ClientOnlyStub = {
  template: '<div><slot /></div>',
}

const ReviewExactLocationMapStub = {
  props: ['exactLocation', 'locationAccuracyM', 'isSensitive', 'category', 'title'],
  template:
    '<div data-testid="review-map-stub" :data-sensitive="String(isSensitive)" :data-lat="exactLocation.latitude" :data-lng="exactLocation.longitude" />',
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

function mountPage(observationId = 'obs-review-004') {
  mockRoute.params.id = observationId
  mockRoute.fullPath = `/review/${observationId}`
  return mount(ReviewDetailPage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
        ClientOnly: ClientOnlyStub,
        ReviewExactLocationMap: ReviewExactLocationMapStub,
      },
    },
  })
}

describe('ReviewDetailPage (/review/[id])', () => {
  beforeEach(() => {
    resetMockApiState()
    mockRouterPush.mockClear()
    setSessionRole('reviewer')
  })

  afterEach(() => {
    resetMockApiState()
  })

  it('displays photos, field notes, Contributor display name only, Exact Location, AI Analysis disclaimer, and Review history', async () => {
    const wrapper = mountPage('obs-review-004')
    await flushPromises()

    expect(wrapper.find('[data-testid="observation-title"]').text()).toBe('Philippine Colugo')
    expect(wrapper.find('[data-testid="detail-contributor-name"]').text()).toBe('Jun P.')
    expect(wrapper.find('[data-testid="exact-coordinates"]').text()).toContain('10.7514')
    expect(wrapper.find('[data-testid="review-map-stub"]').attributes('data-sensitive')).toBe(
      'false',
    )
    expect(wrapper.find('[data-testid="ai-disclaimer-label"]').text()).toBe(
      'AI-assisted suggestion — not verified',
    )
    expect(wrapper.find('[data-testid="ai-suggestions-list"]').text()).toContain(
      'Cynocephalus volans',
    )
    expect(wrapper.find('[data-testid="field-notes"]').text()).toContain(
      'Secondary forest canopy',
    )
    expect(wrapper.find('[data-testid="review-history-list"]').text()).toContain('You')

    // Photo thumbnail switching
    const secondThumb = wrapper.find('[data-testid="photo-thumb-1"]')
    expect(secondThumb.exists()).toBe(true)
    await secondThumb.trigger('click')
    expect(wrapper.find('[data-testid="active-photo-img"]').attributes('src')).toContain(
      'Flying+Lemur+2',
    )

    // Privacy invariant: no email, contributor key, or profile link
    const fullText = wrapper.text()
    expect(fullText).not.toContain('@')
    expect(fullText).not.toContain('contributor-jun')
    expect(wrapper.find('[data-testid="detail-contributor-name"] a').exists()).toBe(false)
  })

  it('allows searching and selecting a curated Taxon and warns without auto-toggling when sensitiveByDefault is true', async () => {
    const wrapper = mountPage('obs-review-004')
    await flushPromises()

    const tarsier = MOCK_TAXA[0]!
    expect(tarsier.sensitiveByDefault).toBe(true)

    await wrapper.find('[data-testid="taxon-search-input"]').setValue('Tarsier')
    const option = wrapper.find(`[data-testid="taxon-option-${tarsier.id}"]`)
    expect(option.exists()).toBe(true)

    await option.trigger('click')
    expect(wrapper.find('[data-testid="selected-taxon-badge"]').text()).toBe('Philippine Tarsier')
    expect(wrapper.find('[data-testid="sensitive-default-warning"]').exists()).toBe(true)
    // Must not silently mutate sensitivity
    expect(wrapper.find('[data-testid="review-map-stub"]').attributes('data-sensitive')).toBe(
      'false',
    )
  })

  it('toggles Sensitive Record immediately via PUT and reconciles with server override', async () => {
    const wrapper = mountPage('obs-review-004')
    await flushPromises()

    await wrapper.find('[data-testid="sensitivity-switch"]').setValue(true)
    await flushPromises()

    expect(wrapper.find('[data-testid="header-sensitive-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-map-stub"]').attributes('data-sensitive')).toBe(
      'true',
    )
    expect(wrapper.find('[data-testid="sensitivity-notice"]').text()).toContain('~5 km grid')

    // Now simulate server keeping isSensitive: true on an unflag request
    const overrideTransport: ApiTransport = async (request) => {
      if (
        request.method === 'PUT' &&
        request.path === '/v1/review/observations/obs-review-004/sensitivity'
      ) {
        return {
          status: 200,
          body: {
            data: { id: 'obs-review-004', status: 'claimed', isSensitive: true },
            feedback: {
              opCode: 'OBSERVATION_SENSITIVITY_UPDATED',
              message: 'Observation remains flagged as Sensitive Record.',
            },
          },
        }
      }
      return mockApiTransport(request)
    }

    activeApiClient = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-reviewer',
      mockTransport: overrideTransport,
    })

    const wrapper2 = mountPage('obs-review-004')
    await flushPromises()

    await wrapper2.find('[data-testid="sensitivity-switch"]').setValue(false)
    await flushPromises()

    expect(wrapper2.find('[data-testid="header-sensitive-badge"]').exists()).toBe(true)
    expect(wrapper2.find('[data-testid="sensitivity-notice"]').text()).toContain(
      'Kept as Sensitive Record',
    )
  })

  it('requires a curated Taxon for Approve and a non-empty normalized reason for Request Changes and Reject', async () => {
    // Claim obs-review-002 (which has claimedName: 'Unnamed frog' and taxon: null)
    const wrapper = mountPage('obs-review-002')
    await flushPromises()

    // Decisions are locked while unclaimed
    expect(wrapper.find('[data-testid="decision-locked-notice"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-claim-btn"]').exists()).toBe(true)

    await wrapper.find('[data-testid="detail-claim-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="decision-locked-notice"]').exists()).toBe(false)

    // Try Approve without selecting a curated Taxon
    await wrapper.find('[data-testid="decision-submit-btn"]').trigger('submit')
    expect(wrapper.find('[data-testid="decision-taxon-error"]').text()).toContain(
      'Select a curated Taxon',
    )
    expect(mockRouterPush).not.toHaveBeenCalled()

    // Switch to Request Changes and submit with empty reason
    await wrapper.find('[data-testid="decision-choice-request_changes"]').trigger('click')
    await wrapper.find('[data-testid="decision-submit-btn"]').trigger('submit')
    expect(wrapper.find('[data-testid="decision-reason-error"]').text()).toContain('Enter a reason')

    // Submit Request Changes with a multi-line reason
    await wrapper
      .find('[data-testid="decision-reason-input"]')
      .setValue('Please upload a clearer dorsal photo.\nConfirm stream elevation.')
    await wrapper.find('[data-testid="decision-submit-btn"]').trigger('submit')
    await flushPromises()

    expect(mockRouterPush).toHaveBeenCalledWith({
      path: '/review',
      query: {
        decision: 'request_changes',
        title: 'Unnamed frog',
      },
    })
  })

  it('approves a claimed Observation with a confirmed Taxon and redirects to /review', async () => {
    const wrapper = mountPage('obs-review-004')
    await flushPromises()

    await wrapper.find('[data-testid="decision-submit-btn"]').trigger('submit')
    await flushPromises()

    expect(mockRouterPush).toHaveBeenCalledWith({
      path: '/review',
      query: {
        decision: 'approve',
        title: 'Philippine Colugo',
      },
    })
  })

  it('requires confirmation modal before Rejecting and redirects to /review on confirm', async () => {
    const wrapper = mountPage('obs-review-004')
    await flushPromises()

    await wrapper.find('[data-testid="decision-choice-reject"]').trigger('click')
    await wrapper
      .find('[data-testid="decision-reason-input"]')
      .setValue('Photo is too blurred to verify wildlife species.')
    await wrapper.find('[data-testid="decision-submit-btn"]').trigger('submit')

    expect(wrapper.find('[data-testid="reject-modal"]').exists()).toBe(true)
    expect(mockRouterPush).not.toHaveBeenCalled()

    await wrapper.find('[data-testid="reject-confirm-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="reject-modal"]').exists()).toBe(false)
    expect(mockRouterPush).toHaveBeenCalledWith({
      path: '/review',
      query: {
        decision: 'reject',
        title: 'Philippine Colugo',
      },
    })
  })

  it('blocks Claim, sensitivity toggle, and decisions on the Reviewer own Observation', async () => {
    const wrapper = mountPage('obs-review-003')
    await flushPromises()

    expect(wrapper.find('[data-testid="own-observation-notice"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-claim-btn"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="decision-locked-notice"]').exists()).toBe(true)
    expect(
      (wrapper.find('[data-testid="sensitivity-switch"]').element as HTMLButtonElement).disabled,
    ).toBe(true)
  })
})
