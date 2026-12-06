import type { UserProfile, UserRole } from '~/types/api'

export interface AuthSessionState {
  user: UserProfile | null
  accessToken: string | null
}

/**
 * Lightweight session seam for BioMap Leyte web.
 * Defaults to an unauthenticated Public Visitor until #2 (Supabase Auth) wires live sign-in.
 */
export function useAuthSession() {
  const state = useState<AuthSessionState>('bm-auth-session', () => ({
    user: null,
    accessToken: null,
  }))

  const user = computed(() => state.value.user)
  const accessToken = computed(() => state.value.accessToken)
  const role = computed<UserRole | null>(() => state.value.user?.role ?? null)
  const isAuthenticated = computed(() => state.value.user !== null && Boolean(state.value.accessToken))

  function setSession(nextUser: UserProfile, token: string) {
    state.value = {
      user: nextUser,
      accessToken: token,
    }
  }

  function clearSession() {
    state.value = {
      user: null,
      accessToken: null,
    }
  }

  return {
    user,
    accessToken,
    role,
    isAuthenticated,
    setSession,
    clearSession,
  }
}
