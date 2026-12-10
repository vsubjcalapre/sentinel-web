import { createApiClient, type ApiClient, type ApiMode } from '~/utils/apiClient'
import { CONSENT_ONBOARDING_PATH } from '~/utils/contributorConsent'
import { mockApiTransport } from '~/utils/mockApi'

export function useApiClient(): ApiClient {
  const config = useRuntimeConfig()
  const auth = useAuthSession()

  const mode: ApiMode = config.public.apiMode === 'mock' ? 'mock' : 'live'

  return createApiClient({
    baseUrl: String(config.public.apiBaseUrl ?? ''),
    mode,
    getAccessToken: () => auth.accessToken.value,
    mockTransport: mockApiTransport,
    onError: (error) => {
      // The Privacy Notice changed mid-session: the server is the authority (ADR 0004).
      if (error.opCode !== 'CONSENT_REQUIRED' || !import.meta.client) return
      auth.markConsentRequired()
      const route = useRoute()
      if (route.path === CONSENT_ONBOARDING_PATH) return
      void navigateTo(
        `${CONSENT_ONBOARDING_PATH}?redirect=${encodeURIComponent(route.fullPath)}`,
      )
    },
  })
}
