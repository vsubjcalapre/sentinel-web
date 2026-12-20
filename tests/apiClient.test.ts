import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiClientError, createApiClient } from '~/utils/apiClient'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'
import { useApiClient } from '~/composables/useApiClient'
import type {
  AiAnalysisSummary,
  ApiUserProfile,
  ContributorObservation,
  HealthData,
  PublicObservation,
  PublicObservationDetail,
  RecordConsentRequest,
  ReportSummary,
  ReviewQueueItem,
} from '~/types/api'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('createApiClient (live mode)', () => {
  it('parses sentinel-api envelopes, serializes query params, and attaches Bearer tokens', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        data: { status: 'ok', service: 'sentinel-api' },
        feedback: { opCode: 'HEALTH_OK', message: 'Service is healthy.' },
      }),
    )

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test/',
      mode: 'live',
      getAccessToken: () => 'jwt-token-123',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const res = await client.get<HealthData>('/v1/health', {
      query: { category: 'bird', empty: '', skipped: undefined },
    })

    expect(res.data).toEqual({ status: 'ok', service: 'sentinel-api' })
    expect(res.feedback.opCode).toBe('HEALTH_OK')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api.biomap.test/v1/health?category=bird')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token-123')
  })

  it('omits Authorization header when auth is explicitly false', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        data: [],
        feedback: { opCode: 'OK', message: 'Loaded.' },
      }),
    )

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      getAccessToken: () => 'jwt-token-123',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    await client.get('/v1/observations', { auth: false })
    const [, init] = fetchMock.mock.calls[0]!
    expect((init?.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('posts the exact consent contract with a Bearer token in live mode', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        data: {},
        feedback: { opCode: 'CONSENT_RECORDED', message: 'Contributor Consent recorded.' },
      }),
    )
    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      getAccessToken: () => 'consent-token',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })
    const body: RecordConsentRequest = {
      privacyNoticeUuid: '11111111-1111-4111-8111-111111111111',
      displayName: 'Elena Santos',
      attributionPreference: 'anonymous',
      acceptPrivacyNotice: true,
      acceptLicense: true,
    }

    await client.post('/v1/me/consent', body)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api.biomap.test/v1/me/consent')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(
      '{"privacyNoticeUuid":"11111111-1111-4111-8111-111111111111","displayName":"Elena Santos","attributionPreference":"anonymous","acceptPrivacyNotice":true,"acceptLicense":true}',
    )
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer consent-token',
    )
  })

  it('normalizes non-2xx API error envelopes into ApiClientError', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          data: null,
          feedback: { opCode: 'AUTH_REQUIRED', message: 'Authentication is required.' },
        },
        401,
      ),
    )

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    await expect(client.get('/v1/me')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 401,
      opCode: 'AUTH_REQUIRED',
      message: 'Authentication is required.',
    })
  })

  it('throws ApiClientError with NETWORK_ERROR when fetch rejects', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    await expect(client.get('/v1/health')).rejects.toMatchObject({
      status: 0,
      opCode: 'NETWORK_ERROR',
    })
  })

  it('throws ApiClientError with INVALID_RESPONSE when payload is not an envelope', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }, 200))

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    await expect(client.get('/v1/health')).rejects.toBeInstanceOf(ApiClientError)
    await expect(client.get('/v1/health')).rejects.toMatchObject({
      status: 200,
      opCode: 'INVALID_RESPONSE',
    })
  })

  it('maps non-JSON HTTP error responses using fallbackOpCodeForStatus', async () => {
    const fetchMock = vi.fn(
      async () => new Response('<html>503 Service Unavailable</html>', { status: 503, statusText: 'Service Unavailable' }),
    )

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    await expect(client.get('/v1/health')).rejects.toMatchObject({
      status: 503,
      opCode: 'SERVICE_UNAVAILABLE',
    })
  })

  it('throws SERVICE_UNAVAILABLE when mock mode has no mockTransport configured', async () => {
    const client = createApiClient({ mode: 'mock' })
    await expect(client.get('/v1/health')).rejects.toMatchObject({
      status: 503,
      opCode: 'SERVICE_UNAVAILABLE',
    })
  })

  it('parses Retry-After seconds onto ApiClientError for 429 RATE_LIMITED responses', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: null,
            feedback: { opCode: 'RATE_LIMITED', message: 'Please wait before retrying AI Analysis.' },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': '45',
            },
          },
        ),
    )

    const client = createApiClient({
      baseUrl: 'https://api.biomap.test',
      mode: 'live',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    await expect(client.post('/v1/me/observations/obs-1/ai/retry')).rejects.toMatchObject({
      status: 429,
      opCode: 'RATE_LIMITED',
      retryAfterSeconds: 45,
    })
  })
})

describe('useApiClient composable runtime toggle', () => {
  it('switches between mock and live modes from runtimeConfig.public.apiMode', async () => {
    const mockConfig = { public: { apiBaseUrl: 'https://api.biomap.test', apiMode: 'mock' } }
    Object.assign(globalThis, {
      useRuntimeConfig: () => mockConfig,
      useAuthSession: () => ({ accessToken: ref<string | null>('mock-contributor') }),
    })

    const mockClient = useApiClient()
    expect(mockClient.mode).toBe('mock')
    const health = await mockClient.get<HealthData>('/v1/health')
    expect(health.feedback.opCode).toBe('HEALTH_OK')

    mockConfig.public.apiMode = 'live'
    const liveClient = useApiClient()
    expect(liveClient.mode).toBe('live')
  })
})

describe('createApiClient (mock fixture mode)', () => {
  it('returns filtered public observations with Public Location only and date-only dates', async () => {
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
    })

    const all = await client.get<PublicObservation[]>('/v1/observations')
    expect(all.data.length).toBeGreaterThanOrEqual(2)

    for (const obs of all.data) {
      expect(obs.observedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(obs.license).toBe('CC BY-NC 4.0')
      expect('exactLocation' in obs).toBe(false)
      expect('aiAnalysis' in obs).toBe(false)
    }

    const mammals = await client.get<PublicObservation[]>('/v1/observations', {
      query: { category: 'mammal' },
    })
    expect(mammals.data.length).toBeGreaterThanOrEqual(1)
    const sensitiveMammal = mammals.data.find((obs) => obs.isSensitive)
    expect(sensitiveMammal).toBeDefined()
    expect(sensitiveMammal!.publicLocation.isGridMasked).toBe(true)
    expect(sensitiveMammal!.publicLocation.gridPrecisionKm).toBe(5)
  })

  it('returns 200 for known observation detail and 404 NOT_FOUND for unknown IDs', async () => {
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
    })

    const detail = await client.get<PublicObservationDetail>('/v1/observations/obs-baybay-001')
    expect(detail.data.id).toBe('obs-baybay-001')

    await expect(client.get('/v1/observations/does-not-exist')).rejects.toMatchObject({
      status: 404,
      opCode: 'NOT_FOUND',
    })
  })

  it('enforces role boundaries on /v1/me, /v1/review/observations, and /v1/reports', async () => {
    let token: string | null = null
    const client = createApiClient({
      mode: 'mock',
      getAccessToken: () => token,
      mockTransport: mockApiTransport,
    })

    // Unauthenticated & invalid token both return 401 AUTH_REQUIRED
    await expect(client.get('/v1/me')).rejects.toMatchObject({ status: 401, opCode: 'AUTH_REQUIRED' })
    token = 'unknown-invalid-token'
    await expect(client.get('/v1/me')).rejects.toMatchObject({ status: 401, opCode: 'AUTH_REQUIRED' })

    // Contributor cannot access review queue or reports, but can submit & update profile
    token = 'mock-contributor'
    const contributor = await client.get<ApiUserProfile>('/v1/me')
    expect(contributor.data.role).toBe('contributor')
    const updatedProfile = await client.patch<ApiUserProfile>('/v1/me', {
      displayName: 'Elena S.',
      attributionPreference: 'anonymous',
    })
    expect(updatedProfile.data.displayName).toBe('Elena S.')
    expect(updatedProfile.data.attributionPreference).toBe('anonymous')

    const created = await client.post<ContributorObservation>('/v1/observations', {
      claimedName: 'Philippine Tarsier',
      isSensitive: true,
    })
    expect(created.data.status).toBe('pending')
    expect(created.data.isSensitive).toBe(true)

    await expect(client.get('/v1/review/queue')).rejects.toMatchObject({
      status: 403,
      opCode: 'FORBIDDEN',
    })
    await expect(client.get('/v1/reports')).rejects.toMatchObject({
      status: 403,
      opCode: 'FORBIDDEN',
    })

    // Reviewer can access review queue, not reports
    token = 'mock-reviewer'
    const queue = await client.get<ReviewQueueItem[]>('/v1/review/queue')
    expect(queue.data.length).toBeGreaterThan(0)
    await expect(client.get('/v1/reports')).rejects.toMatchObject({
      status: 403,
      opCode: 'FORBIDDEN',
    })

    // Administrator can access thresholded reports with <5 suppression
    token = 'mock-administrator'
    const report = await client.get<ReportSummary>('/v1/reports')
    expect(report.data.byStatus.pending).toBe('<5')
  })

  it('supports stateful edit, withdraw, and AI retry lifecycle on Contributor observations', async () => {
    resetMockApiState()
    const client = createApiClient({
      mode: 'mock',
      getAccessToken: () => 'mock-contributor',
      mockTransport: mockApiTransport,
    })

    const listed = await client.get<ContributorObservation[]>('/v1/me/observations')
    const needsChanges = listed.data.find((obs) => obs.status === 'needs_changes')
    const pendingFailedAi = listed.data.find(
      (obs) => obs.status === 'pending' && obs.aiAnalysis?.status === 'failed',
    )
    const claimed = listed.data.find((obs) => obs.status === 'claimed')

    expect(needsChanges).toBeDefined()
    expect(pendingFailedAi).toBeDefined()
    expect(claimed).toBeDefined()

    // Edit allowed in needs_changes and transitions back to pending
    const edited = await client.patch<ContributorObservation>(
      `/v1/observations/${needsChanges!.id}`,
      {
        taxonId: null,
        claimedName: 'Collared Kingfisher (clearer wing photo)',
        fieldNotes: 'Updated with clear wing plumage note.',
      },
    )
    expect(edited.data.status).toBe('pending')
    expect(edited.data.reviewReason).toBeNull()
    expect(edited.data.claimedName).toBe('Collared Kingfisher (clearer wing photo)')

    // Edit blocked once no longer in needs_changes
    await expect(
      client.patch(`/v1/observations/${needsChanges!.id}`, { fieldNotes: 'Second edit' }),
    ).rejects.toMatchObject({
      status: 409,
      opCode: 'INVALID_STATUS_TRANSITION',
    })

    // AI retry succeeds on failed AI analysis and returns full suggestions[] shape
    const retried = await client.post<AiAnalysisSummary>(
      `/v1/me/observations/${pendingFailedAi!.id}/ai/retry`,
    )
    expect(retried.feedback.opCode).toBe('AI_ANALYSIS_COMPLETED')
    expect(retried.data.status).toBe('completed')
    expect(retried.data.disclaimer).toBe('AI-assisted suggestion — not verified')
    expect(retried.data.suggestions?.length).toBeGreaterThan(0)

    // Retrying again when already completed returns 409 CONFLICT
    await expect(
      client.post(`/v1/me/observations/${pendingFailedAi!.id}/ai/retry`),
    ).rejects.toMatchObject({
      status: 409,
      opCode: 'CONFLICT',
    })

    // Withdraw succeeds on unclaimed pending observation
    const withdrawn = await client.post<{ status: string }>(
      `/v1/observations/${pendingFailedAi!.id}/withdraw`,
    )
    expect(withdrawn.data.status).toBe('withdrawn')

    // Withdraw blocked on claimed observation with 409 ALREADY_CLAIMED
    await expect(
      client.post(`/v1/observations/${claimed!.id}/withdraw`),
    ).rejects.toMatchObject({
      status: 409,
      opCode: 'ALREADY_CLAIMED',
    })

    resetMockApiState()
  })
})

afterEach(() => {
  resetMockApiState()
})
