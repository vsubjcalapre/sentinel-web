import { computed, onMounted, ref, useId, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProfilePage from '~/pages/profile.vue'
import { COMPLIANCE_META } from '~/data/compliance'
import type { UserProfile } from '~/types/api'
import { createApiClient, type ApiTransport } from '~/utils/apiClient'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'

const mockUser = ref<UserProfile | null>(null)
const mockAccessToken = ref<string | null>(null)
const mockAuthProvider = ref<'supabase' | 'mock' | null>('mock')
const mockSignInMethod = ref<'google' | 'email' | null>(null)
const mockAvatarUrl = ref<string | null>(null)
const mockAuthError = ref<string | null>(null)

const mockNavigateTo = vi.fn()
const mockClearSession = vi.fn((errorMessage: string | null = null) => {
  mockUser.value = null
  mockAccessToken.value = null
  mockAuthProvider.value = null
  mockSignInMethod.value = null
  mockAvatarUrl.value = null
  mockAuthError.value = errorMessage
})
const mockSignOut = vi.fn(async () => {
  mockClearSession(null)
})
const mockSetSession = vi.fn(
  (nextUser: UserProfile, token: string, provider: 'supabase' | 'mock' = 'mock') => {
    mockUser.value = nextUser
    mockAccessToken.value = token
    mockAuthProvider.value = provider
  },
)
const mockRefreshProfile = vi.fn(async () => true)

let activeTransport: ApiTransport = mockApiTransport
const mockApiClient = createApiClient({
  mode: 'mock',
  mockTransport: (req) => activeTransport(req),
  getAccessToken: () => mockAccessToken.value,
})

Object.assign(globalThis, {
  ref,
  computed,
  watch,
  useId,
  onMounted,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  navigateTo: mockNavigateTo,
  useApiClient: () => mockApiClient,
  useAuthSession: () => ({
    user: mockUser,
    accessToken: mockAccessToken,
    authProvider: mockAuthProvider,
    signInMethod: mockSignInMethod,
    avatarUrl: mockAvatarUrl,
    authError: mockAuthError,
    setSession: mockSetSession,
    clearSession: mockClearSession,
    refreshProfile: mockRefreshProfile,
    signOut: mockSignOut,
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    displayName: 'Elena Santos',
    role: 'contributor',
    attributionPreference: 'display_name',
    consentRequired: false,
    consentNoticeVersion: '1.0',
    consentGivenAt: '2026-12-06T08:00:00.000Z',
    licenseAcceptedAt: '2026-12-06T08:00:00.000Z',
    ...overrides,
  }
}

function mountProfile() {
  return mount(ProfilePage, {
    global: { stubs: { NuxtLink: NuxtLinkStub } },
  })
}

describe('/profile page (Seam 2)', () => {
  beforeEach(() => {
    resetMockApiState()
    activeTransport = mockApiTransport
    mockUser.value = makeProfile()
    mockAccessToken.value = 'mock-contributor'
    mockAuthProvider.value = 'mock'
    mockSignInMethod.value = 'google'
    mockAvatarUrl.value = null
    mockAuthError.value = null
    mockNavigateTo.mockReset()
    mockClearSession.mockClear()
    mockSignOut.mockClear()
    mockSetSession.mockClear()
    mockRefreshProfile.mockReset()
    mockRefreshProfile.mockResolvedValue(true)
  })

  it('renders current display name, attribution preview, privacy consent, and RA 10173 links without a Contributor role badge', async () => {
    const wrapper = mountProfile()
    await flushPromises()

    expect(mockRefreshProfile).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="profile-role-badge"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="profile-signin-method"]').text()).toContain(
      'Signed in with Google',
    )

    const nameInput = wrapper.get('[data-testid="profile-display-name-input"]')
    expect((nameInput.element as HTMLInputElement).value).toBe('Elena Santos')
    expect(wrapper.get('[data-testid="profile-attribution-preview"]').text()).toContain(
      'Elena Santos',
    )
    expect(wrapper.get('[data-testid="profile-save-btn"]').attributes('disabled')).toBeDefined()

    const privacyCard = wrapper.get('[data-testid="profile-privacy-card"]').text()
    expect(privacyCard).toContain('Privacy Notice v1.0')
    expect(privacyCard).toContain('CC BY-NC 4.0')
    expect(privacyCard).toContain('Anonymous Contributor')
    expect(wrapper.find(`a[href="mailto:${COMPLIANCE_META.contactEmail}"]`).exists()).toBe(true)
    expect(wrapper.find('a[href="/data-deletion"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/privacy"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/terms"]').exists()).toBe(true)
  })

  it('displays a role badge for Reviewer and Administrator and adapts sign-in method subtitle honestly', async () => {
    mockUser.value = makeProfile({ displayName: 'Dr. Ana Reyes', role: 'reviewer' })
    mockSignInMethod.value = 'email'

    const reviewerWrapper = mountProfile()
    await flushPromises()
    expect(reviewerWrapper.get('[data-testid="profile-role-badge"]').text()).toBe('Reviewer')
    expect(reviewerWrapper.get('[data-testid="profile-signin-method"]').text()).toContain(
      'Signed in with email',
    )

    mockUser.value = makeProfile({ displayName: 'Admin User', role: 'administrator' })
    mockSignInMethod.value = null

    const adminWrapper = mountProfile()
    await flushPromises()
    expect(adminWrapper.get('[data-testid="profile-role-badge"]').text()).toBe('Administrator')
    expect(adminWrapper.find('[data-testid="profile-signin-method"]').exists()).toBe(false)
  })

  it('refreshes from GET /v1/me on mount without clobbering unsaved edits', async () => {
    let resolveRefresh!: (value: boolean) => void
    mockRefreshProfile.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveRefresh = resolve
        }),
    )

    const wrapper = mountProfile()
    const input = wrapper.get('[data-testid="profile-display-name-input"]')
    await input.setValue('My Unsaved Name')

    mockUser.value = makeProfile({ displayName: 'Updated Elsewhere' })
    resolveRefresh(true)
    await flushPromises()

    expect((input.element as HTMLInputElement).value).toBe('My Unsaved Name')
  })

  it('toggles attribution preview, sends only modified PATCH fields, updates session, and shows retroactive feedback', async () => {
    const patchBodies: unknown[] = []
    activeTransport = (req) => {
      if (req.method === 'PATCH' && req.path === '/v1/me') {
        patchBodies.push(req.body)
      }
      return mockApiTransport(req)
    }

    const wrapper = mountProfile()
    await flushPromises()

    const toggle = wrapper.get('[data-testid="profile-attribution-switch"]')
    await toggle.setValue(false)

    expect(wrapper.get('[data-testid="profile-attribution-preview"]').text()).toContain(
      'Anonymous Contributor',
    )
    expect(wrapper.get('[data-testid="profile-save-btn"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(patchBodies).toEqual([{ attributionPreference: 'anonymous' }])
    expect(mockSetSession).toHaveBeenCalledTimes(1)
    expect(mockUser.value?.attributionPreference).toBe('anonymous')
    expect(wrapper.get('[data-testid="profile-save-feedback"]').text()).toContain(
      'Anonymous Contributor',
    )
    expect(wrapper.get('[data-testid="profile-save-feedback"]').text()).toContain(
      'all of your approved observations',
    )
    expect(wrapper.get('[data-testid="profile-save-btn"]').attributes('disabled')).toBeDefined()
  })

  it('updates displayName through the form and confirms the updated name in feedback and session', async () => {
    const patchBodies: unknown[] = []
    activeTransport = (req) => {
      if (req.method === 'PATCH' && req.path === '/v1/me') {
        patchBodies.push(req.body)
      }
      return mockApiTransport(req)
    }

    const wrapper = mountProfile()
    await flushPromises()

    const input = wrapper.get('[data-testid="profile-display-name-input"]')
    await input.setValue('  Elena M. Santos  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(patchBodies).toEqual([{ displayName: 'Elena M. Santos' }])
    expect(mockUser.value?.displayName).toBe('Elena M. Santos')
    expect((input.element as HTMLInputElement).value).toBe('Elena M. Santos')
    expect(wrapper.get('[data-testid="profile-save-feedback"]').text()).toContain('Elena M. Santos')
    expect(wrapper.get('[data-testid="profile-save-btn"]').attributes('disabled')).toBeDefined()
  })

  it('prevents saving blank display names and shows inline validation feedback', async () => {
    const wrapper = mountProfile()
    await flushPromises()

    const input = wrapper.get('[data-testid="profile-display-name-input"]')
    await input.setValue('   ')

    expect(wrapper.get('[data-testid="profile-save-btn"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Enter a display name.')
  })

  it('renders Consent Re-prompt and no-consent states in Your privacy', async () => {
    mockUser.value = makeProfile({
      consentRequired: true,
      consentNoticeVersion: '1.0',
      consentGivenAt: '2026-11-10T08:00:00.000Z',
    })
    const repromptWrapper = mountProfile()
    await flushPromises()

    expect(repromptWrapper.find('[data-testid="profile-consent-reprompt"]').exists()).toBe(true)
    expect(
      repromptWrapper.find('a[href="/onboarding/consent?redirect=/profile"]').exists(),
    ).toBe(true)

    mockUser.value = makeProfile({
      role: 'reviewer',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    })
    const noneWrapper = mountProfile()
    await flushPromises()

    expect(noneWrapper.find('[data-testid="profile-consent-none"]').exists()).toBe(true)
    expect(noneWrapper.find('a[href="/onboarding/consent?redirect=/profile"]').exists()).toBe(true)
  })

  it('preserves unsaved edits and shows an inline error callout when PATCH /v1/me fails with 503', async () => {
    activeTransport = (req) => {
      if (req.method === 'PATCH' && req.path === '/v1/me') {
        return {
          status: 503,
          body: {
            data: null,
            feedback: {
              opCode: 'DATABASE_UNAVAILABLE',
              message: 'Database is temporarily unavailable.',
            },
          },
        }
      }
      return mockApiTransport(req)
    }

    const wrapper = mountProfile()
    await flushPromises()

    const input = wrapper.get('[data-testid="profile-display-name-input"]')
    await input.setValue('Elena Revised')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect((input.element as HTMLInputElement).value).toBe('Elena Revised')
    expect(wrapper.get('[data-testid="profile-save-feedback"]').text()).toContain(
      'Database is temporarily unavailable.',
    )
    expect(mockNavigateTo).not.toHaveBeenCalled()
  })

  it('clears session and redirects to /sign-in?redirect=/profile on 401 AUTH_REQUIRED', async () => {
    activeTransport = (req) => {
      if (req.method === 'PATCH' && req.path === '/v1/me') {
        return {
          status: 401,
          body: {
            data: null,
            feedback: {
              opCode: 'AUTH_REQUIRED',
              message: 'Authentication is required.',
            },
          },
        }
      }
      return mockApiTransport(req)
    }

    const wrapper = mountProfile()
    await flushPromises()

    await wrapper.get('[data-testid="profile-display-name-input"]').setValue('Elena Revised')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(mockClearSession).toHaveBeenCalledTimes(1)
    expect(mockNavigateTo).toHaveBeenCalledWith('/sign-in?redirect=/profile', { replace: true })
  })

  it('redirects to /sign-in?redirect=/profile when on-mount refreshProfile clears an expired session', async () => {
    mockRefreshProfile.mockImplementation(async () => {
      mockClearSession('Your session has expired. Please sign in again.')
      return false
    })

    mountProfile()
    await flushPromises()

    expect(mockNavigateTo).toHaveBeenCalledWith('/sign-in?redirect=/profile', { replace: true })
  })

  it('renders the account avatar image when available and falls back to the initial on error', async () => {
    mockAvatarUrl.value = 'https://lh3.googleusercontent.com/a/example-photo'

    const wrapper = mountProfile()
    await flushPromises()

    const img = wrapper.get('[data-testid="profile-avatar-image"]')
    expect(img.attributes('src')).toBe('https://lh3.googleusercontent.com/a/example-photo')
    expect(img.attributes('referrerpolicy')).toBe('no-referrer')
    expect(wrapper.find('[data-testid="profile-avatar-initial"]').exists()).toBe(false)

    await img.trigger('error')
    expect(wrapper.find('[data-testid="profile-avatar-image"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="profile-avatar-initial"]').text()).toBe('E')
  })

  it('signs out immediately and redirects to Explore (/)', async () => {
    const wrapper = mountProfile()
    await flushPromises()

    await wrapper.get('[data-testid="profile-sign-out-btn"]').trigger('click')
    await flushPromises()

    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockNavigateTo).toHaveBeenCalledWith('/', { replace: true })
  })
})
