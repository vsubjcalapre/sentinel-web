import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import type { ApiUserProfile, UserProfile, UserRole } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import {
  isMockAuthEnabled,
  isTestPasswordAuthEnabled,
  sanitizeRedirectPath,
} from '~/utils/authGuard'
import { needsContributorConsent, toUserProfile } from '~/utils/contributorConsent'
import { getSupabaseBrowserClient } from '~/utils/supabaseClient'

export type AuthProviderKind = 'supabase' | 'mock' | null

export interface AuthSessionState {
  user: UserProfile | null
  accessToken: string | null
  authProvider: AuthProviderKind
  isHydrated: boolean
  isHydrating: boolean
  authError: string | null
}

let pendingHydration: Promise<void> | null = null

export function useAuthSession() {
  const config = useRuntimeConfig()
  const state = useState<AuthSessionState>('bm-auth-session', () => ({
    user: null,
    accessToken: null,
    authProvider: null,
    isHydrated: false,
    isHydrating: false,
    authError: null,
  }))

  const user = computed(() => state.value.user)
  const accessToken = computed(() => state.value.accessToken)
  const role = computed<UserRole | null>(() => state.value.user?.role ?? null)
  const isAuthenticated = computed(
    () => state.value.user !== null && Boolean(state.value.accessToken),
  )
  const isHydrated = computed(() => state.value.isHydrated)
  const isHydrating = computed(() => state.value.isHydrating)
  const authError = computed(() => state.value.authError)
  const authProvider = computed(() => state.value.authProvider)
  const needsConsent = computed(() => needsContributorConsent(state.value.user))

  const canUseTestPasswordAuth = computed(() =>
    isTestPasswordAuthEnabled({
      appEnv: config.public.appEnv,
      enableTestPasswordAuth: config.public.enableTestPasswordAuth,
    }),
  )

  const canUseMockAuth = computed(() =>
    isMockAuthEnabled({
      appEnv: config.public.appEnv,
      apiMode: config.public.apiMode,
    }),
  )

  function getSupabase() {
    return getSupabaseBrowserClient({
      supabaseUrl: String(config.public.supabaseUrl ?? ''),
      supabaseAnonKey: String(config.public.supabaseAnonKey ?? ''),
    })
  }

  function setSession(
    nextUser: UserProfile,
    token: string,
    provider: Exclude<AuthProviderKind, null> = 'supabase',
  ) {
    state.value = {
      ...state.value,
      user: nextUser,
      accessToken: token,
      authProvider: provider,
      isHydrated: true,
      isHydrating: false,
      authError: null,
    }
  }

  function clearSession(errorMessage: string | null = null) {
    state.value = {
      ...state.value,
      user: null,
      accessToken: null,
      authProvider: null,
      isHydrated: true,
      isHydrating: false,
      authError: errorMessage,
    }
  }

  async function bootstrapProfileWithToken(
    token: string,
    provider: Exclude<AuthProviderKind, null>,
  ): Promise<boolean> {
    state.value = {
      ...state.value,
      user: null,
      accessToken: token,
      authProvider: provider,
      authError: null,
    }

    try {
      const api = useApiClient()
      const response = await api.get<ApiUserProfile>('/v1/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
      setSession(toUserProfile(response.data), token, provider)
      return true
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        if (provider === 'supabase') {
          const supabase = getSupabase()
          if (supabase) {
            await supabase.auth.signOut().catch(() => {})
          }
        }
        clearSession('Your session has expired. Please sign in again.')
        return false
      }

      const message =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to load your BioMap Leyte profile. Please try again.'

      state.value = {
        ...state.value,
        user: null,
        accessToken: token,
        authProvider: provider,
        isHydrated: true,
        isHydrating: false,
        authError: message,
      }
      return false
    }
  }

  async function hydrateSession(): Promise<void> {
    if (state.value.isHydrated) return
    if (pendingHydration) return pendingHydration

    const run = async () => {
      state.value = { ...state.value, isHydrating: true, authError: null }

      if (state.value.authProvider === 'mock' && state.value.accessToken && state.value.user) {
        state.value = { ...state.value, isHydrated: true, isHydrating: false }
        return
      }

      const supabase = getSupabase()
      if (!supabase) {
        state.value = { ...state.value, isHydrated: true, isHydrating: false }
        return
      }

      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) {
          clearSession(error.message)
          return
        }

        const token = data.session?.access_token
        if (!token) {
          clearSession(null)
          return
        }

        await bootstrapProfileWithToken(token, 'supabase')
      } catch {
        state.value = {
          ...state.value,
          user: null,
          isHydrated: true,
          isHydrating: false,
          authError: 'Unable to restore your sign-in session.',
        }
      }
    }

    pendingHydration = run().finally(() => {
      pendingHydration = null
    })
    return pendingHydration
  }

  async function refreshProfile(): Promise<boolean> {
    const token = state.value.accessToken
    const provider = state.value.authProvider ?? 'supabase'
    if (!token) return false
    return bootstrapProfileWithToken(token, provider)
  }

  /** Server said CONSENT_REQUIRED mid-session: trust it until the profile reloads. */
  function markConsentRequired() {
    if (!state.value.user) return
    state.value = {
      ...state.value,
      user: { ...state.value.user, consentRequired: true },
    }
  }

  /** Google identity claims (given_name etc.) used to pre-fill the display name. */
  async function getGoogleMetadata(): Promise<Record<string, unknown> | null> {
    if (state.value.authProvider !== 'supabase') return null
    const supabase = getSupabase()
    if (!supabase) return null
    try {
      const { data } = await supabase.auth.getSession()
      return (data.session?.user?.user_metadata as Record<string, unknown> | undefined) ?? null
    } catch {
      return null
    }
  }

  async function signInWithGoogle(redirectPath = '/'): Promise<boolean> {
    const supabase = getSupabase()
    if (!supabase) {
      state.value = {
        ...state.value,
        authError: 'Google Sign-In is not configured for this environment yet.',
      }
      return false
    }

    state.value = { ...state.value, authError: null }
    const safeRedirect = sanitizeRedirectPath(redirectPath)
    const callbackUrl = new URL('/auth/callback', window.location.origin)
    if (safeRedirect !== '/') {
      callbackUrl.searchParams.set('redirect', safeRedirect)
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl.toString(),
      },
    })

    if (error) {
      state.value = { ...state.value, authError: error.message }
      return false
    }
    return true
  }

  async function signInWithPassword(email: string, password: string): Promise<boolean> {
    if (
      !isTestPasswordAuthEnabled({
        appEnv: config.public.appEnv,
        enableTestPasswordAuth: config.public.enableTestPasswordAuth,
      })
    ) {
      state.value = {
        ...state.value,
        authError: 'Email/password sign-in is disabled in this environment.',
      }
      return false
    }

    const supabase = getSupabase()
    if (!supabase) {
      state.value = {
        ...state.value,
        authError: 'Supabase Auth is not configured for this environment.',
      }
      return false
    }

    state.value = { ...state.value, authError: null }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error || !data.session?.access_token) {
      state.value = {
        ...state.value,
        authError: error?.message ?? 'Sign-in failed. Check your test account credentials.',
      }
      return false
    }

    return bootstrapProfileWithToken(data.session.access_token, 'supabase')
  }

  async function signInAsMockRole(nextRole: UserRole): Promise<boolean> {
    if (
      !isMockAuthEnabled({
        appEnv: config.public.appEnv,
        apiMode: config.public.apiMode,
      })
    ) {
      state.value = {
        ...state.value,
        authError: 'Mock role sign-in is disabled in this environment.',
      }
      return false
    }

    const token = `mock-${nextRole}`
    return bootstrapProfileWithToken(token, 'mock')
  }

  async function handleOAuthCallback(code: string): Promise<boolean> {
    const supabase = getSupabase()
    if (!supabase) {
      state.value = {
        ...state.value,
        isHydrated: true,
        authError: 'Supabase Auth is not configured for this environment.',
      }
      return false
    }

    state.value = { ...state.value, authError: null }
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (error || !data.session?.access_token) {
      clearSession(error?.message ?? 'Unable to complete Google Sign-In.')
      return false
    }

    return bootstrapProfileWithToken(data.session.access_token, 'supabase')
  }

  async function signOut(): Promise<void> {
    const provider = state.value.authProvider
    if (provider === 'supabase' || provider === null) {
      const supabase = getSupabase()
      if (supabase) {
        await supabase.auth.signOut().catch(() => {})
      }
    }
    clearSession(null)
  }

  async function syncAuthStateChange(
    event: AuthChangeEvent,
    session: Session | null,
  ): Promise<void> {
    if (state.value.authProvider === 'mock') return

    if (event === 'SIGNED_OUT') {
      clearSession(null)
      return
    }

    if (event === 'TOKEN_REFRESHED' && session?.access_token) {
      if (state.value.user) {
        state.value = {
          ...state.value,
          accessToken: session.access_token,
          authProvider: 'supabase',
        }
      } else {
        await bootstrapProfileWithToken(session.access_token, 'supabase')
      }
    }
  }

  return {
    user,
    accessToken,
    role,
    isAuthenticated,
    isHydrated,
    isHydrating,
    authError,
    authProvider,
    needsConsent,
    canUseTestPasswordAuth,
    canUseMockAuth,
    setSession,
    clearSession,
    hydrateSession,
    refreshProfile,
    markConsentRequired,
    getGoogleMetadata,
    signInWithGoogle,
    signInWithPassword,
    signInAsMockRole,
    handleOAuthCallback,
    signOut,
    syncAuthStateChange,
  }
}
