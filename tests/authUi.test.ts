import { computed, onMounted, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SignInPage from '~/pages/sign-in.vue'
import AuthCallbackPage from '~/pages/auth/callback.vue'
import type { UserProfile } from '~/types/api'

const mockUser = ref<UserProfile | null>(null)
const mockAccessToken = ref<string | null>(null)
const mockAuthError = ref<string | null>(null)
const mockCanUseTestPasswordAuth = ref(false)
const mockCanUseMockAuth = ref(false)
const mockRouteQuery = ref<Record<string, string>>({})

const mockSignInWithGoogle = vi.fn(async () => true)
const mockSignInWithPassword = vi.fn(async () => true)
const mockSignInAsMockRole = vi.fn(async () => true)
const mockHandleOAuthCallback = vi.fn(async () => true)
const mockRefreshProfile = vi.fn(async () => true)
const mockSignOut = vi.fn(async () => {
  mockUser.value = null
  mockAccessToken.value = null
})
const mockNavigateTo = vi.fn(async () => {})

Object.assign(globalThis, {
  ref,
  computed,
  onMounted,
  useHead: vi.fn(),
  navigateTo: mockNavigateTo,
  useRoute: () => ({
    path: '/sign-in',
    query: mockRouteQuery.value,
  }),
  useAuthSession: () => ({
    user: mockUser,
    accessToken: mockAccessToken,
    role: computed(() => mockUser.value?.role ?? null),
    isAuthenticated: computed(() => mockUser.value !== null && Boolean(mockAccessToken.value)),
    authError: mockAuthError,
    canUseTestPasswordAuth: mockCanUseTestPasswordAuth,
    canUseMockAuth: mockCanUseMockAuth,
    signInWithGoogle: mockSignInWithGoogle,
    signInWithPassword: mockSignInWithPassword,
    signInAsMockRole: mockSignInAsMockRole,
    handleOAuthCallback: mockHandleOAuthCallback,
    refreshProfile: mockRefreshProfile,
    signOut: mockSignOut,
  }),
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

describe('sign-in and OAuth callback UI', () => {
  beforeEach(() => {
    mockUser.value = null
    mockAccessToken.value = null
    mockAuthError.value = null
    mockCanUseTestPasswordAuth.value = false
    mockCanUseMockAuth.value = false
    mockRouteQuery.value = {}
    vi.clearAllMocks()
  })

  it('hides email/password and mock sign-in in production and shows Google Sign-In only', async () => {
    mockRouteQuery.value = { redirect: '/review' }
    const wrapper = mount(SignInPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(wrapper.find('[data-testid="google-sign-in-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="test-password-form-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="mock-auth-section"]').exists()).toBe(false)

    await wrapper.get('[data-testid="google-sign-in-btn"]').trigger('click')
    expect(mockSignInWithGoogle).toHaveBeenCalledWith('/review')
  })

  it('renders the seeded email/password form only when explicitly enabled outside production', async () => {
    mockCanUseTestPasswordAuth.value = true

    const wrapper = mount(SignInPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(wrapper.find('[data-testid="test-password-form-section"]').exists()).toBe(true)
    await wrapper.get('[data-testid="test-email-input"]').setValue('reviewer@example.com')
    await wrapper.get('[data-testid="test-password-input"]').setValue('pass1234')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(mockSignInWithPassword).toHaveBeenCalledWith('reviewer@example.com', 'pass1234')
    expect(mockNavigateTo).toHaveBeenCalledWith('/', { replace: true })
  })

  it('renders New Contributor mock sign-in outside production and signs in as newcomer', async () => {
    mockCanUseMockAuth.value = true

    const wrapper = mount(SignInPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(wrapper.find('[data-testid="mock-auth-section"]').exists()).toBe(true)
    await wrapper.get('[data-testid="mock-signin-newcomer"]').trigger('click')
    await flushPromises()

    expect(mockSignInAsMockRole).toHaveBeenCalledWith('newcomer')
  })

  it('shows signed-in state and Sign out button when already authenticated', async () => {
    mockUser.value = {
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: false,
      consentNoticeVersion: '1.0',
      consentGivenAt: '2026-11-10T08:00:00Z',
      licenseAcceptedAt: '2026-11-10T08:00:00Z',
    }
    mockAccessToken.value = 'mock-contributor'

    const wrapper = mount(SignInPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(wrapper.find('[data-testid="signed-in-panel"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Elena Santos')
    await wrapper.get('[data-testid="sign-in-page-sign-out-btn"]').trigger('click')
    await flushPromises()

    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(mockNavigateTo).toHaveBeenCalledWith('/', { replace: true })
  })

  it('AuthCallbackPage exchanges PKCE code and redirects to sanitized target', async () => {
    mockRouteQuery.value = { code: 'pkce-xyz', redirect: '/submit' }
    mockHandleOAuthCallback.mockResolvedValueOnce(true)

    mount(AuthCallbackPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })
    await flushPromises()

    expect(mockHandleOAuthCallback).toHaveBeenCalledWith('pkce-xyz')
    expect(mockNavigateTo).toHaveBeenCalledWith('/submit', { replace: true })
  })

  it('AuthCallbackPage shows error and retry controls if profile bootstrap fails', async () => {
    mockRouteQuery.value = { code: 'pkce-xyz' }
    mockAccessToken.value = 'valid-token'
    mockAuthError.value = 'API temporarily unavailable.'
    mockHandleOAuthCallback.mockResolvedValueOnce(false)

    const wrapper = mount(AuthCallbackPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="callback-error"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('API temporarily unavailable.')
    expect(wrapper.find('[data-testid="callback-retry-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="callback-sign-out-btn"]').exists()).toBe(true)
  })
})
