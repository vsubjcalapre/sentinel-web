import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SubmitPage from '~/pages/submit.vue'
import type { UserProfile } from '~/types/api'
import { createApiClient } from '~/utils/apiClient'
import { needsContributorConsent } from '~/utils/contributorConsent'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'

const mockUser = ref<UserProfile | null>(null)
const mockAccessToken = ref<string | null>(null)
const mockIsHydrated = ref(true)
const mockAuthProvider = ref<'supabase' | 'mock' | null>('mock')

const mockSetSession = vi.fn(
  (nextUser: UserProfile, token: string, provider: 'supabase' | 'mock' = 'mock') => {
    mockUser.value = nextUser
    mockAccessToken.value = token
    mockAuthProvider.value = provider
    mockIsHydrated.value = true
  },
)

const mockApiClient = createApiClient({
  mode: 'mock',
  mockTransport: mockApiTransport,
  getAccessToken: () => mockAccessToken.value,
})

Object.assign(globalThis, {
  ref,
  computed,
  watch,
  useId,
  onMounted,
  onBeforeUnmount,
  useHead: vi.fn(),
  useRuntimeConfig: () => ({
    public: {
      apiMode: 'mock',
    },
  }),
  useApiClient: () => mockApiClient,
  useAuthSession: () => ({
    user: mockUser,
    accessToken: mockAccessToken,
    authProvider: mockAuthProvider,
    isHydrated: mockIsHydrated,
    isAuthenticated: computed(() => mockUser.value !== null && Boolean(mockAccessToken.value)),
    needsConsent: computed(() => needsContributorConsent(mockUser.value)),
    setSession: mockSetSession,
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

const ClientOnlyStub = {
  template: '<div><slot /></div>',
}

const MapLocationPickerStub = {
  props: ['location', 'defaultCenter'],
  emits: ['select'],
  template: `
    <div
      data-testid="map-picker-stub"
      :data-lat="location ? String(location.latitude) : ''"
      :data-lng="location ? String(location.longitude) : ''"
    >
      <button
        type="button"
        data-testid="map-pick-baybay-btn"
        @click="$emit('select', { latitude: 10.7445, longitude: 124.7912 })"
      >
        Pick Baybay
      </button>
    </div>
  `,
}

function mountSubmitPage() {
  return mount(SubmitPage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
        ClientOnly: ClientOnlyStub,
        MapLocationPickerMap: MapLocationPickerStub,
      },
    },
  })
}

function makeConsentedContributor(): UserProfile {
  return {
    displayName: 'Elena Santos',
    role: 'contributor',
    attributionPreference: 'display_name',
    consentRequired: false,
    consentNoticeVersion: '1.0',
    consentGivenAt: '2026-11-10T08:00:00Z',
    licenseAcceptedAt: '2026-11-10T08:00:00Z',
  }
}

describe('SubmitPage UI', () => {
  beforeEach(() => {
    resetMockApiState()
    mockUser.value = null
    mockAccessToken.value = null
    mockIsHydrated.value = true
    mockAuthProvider.value = 'mock'
    vi.clearAllMocks()
  })

  it('blocks unauthenticated state after hydration instead of falling through to the form', async () => {
    const wrapper = mountSubmitPage()
    await flushPromises()

    expect(wrapper.find('[data-testid="submit-auth-required"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="submit-observation-form"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="submit-consent-required"]').exists()).toBe(false)
  })

  it('blocks /submit with a link to /onboarding/consent when Contributor Consent is missing', async () => {
    mockUser.value = {
      displayName: 'New Contributor',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    }
    mockAccessToken.value = 'mock-newcomer'

    const wrapper = mountSubmitPage()
    await flushPromises()

    const gate = wrapper.find('[data-testid="submit-consent-required"]')
    expect(gate.exists()).toBe(true)
    expect(gate.find('a').attributes('href')).toBe('/onboarding/consent?redirect=%2Fsubmit')
    expect(wrapper.find('[data-testid="submit-observation-form"]').exists()).toBe(false)
  })

  it('switches location modes, handles browser GPS errors/fixes, and never passes invalid manual coordinates to Leaflet', async () => {
    mockUser.value = makeConsentedContributor()
    mockAccessToken.value = 'mock-contributor'

    const getCurrentPosition = vi
      .fn()
      .mockImplementationOnce((_ok, err) => err({ code: 1 }))
      .mockImplementationOnce((ok) =>
        ok({ coords: { latitude: 10.6812345, longitude: 124.8012345, accuracy: 14.4 } }),
      )

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    })

    const wrapper = mountSubmitPage()
    await flushPromises()

    // 1. Manual mode with invalid out-of-range latitude -> map stub receives null (empty)
    await wrapper.get('[data-testid="location-mode-manual"]').trigger('click')
    await wrapper.get('[data-testid="manual-lat-input"]').setValue('200')
    await wrapper.get('[data-testid="manual-lng-input"]').setValue('124.8')

    await wrapper.get('[data-testid="location-mode-map"]').trigger('click')
    const mapStub = wrapper.get('[data-testid="map-picker-stub"]')
    expect(mapStub.attributes('data-lat')).toBe('')
    expect(mapStub.attributes('data-lng')).toBe('')

    // 2. Picking on map updates coordinates
    await wrapper.get('[data-testid="map-pick-baybay-btn"]').trigger('click')
    expect(wrapper.get('[data-testid="selected-coordinates"]').text()).toContain('10.744500')

    // 3. Browser GPS mode: first call permission denied, second call succeeds
    await wrapper.get('[data-testid="location-mode-gps"]').trigger('click')
    await wrapper.get('[data-testid="gps-locate-btn"]').trigger('click')
    expect(wrapper.get('[data-testid="gps-error"]').text()).toContain('permission was denied')

    await wrapper.get('[data-testid="gps-locate-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="gps-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="selected-coordinates"]').text()).toContain('10.681235')
    expect(wrapper.get('[data-testid="selected-coordinates"]').text()).toContain('14 m')
  })

  it('auto-fills wildlifeCategory and locks Sensitive Record ON for sensitiveByDefault taxa', async () => {
    mockUser.value = makeConsentedContributor()
    mockAccessToken.value = 'mock-contributor'

    const wrapper = mountSubmitPage()
    await flushPromises()

    await wrapper.get('[data-testid="id-mode-taxon"]').trigger('change')
    await wrapper.get('[data-testid="taxon-select"]').setValue('taxon-tarsier')
    await flushPromises()

    const categorySelect = wrapper.get('[data-testid="wildlife-category-select"]')
      .element as HTMLSelectElement
    expect(categorySelect.value).toBe('mammal')

    const sensitiveCheckbox = wrapper.get('[data-testid="sensitive-record-checkbox"]')
      .element as HTMLInputElement
    expect(sensitiveCheckbox.checked).toBe(true)
    expect(sensitiveCheckbox.disabled).toBe(true)
    expect(wrapper.find('[data-testid="sensitive-locked-badge"]').exists()).toBe(true)
  })

  it('validates required fields and renders API { feedback } and non-blocking AI Analysis on submit', async () => {
    mockUser.value = makeConsentedContributor()
    mockAccessToken.value = 'mock-contributor'

    const wrapper = mountSubmitPage()
    await flushPromises()

    // Empty submit triggers validation errors
    await wrapper.get('[data-testid="submit-observation-form"]').trigger('submit')
    expect(wrapper.find('[data-testid="photo-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="location-error"]').exists()).toBe(true)

    // Attach a valid photo
    const file = new File([new Uint8Array(64)], 'hornbill.jpg', { type: 'image/jpeg' })
    const fileInput = wrapper.get('[data-testid="photo-file-input"]').element as HTMLInputElement
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true })
    await wrapper.get('[data-testid="photo-file-input"]').trigger('change')

    // Pick location, category, and submit
    await wrapper.get('[data-testid="map-pick-baybay-btn"]').trigger('click')
    await wrapper.get('[data-testid="wildlife-category-select"]').setValue('bird')
    await wrapper.get('[data-testid="field-notes-textarea"]').setValue('Observed in canopy.')

    await wrapper.get('[data-testid="submit-observation-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="submit-confirmation-panel"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="submit-feedback-message"]').text()).toContain(
      'Observation submitted for review.',
    )
    expect(wrapper.get('[data-testid="submit-ai-analysis-panel"]').text()).toContain(
      'AI-assisted suggestion — not verified',
    )
  })
})
