import { computed, onMounted, ref, useId } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ConsentOnboardingPage from '~/pages/onboarding/consent.vue'
import { COMPLIANCE_META } from '~/data/compliance'
import type { ApiUserProfile, PrivacyNotice, UserProfile } from '~/types/api'
import { ApiClientError, createApiClient, type ApiTransport } from '~/utils/apiClient'
import {
  isConsentReprompt,
  needsContributorConsent,
  buildConsentRequest,
  resolveInitialDisplayName,
  toUserProfile,
  validateConsentForm,
} from '~/utils/contributorConsent'
import {
  mockApiTransport,
  publishMockPrivacyNotice,
  resetMockApiState,
} from '~/utils/mockApi'

const mockUser = ref<UserProfile | null>(null)
const mockAccessToken = ref<string | null>(null)
const mockAuthError = ref<string | null>(null)
const mockAuthProvider = ref<'supabase' | 'mock' | null>('mock')
const mockRouteQuery = ref<Record<string, string>>({})
const mockGoogleMetadata = ref<Record<string, unknown> | null>(null)

const mockNavigateTo = vi.fn()
const mockSignOut = vi.fn(async () => {
  mockUser.value = null
  mockAccessToken.value = null
})
const mockRefreshProfile = vi.fn(async () => false)
const mockSetSession = vi.fn(
  (nextUser: UserProfile, token: string, provider: 'supabase' | 'mock' = 'mock') => {
    mockUser.value = nextUser
    mockAccessToken.value = token
    mockAuthProvider.value = provider
  },
)

let activeTransport: ApiTransport = mockApiTransport
const mockApiClient = createApiClient({
  mode: 'mock',
  mockTransport: (req) => activeTransport(req),
  getAccessToken: () => mockAccessToken.value,
})

Object.assign(globalThis, {
  ref,
  computed,
  useId,
  onMounted,
  useHead: vi.fn(),
  useRoute: () => ({ query: mockRouteQuery.value, path: '/onboarding/consent', fullPath: '/onboarding/consent' }),
  navigateTo: mockNavigateTo,
  useApiClient: () => mockApiClient,
  useAuthSession: () => ({
    user: mockUser,
    accessToken: mockAccessToken,
    authError: mockAuthError,
    authProvider: mockAuthProvider,
    needsConsent: computed(() => needsContributorConsent(mockUser.value)),
    setSession: mockSetSession,
    refreshProfile: mockRefreshProfile,
    signOut: mockSignOut,
    getGoogleMetadata: async () => mockGoogleMetadata.value,
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

function mountOnboarding() {
  return mount(ConsentOnboardingPage, {
    global: { stubs: { NuxtLink: NuxtLinkStub } },
  })
}

describe('Contributor Consent domain & API contract', () => {
  beforeEach(() => {
    resetMockApiState()
  })

  it('keeps mock GET /v1/privacy-notice/current aligned with COMPLIANCE_META.policyVersion', async () => {
    const client = createApiClient({ mode: 'mock', mockTransport: mockApiTransport })
    const res = await client.get<PrivacyNotice>('/v1/privacy-notice/current', { auth: false })
    expect(res.feedback.opCode).toBe('PRIVACY_NOTICE_OK')
    expect(res.data.version).toBe(COMPLIANCE_META.policyVersion)
  })

  it('blocks unconsented Contributor mutations with 403 CONSENT_REQUIRED and triggers onError', async () => {
    const onError = vi.fn()
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-newcomer',
      onError,
    })

    await expect(
      client.post('/v1/observations', { claimedName: 'Tarsier' }),
    ).rejects.toMatchObject({
      status: 403,
      opCode: 'CONSENT_REQUIRED',
    })
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0]?.[0]).toBeInstanceOf(ApiClientError)
  })

  it('triggers a Consent Re-prompt on GET /v1/me and blocks mutations after a Privacy Notice bump', async () => {
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-contributor',
    })

    const before = toUserProfile((await client.get<ApiUserProfile>('/v1/me')).data)
    expect(needsContributorConsent(before)).toBe(false)
    expect(isConsentReprompt(before)).toBe(false)

    const nextNotice = publishMockPrivacyNotice('1.2', '2027-01-15')
    const afterBump = toUserProfile((await client.get<ApiUserProfile>('/v1/me')).data)
    expect(needsContributorConsent(afterBump)).toBe(true)
    expect(isConsentReprompt(afterBump)).toBe(true)
    expect(afterBump.consentNoticeVersion).toBe('1.1')

    // Mutations now fail with 403 CONSENT_REQUIRED
    await expect(
      client.post('/v1/uploads', { fileType: 'image/jpeg', fileSize: 1024 }),
    ).rejects.toMatchObject({ status: 403, opCode: 'CONSENT_REQUIRED' })

    // The old consent payload is rejected instead of being silently accepted.
    await expect(
      client.post('/v1/me/consent', {
        privacyNoticeUuid: 'notice-0001',
        displayName: 'Elena Santos',
        publicAttributionEnabled: true,
        privacyNoticeAccepted: true,
        licenseAccepted: true,
      }),
    ).rejects.toMatchObject({ status: 400, opCode: 'VALIDATION_ERROR' })

    // Consenting to an outdated Privacy Notice returns 409 CONFLICT.
    await expect(
      client.post('/v1/me/consent', {
        privacyNoticeUuid: 'notice-0001',
        displayName: 'Elena Santos',
        attributionPreference: 'anonymous',
        acceptPrivacyNotice: true,
        acceptLicense: true,
      }),
    ).rejects.toMatchObject({ status: 409, opCode: 'CONFLICT' })

    // Accepting the current notice unlocks Contributor actions again.
    const accepted = toUserProfile(
      (
        await client.post<ApiUserProfile>('/v1/me/consent', {
          privacyNoticeUuid: nextNotice.uuid,
          displayName: 'Elena Santos',
          attributionPreference: 'anonymous',
          acceptPrivacyNotice: true,
          acceptLicense: true,
        })
      ).data,
    )
    expect(accepted.consentRequired).toBe(false)
    expect(accepted.consentNoticeVersion).toBe('1.2')
    expect(accepted.attributionPreference).toBe('anonymous')
    expect(accepted.licenseAcceptedAt).toBeTruthy()
  })

  it('resolves initial display name from profile first, then Google given_name / full_name', () => {
    expect(resolveInitialDisplayName('Elena', { given_name: 'Maria' })).toBe('Elena')
    expect(resolveInitialDisplayName('', { given_name: 'Mike', full_name: 'Mike Cruz' })).toBe('Mike')
    expect(resolveInitialDisplayName(null, { full_name: 'Mike Cruz' })).toBe('Mike Cruz')
    expect(resolveInitialDisplayName(null, null)).toBe('')
  })

  it('validates display name, active attribution choice, and both checkboxes', () => {
    const emptyErrors = validateConsentForm({
      displayName: '   ',
      attributionPreference: null,
      privacyNoticeAccepted: false,
      licenseAccepted: false,
    })
    expect(emptyErrors.displayName).toBeTruthy()
    expect(emptyErrors.attributionPreference).toBeTruthy()
    expect(emptyErrors.privacyNoticeAccepted).toBeTruthy()
    expect(emptyErrors.licenseAccepted).toBeTruthy()

    const validErrors = validateConsentForm({
      displayName: 'Mike',
      attributionPreference: 'anonymous',
      privacyNoticeAccepted: true,
      licenseAccepted: true,
    })
    expect(Object.keys(validErrors)).toHaveLength(0)
  })

  it('builds the exact Flask consent payload for both attribution choices', () => {
    const notice = { uuid: '11111111-1111-4111-8111-111111111111' }
    const displayNamePayload = buildConsentRequest(notice, {
      displayName: '  Elena Santos  ',
      attributionPreference: 'display_name',
    })
    const anonymousPayload = buildConsentRequest(notice, {
      displayName: 'Elena Santos',
      attributionPreference: 'anonymous',
    })

    expect(displayNamePayload).toEqual({
      privacyNoticeUuid: notice.uuid,
      displayName: 'Elena Santos',
      attributionPreference: 'display_name',
      acceptPrivacyNotice: true,
      acceptLicense: true,
    })
    expect(anonymousPayload).toEqual({
      privacyNoticeUuid: notice.uuid,
      displayName: 'Elena Santos',
      attributionPreference: 'anonymous',
      acceptPrivacyNotice: true,
      acceptLicense: true,
    })
    for (const payload of [displayNamePayload, anonymousPayload]) {
      expect(Object.keys(payload)).toEqual([
        'privacyNoticeUuid',
        'displayName',
        'attributionPreference',
        'acceptPrivacyNotice',
        'acceptLicense',
      ])
      expect(payload).not.toHaveProperty('publicAttributionEnabled')
      expect(payload).not.toHaveProperty('privacyNoticeAccepted')
      expect(payload).not.toHaveProperty('licenseAccepted')
    }
  })
})

describe('Contributor Consent onboarding page UI', () => {
  beforeEach(() => {
    resetMockApiState()
    activeTransport = mockApiTransport
    mockUser.value = null
    mockAccessToken.value = null
    mockAuthError.value = null
    mockAuthProvider.value = 'mock'
    mockRouteQuery.value = {}
    mockGoogleMetadata.value = null
    vi.clearAllMocks()
  })

  it('pre-fills display name from Google given_name, requires active attribution & both checkboxes, then redirects back', async () => {
    mockUser.value = {
      displayName: '',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    }
    mockAccessToken.value = 'mock-newcomer'
    mockGoogleMetadata.value = { given_name: 'Mike' }
    mockRouteQuery.value = { redirect: '/submit' }

    const wrapper = mountOnboarding()
    await flushPromises()

    const nameInput = wrapper.get('[data-testid="consent-display-name-input"]').element as HTMLInputElement
    expect(nameInput.value).toBe('Mike')

    // Attribution has no default on first sign-in
    expect(wrapper.get('[data-testid="consent-credit-preview"]').text()).toContain(
      'Choose an option above',
    )

    // Submitting before completing shows validation errors and does not call setSession
    await wrapper.get('[data-testid="contributor-consent-form"]').trigger('submit')
    expect(wrapper.findAll('[role="alert"]').length).toBeGreaterThanOrEqual(3)
    expect(mockSetSession).not.toHaveBeenCalled()

    // Choose attribution, tick both boxes, and edit display name
    await wrapper.get('[data-testid="consent-display-name-input"]').setValue('Mike L.')
    await wrapper.get('[data-testid="consent-attribution-anonymous"]').setValue(true)
    expect(wrapper.get('[data-testid="consent-credit-preview"]').text()).toContain(
      'Anonymous Contributor',
    )

    await wrapper.get('[data-testid="consent-privacy-checkbox"]').setValue(true)
    await wrapper.get('[data-testid="consent-license-checkbox"]').setValue(true)
    await wrapper.get('[data-testid="contributor-consent-form"]').trigger('submit')
    await flushPromises()

    expect(mockSetSession).toHaveBeenCalledTimes(1)
    expect(mockSetSession.mock.calls[0]?.[0]).toMatchObject({
      displayName: 'Mike L.',
      attributionPreference: 'anonymous',
      consentRequired: false,
    })
    expect(mockNavigateTo).toHaveBeenCalledWith('/submit', { replace: true })
  })

  it('renders Consent Re-prompt copy with old -> new version and pre-selects prior Attribution Preference', async () => {
    publishMockPrivacyNotice('1.1', '2026-12-10')
    mockUser.value = {
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'anonymous',
      consentRequired: true,
      consentNoticeVersion: '1.0',
      consentGivenAt: '2026-11-10T08:00:00Z',
      licenseAcceptedAt: '2026-11-10T08:00:00Z',
    }
    mockAccessToken.value = 'mock-contributor'

    const wrapper = mountOnboarding()
    await flushPromises()

    expect(wrapper.text()).toContain('Our Privacy Notice changed')
    expect(wrapper.get('[data-testid="consent-reprompt-notice"]').text()).toContain(
      'Changed from version 1.0 to 1.1',
    )

    // Prior attribution preference is pre-selected, but both checkboxes start unticked
    const anonRadio = wrapper.get('[data-testid="consent-attribution-anonymous"]')
      .element as HTMLInputElement
    expect(anonRadio.checked).toBe(true)
    const privacyBox = wrapper.get('[data-testid="consent-privacy-checkbox"]')
      .element as HTMLInputElement
    const licenseBox = wrapper.get('[data-testid="consent-license-checkbox"]')
      .element as HTMLInputElement
    expect(privacyBox.checked).toBe(false)
    expect(licenseBox.checked).toBe(false)
  })

  it('supports "Not now, just browse" and "Sign out" without recording consent', async () => {
    mockUser.value = {
      displayName: 'Mike',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    }
    mockAccessToken.value = 'mock-newcomer'

    const wrapper = mountOnboarding()
    await flushPromises()

    await wrapper.get('[data-testid="consent-not-now-btn"]').trigger('click')
    expect(mockNavigateTo).toHaveBeenCalledWith('/', { replace: true })
    expect(mockSetSession).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="consent-sign-out-btn"]').trigger('click')
    await flushPromises()
    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockNavigateTo).toHaveBeenLastCalledWith('/', { replace: true })
  })

  it('fails closed with a retry button when /v1/privacy-notice/current or /v1/me fails', async () => {
    mockUser.value = null
    mockAccessToken.value = 'mock-newcomer'
    mockAuthError.value = 'BioMap Leyte API is temporarily unavailable.'

    const wrapper = mountOnboarding()
    await flushPromises()

    expect(wrapper.find('[data-testid="consent-load-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="contributor-consent-form"]').exists()).toBe(false)

    // Also verify retry when notice endpoint fails then recovers
    mockUser.value = {
      displayName: 'Mike',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    }
    activeTransport = () => ({
      status: 503,
      body: { data: null, feedback: { opCode: 'SERVICE_UNAVAILABLE', message: 'Notice unavailable.' } },
    })

    await wrapper.get('[data-testid="consent-retry-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="consent-load-error"]').text()).toContain('Notice unavailable.')

    activeTransport = mockApiTransport
    await wrapper.get('[data-testid="consent-retry-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="contributor-consent-form"]').exists()).toBe(true)
  })
})
