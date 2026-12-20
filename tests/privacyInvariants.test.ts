import { beforeEach, describe, expect, it } from 'vitest'
import type {
  ApiUserProfile,
  ContributorObservation,
  PublicObservationDetail,
  PublicObservationSummary,
  ReportSummary,
} from '~/types/api'
import { ApiClientError, createApiClient } from '~/utils/apiClient'
import { evaluateRouteAccess } from '~/utils/authGuard'
import { toUserProfile } from '~/utils/contributorConsent'
import { mockApiTransport, publishMockPrivacyNotice, resetMockApiState } from '~/utils/mockApi'
import { normalizeReportPayload, serializeReportToCsv } from '~/utils/reports'

const FORBIDDEN_PUBLIC_KEYS = new Set([
  'exactLocation',
  'exact_location',
  'aiAnalysis',
  'ai_analysis',
  'contributorId',
  'contributor_id',
  'userId',
  'user_id',
  'email',
  'reviewHistory',
  'review_history',
  'claimedBy',
  'claimed_by',
])

const ISO_DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function collectKeysRecursively(value: unknown, keys: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectKeysRecursively(item, keys)
    }
    return keys
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      keys.push(key)
      collectKeysRecursively(nested, keys)
    }
  }
  return keys
}

function createMockClient(token: string | null = null) {
  return createApiClient({
    mode: 'mock',
    mockTransport: mockApiTransport,
    getAccessToken: () => token,
  })
}

describe('Web MVP privacy invariants', () => {
  beforeEach(() => {
    resetMockApiState()
  })

  it('never exposes Exact Location, AI Analysis, or contributor ID on public Explore or Observation Detail payloads', async () => {
    const publicClient = createMockClient(null)
    const listRes = await publicClient.get<PublicObservationSummary[]>('/v1/observations', {
      auth: false,
    })

    expect(listRes.data.length).toBeGreaterThan(0)

    const listKeys = collectKeysRecursively(listRes.data)
    for (const forbidden of FORBIDDEN_PUBLIC_KEYS) {
      expect(listKeys).not.toContain(forbidden)
    }

    let checkedSensitive = false
    for (const item of listRes.data) {
      const detailRes = await publicClient.get<PublicObservationDetail>(
        `/v1/observations/${item.id}`,
        { auth: false },
      )
      const detailKeys = collectKeysRecursively(detailRes.data)
      for (const forbidden of FORBIDDEN_PUBLIC_KEYS) {
        expect(detailKeys).not.toContain(forbidden)
      }

      if (detailRes.data.isSensitive) {
        checkedSensitive = true
        expect(detailRes.data.publicLocation.isGridMasked).toBe(true)
        expect(detailRes.data.publicLocation.gridPrecisionKm).toBe(5)
      }
    }

    expect(checkedSensitive).toBe(true)
  })

  it('publishes observation dates at date-only precision (YYYY-MM-DD) on public routes', async () => {
    const publicClient = createMockClient(null)
    const listRes = await publicClient.get<PublicObservationSummary[]>('/v1/observations', {
      auth: false,
    })

    expect(listRes.data.length).toBeGreaterThan(0)

    for (const item of listRes.data) {
      expect(item.observedOn).toMatch(ISO_DATE_ONLY_PATTERN)
      expect(item.observedOn).not.toContain('T')

      const detailRes = await publicClient.get<PublicObservationDetail>(
        `/v1/observations/${item.id}`,
        { auth: false },
      )
      expect(detailRes.data.observedOn).toMatch(ISO_DATE_ONLY_PATTERN)
      expect(detailRes.data.observedOn).not.toContain('T')
    }
  })

  it('blocks Contributor routes and write actions until Contributor Consent is recorded, and re-blocks after Privacy Notice bump', async () => {
    const newcomerClient = createMockClient('mock-newcomer')
    const meBefore = await newcomerClient.get<ApiUserProfile>('/v1/me')
    const profileBefore = toUserProfile(meBefore.data)

    expect(profileBefore.consentRequired).toBe(true)
    expect(
      evaluateRouteAccess({
        path: '/submit',
        fullPath: '/submit',
        isAuthenticated: true,
        role: profileBefore.role,
        needsConsent: profileBefore.consentRequired,
        hasSessionToken: true,
      }),
    ).toEqual({
      action: 'redirect',
      to: '/onboarding/consent?redirect=%2Fsubmit',
    })

    const blockedActions: Array<() => Promise<unknown>> = [
      () =>
        newcomerClient.post('/v1/uploads', {
          fileType: 'image/jpeg',
          fileSize: 120_000,
        }),
      () =>
        newcomerClient.post('/v1/observations', {
          clientUuid: '11111111-1111-4111-8111-111111111111',
          taxonId: 'taxon-tarsier',
          claimedName: null,
          wildlifeCategory: 'mammal',
          observedOn: '2026-12-10',
          exactLocation: { latitude: 11.2, longitude: 124.8 },
          locationAccuracyM: 12,
          isSensitive: true,
          fieldNotes: 'Observed at dusk.',
          mediaIds: ['media-mock-1'],
        }),
    ]

    for (const runAction of blockedActions) {
      await expect(runAction()).rejects.toMatchObject({
        name: 'ApiClientError',
        status: 403,
        opCode: 'CONSENT_REQUIRED',
      } satisfies Partial<ApiClientError>)
    }

    const noticeRes = await newcomerClient.get<{ uuid: string }>('/v1/privacy-notice/current', {
      auth: false,
    })
    await newcomerClient.post('/v1/me/consent', {
      privacyNoticeUuid: noticeRes.data.uuid,
      displayName: 'New Contributor',
      attributionPreference: 'display_name',
      acceptPrivacyNotice: true,
      acceptLicense: true,
    })

    const meAfter = await newcomerClient.get<ApiUserProfile>('/v1/me')
    const profileAfter = toUserProfile(meAfter.data)
    expect(profileAfter.consentRequired).toBe(false)
    expect(profileAfter.attributionPreference).toBe('display_name')
    expect(
      evaluateRouteAccess({
        path: '/submit',
        fullPath: '/submit',
        isAuthenticated: true,
        role: profileAfter.role,
        needsConsent: profileAfter.consentRequired,
        hasSessionToken: true,
      }),
    ).toEqual({ action: 'allow' })

    const created = await newcomerClient.post<ContributorObservation>('/v1/observations', {
      clientUuid: '22222222-2222-4222-8222-222222222222',
      taxonId: 'taxon-tarsier',
      claimedName: null,
      wildlifeCategory: 'mammal',
      observedOn: '2026-12-10',
      exactLocation: { latitude: 11.2, longitude: 124.8 },
      locationAccuracyM: 12,
      isSensitive: true,
      fieldNotes: 'Observed at dusk.',
      mediaIds: ['media-mock-1'],
    })
    expect(created.data.id).toBeTruthy()

    // Material Privacy Notice bump must trigger Consent Re-prompt and block writes again.
    publishMockPrivacyNotice('1.2', '2026-12-20')
    const meAfterBump = await newcomerClient.get<ApiUserProfile>('/v1/me')
    expect(toUserProfile(meAfterBump.data).consentRequired).toBe(true)

    await expect(
      newcomerClient.post('/v1/uploads', {
        fileType: 'image/jpeg',
        fileSize: 120_000,
      }),
    ).rejects.toMatchObject({
      status: 403,
      opCode: 'CONSENT_REQUIRED',
    })
  })

  it('never exposes raw numbers 1..4 for suppressed Report buckets in API responses, normalized summaries, or CSV exports', async () => {
    const adminClient = createMockClient('mock-administrator')
    const reportRes = await adminClient.get<ReportSummary>('/v1/reports', {
      query: {
        date_from: '2026-06-01',
        date_to: '2026-12-17',
      },
    })

    const summary = normalizeReportPayload(reportRes.data, {
      dateFrom: '2026-06-01',
      dateTo: '2026-12-17',
    })

    const breakdownCounts = [
      ...Object.values(summary.byStatus),
      ...Object.values(summary.byCategory),
      ...summary.byMonth.map((entry) => entry.count),
    ]

    expect(breakdownCounts).toContain('<5')
    for (const count of breakdownCounts) {
      if (typeof count === 'number') {
        expect(count === 0 || count >= 5).toBe(true)
      } else {
        expect(count).toBe('<5')
      }
    }

    const csv = serializeReportToCsv(summary)
    expect(csv).toContain(',<5')
    for (const line of csv.trim().split('\r\n').slice(1)) {
      const [section, , countCell] = line.split(',')
      if (section === 'status' || section === 'category' || section === 'month') {
        if (countCell !== '<5') {
          const parsed = Number(countCell)
          expect(parsed === 0 || parsed >= 5).toBe(true)
        }
      }
    }

    // Non-administrator roles must never access aggregate Reports.
    const reviewerClient = createMockClient('mock-reviewer')
    await expect(reviewerClient.get('/v1/reports')).rejects.toMatchObject({ status: 403 })

    const contributorClient = createMockClient('mock-contributor')
    await expect(contributorClient.get('/v1/reports')).rejects.toMatchObject({ status: 403 })
  })
})
