import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApiClient } from '~/utils/apiClient'
import { mockApiTransport } from '~/utils/mockApi'
import type { UserProfile } from '~/types/api'

const mockSupabaseAuth = {
  getSession: vi.fn(),
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}

const mockSupabaseClient = {
  auth: mockSupabaseAuth,
}

let supabaseConfigured = true

vi.mock('~/utils/supabaseClient', () => ({
  getSupabaseBrowserClient: () => (supabaseConfigured ? mockSupabaseClient : null),
  resetSupabaseBrowserClientCache: vi.fn(),
}))

const runtimeConfig = {
  public: {
    policyVersion: '1.0',
    apiBaseUrl: '',
    apiMode: 'live',
    appEnv: 'development',
    enableTestPasswordAuth: false,
    supabaseUrl: 'https://example.supabase.co',
    supabaseAnonKey: 'anon-key',
  },
}

const stateStore = new Map<string, ReturnType<typeof ref>>()
let activeApiClient = createApiClient({
  mode: 'mock',
  mockTransport: mockApiTransport,
  getAccessToken: () => {
    const state = stateStore.get('bm-auth-session')?.value as { accessToken?: string | null } | undefined
    return state?.accessToken ?? null
  },
})

Object.assign(globalThis, {
  computed,
  ref,
  useState: <T>(key: string, init: () => T) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(init()))
    }
    return stateStore.get(key)!
  },
  useRuntimeConfig: () => runtimeConfig,
  useApiClient: () => activeApiClient,
})

import { useAuthSession } from '~/composables/useAuthSession'

describe('useAuthSession', () => {
  beforeEach(() => {
    stateStore.clear()
    supabaseConfigured = true
    runtimeConfig.public = {
      policyVersion: '1.0',
      apiBaseUrl: '',
      apiMode: 'live',
      appEnv: 'development',
      enableTestPasswordAuth: false,
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKey: 'anon-key',
    }
    vi.clearAllMocks()
    mockSupabaseAuth.signOut.mockResolvedValue({ error: null })
    activeApiClient = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => {
        const state = stateStore.get('bm-auth-session')?.value as
          | { accessToken?: string | null }
          | undefined
        return state?.accessToken ?? null
      },
    })
  })

  it('hydrates an existing Supabase session by fetching GET /v1/me', async () => {
    mockSupabaseAuth.getSession.mockResolvedValue({
      data: { session: { access_token: 'mock-reviewer' } },
      error: null,
    })

    const auth = useAuthSession()
    await auth.hydrateSession()

    expect(auth.isHydrated.value).toBe(true)
    expect(auth.isAuthenticated.value).toBe(true)
    expect(auth.role.value).toBe('reviewer')
    expect(auth.user.value?.displayName).toBe('Dr. Marco Reyes')
    expect(auth.accessToken.value).toBe('mock-reviewer')
    expect(auth.needsConsent.value).toBe(false)
  })

  it('clears session and signs out of Supabase when GET /v1/me returns 401', async () => {
    mockSupabaseAuth.getSession.mockResolvedValue({
      data: { session: { access_token: 'expired-token' } },
      error: null,
    })

    const auth = useAuthSession()
    await auth.hydrateSession()

    expect(mockSupabaseAuth.signOut).toHaveBeenCalledTimes(1)
    expect(auth.isAuthenticated.value).toBe(false)
    expect(auth.user.value).toBeNull()
    expect(auth.accessToken.value).toBeNull()
  })

  it('never infers a role when GET /v1/me fails with 503 and exposes retryable authError', async () => {
    mockSupabaseAuth.getSession.mockResolvedValue({
      data: { session: { access_token: 'live-token-123' } },
      error: null,
    })
    activeApiClient = createApiClient({
      mode: 'mock',
      mockTransport: () => ({
        status: 503,
        body: {
          data: null,
          feedback: { opCode: 'SERVICE_UNAVAILABLE', message: 'API temporarily unavailable.' },
        },
      }),
    })

    const auth = useAuthSession()
    await auth.hydrateSession()

    expect(auth.isAuthenticated.value).toBe(false)
    expect(auth.user.value).toBeNull()
    expect(auth.role.value).toBeNull()
    expect(auth.accessToken.value).toBe('live-token-123')
    expect(auth.authError.value).toContain('API temporarily unavailable')
  })

  it('blocks email/password sign-in in production even when enableTestPasswordAuth is true', async () => {
    runtimeConfig.public.appEnv = 'production'
    runtimeConfig.public.enableTestPasswordAuth = true

    const auth = useAuthSession()
    const ok = await auth.signInWithPassword('tester@example.com', 'secret')

    expect(ok).toBe(false)
    expect(mockSupabaseAuth.signInWithPassword).not.toHaveBeenCalled()
    expect(auth.authError.value).toContain('disabled')
  })

  it('allows seeded email/password sign-in in non-production when explicitly enabled', async () => {
    runtimeConfig.public.appEnv = 'development'
    runtimeConfig.public.enableTestPasswordAuth = true
    mockSupabaseAuth.signInWithPassword.mockResolvedValue({
      data: { session: { access_token: 'mock-contributor' } },
      error: null,
    })

    const auth = useAuthSession()
    const ok = await auth.signInWithPassword('tester@example.com', 'secret')

    expect(ok).toBe(true)
    expect(auth.isAuthenticated.value).toBe(true)
    expect(auth.role.value).toBe('contributor')
  })

  it('supports in-memory mock role sign-in only in non-production mock mode', async () => {
    runtimeConfig.public.appEnv = 'development'
    runtimeConfig.public.apiMode = 'mock'

    const auth = useAuthSession()
    const ok = await auth.signInAsMockRole('administrator')

    expect(ok).toBe(true)
    expect(auth.isAuthenticated.value).toBe(true)
    expect(auth.role.value).toBe('administrator')
    expect(auth.accessToken.value).toBe('mock-administrator')

    runtimeConfig.public.appEnv = 'production'
    const blocked = await auth.signInAsMockRole('contributor')
    expect(blocked).toBe(false)
  })

  it('exchanges PKCE OAuth code on callback and hydrates profile', async () => {
    mockSupabaseAuth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { access_token: 'mock-contributor' } },
      error: null,
    })

    const auth = useAuthSession()
    const ok = await auth.handleOAuthCallback('pkce-code-123')

    expect(ok).toBe(true)
    expect(mockSupabaseAuth.exchangeCodeForSession).toHaveBeenCalledWith('pkce-code-123')
    expect(auth.isAuthenticated.value).toBe(true)
    expect(auth.role.value).toBe('contributor')
  })

  it('computes needsConsent from server-decided consentRequired and supports markConsentRequired', () => {
    const auth = useAuthSession()
    const user: UserProfile = {
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    }

    auth.setSession(user, 'mock-contributor')
    expect(auth.needsConsent.value).toBe(true)

    auth.setSession({ ...user, consentRequired: false, consentNoticeVersion: '1.0' }, 'mock-contributor')
    expect(auth.needsConsent.value).toBe(false)

    auth.markConsentRequired()
    expect(auth.needsConsent.value).toBe(true)
  })

  it('signs out cleanly and clears session state', async () => {
    runtimeConfig.public.appEnv = 'development'
    runtimeConfig.public.apiMode = 'mock'

    const auth = useAuthSession()
    await auth.signInAsMockRole('contributor')
    expect(auth.isAuthenticated.value).toBe(true)

    await auth.signOut()
    expect(auth.isAuthenticated.value).toBe(false)
    expect(auth.user.value).toBeNull()
    expect(auth.accessToken.value).toBeNull()
  })

  it('ignores INITIAL_SESSION with null session so it cannot race with OAuth callback exchange', async () => {
    const auth = useAuthSession()
    auth.setSession(
      {
        displayName: 'Elena Santos',
        role: 'contributor',
        attributionPreference: 'display_name',
        consentRequired: false,
        consentNoticeVersion: '1.0',
        consentGivenAt: '2026-11-10T08:00:00Z',
        licenseAcceptedAt: '2026-11-10T08:00:00Z',
      },
      'fresh-token',
      'supabase',
    )

    await auth.syncAuthStateChange('INITIAL_SESSION', null)
    expect(auth.isAuthenticated.value).toBe(true)
    expect(auth.accessToken.value).toBe('fresh-token')

    await auth.syncAuthStateChange('SIGNED_OUT', null)
    expect(auth.isAuthenticated.value).toBe(false)
  })
})
