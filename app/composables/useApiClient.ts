import { createApiClient, type ApiClient, type ApiMode } from '~/utils/apiClient'
import { mockApiTransport } from '~/utils/mockApi'

export function useApiClient(): ApiClient {
  const config = useRuntimeConfig()
  const { accessToken } = useAuthSession()

  const mode: ApiMode = config.public.apiMode === 'mock' ? 'mock' : 'live'

  return createApiClient({
    baseUrl: String(config.public.apiBaseUrl ?? ''),
    mode,
    getAccessToken: () => accessToken.value,
    mockTransport: mockApiTransport,
  })
}
