import type {
  ApiEnvelope,
  ContributorObservation,
  HealthData,
  OperationCode,
  PublicObservationDetail,
  ReportSummary,
  ReviewQueueItem,
  TaxonSummary,
  UserProfile,
} from '~/types/api'
import type { ApiTransport, MockTransportResponse, ResolvedApiRequest } from '~/utils/apiClient'

function envelope<T>(
  status: number,
  data: T,
  opCode: OperationCode,
  message: string,
): MockTransportResponse {
  const body: ApiEnvelope<T> = {
    data,
    feedback: { opCode, message },
  }
  return { status, body }
}

export const MOCK_TAXA: readonly TaxonSummary[] = [
  {
    id: 'taxon-tarsier',
    scientificName: 'Carlito syrichta',
    commonName: 'Philippine Tarsier',
    category: 'mammal',
    sensitiveByDefault: true,
  },
  {
    id: 'taxon-hornbill',
    scientificName: 'Buceros hydrocorax',
    commonName: 'Rufous Hornbill',
    category: 'bird',
    sensitiveByDefault: true,
  },
  {
    id: 'taxon-water-monitor',
    scientificName: 'Varanus cumingi',
    commonName: 'Mindanao Water Monitor',
    category: 'reptile',
    sensitiveByDefault: false,
  },
  {
    id: 'taxon-kingfisher',
    scientificName: 'Todiramphus chloris',
    commonName: 'Collared Kingfisher',
    category: 'bird',
    sensitiveByDefault: false,
  },
] as const

export const MOCK_PUBLIC_OBSERVATIONS: readonly PublicObservationDetail[] = [
  {
    id: 'obs-baybay-001',
    taxon: MOCK_TAXA[3]!,
    observedOn: '2026-11-18',
    publicLocation: {
      latitude: 10.7445,
      longitude: 124.7912,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Elena Santos',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Perched along coastal mangroves near ViSCA shoreline at low tide.',
    photoUrls: [],
  },
  {
    id: 'obs-baybay-002',
    taxon: MOCK_TAXA[0]!,
    observedOn: '2026-11-22',
    publicLocation: {
      latitude: 10.75,
      longitude: 124.8,
      isGridMasked: true,
      gridPrecisionKm: 5,
    },
    isSensitive: true,
    attribution: 'Anonymous Contributor',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Observed resting in secondary forest understory at dusk.',
    photoUrls: [],
  },
] as const

export const MOCK_CONTRIBUTOR_OBSERVATIONS: readonly ContributorObservation[] = [
  {
    id: 'obs-mine-001',
    status: 'needs_changes',
    taxon: null,
    claimedName: 'Forest Kingfisher',
    observedOn: '2026-11-29',
    exactLocation: { latitude: 10.7461, longitude: 124.7984 },
    isSensitive: false,
    isClaimed: false,
    fieldNotes: 'Spotted near creek canopy after light rain.',
    reviewReason: 'Please add a clearer wing photo or note plumage color for Taxon verification.',
    aiAnalysis: {
      status: 'completed',
      suggestedTaxonName: 'Todiramphus chloris',
      confidenceLabel: 'Moderate',
      disclaimer: 'AI-assisted suggestion — not verified',
    },
  },
  {
    id: 'obs-mine-002',
    status: 'pending',
    taxon: MOCK_TAXA[2]!,
    claimedName: null,
    observedOn: '2026-12-01',
    exactLocation: { latitude: 10.7429, longitude: 124.7931 },
    isSensitive: false,
    isClaimed: false,
    fieldNotes: 'Basking on riverbank stones mid-morning.',
    reviewReason: null,
    aiAnalysis: {
      status: 'failed',
      suggestedTaxonName: null,
      confidenceLabel: null,
      disclaimer: 'AI-assisted suggestion — not verified',
    },
  },
] as const

export const MOCK_REVIEW_QUEUE: readonly ReviewQueueItem[] = [
  {
    id: 'obs-review-001',
    status: 'pending',
    contributorDisplayName: 'Elena Santos',
    submittedAt: '2026-12-02T04:15:00Z',
    observedOn: '2026-12-01',
    taxon: MOCK_TAXA[1]!,
    claimedName: null,
    isSensitive: true,
    claimedByMe: false,
    claimedByDisplayName: null,
  },
] as const

export const MOCK_REPORT: ReportSummary = {
  dateFrom: '2026-11-01',
  dateTo: '2026-11-30',
  totalContributors: 12,
  byStatus: {
    pending: '<5',
    claimed: '<5',
    needs_changes: '<5',
    approved: 14,
    rejected: '<5',
    withdrawn: '<5',
  },
  byCategory: {
    bird: 9,
    mammal: '<5',
    reptile: 5,
    amphibian: '<5',
    plant: '<5',
    other: '<5',
  },
  byMonth: [{ month: '2026-11', count: 18 }],
}

const MOCK_PROFILES_BY_TOKEN: Record<string, UserProfile> = {
  'mock-contributor': {
    displayName: 'Elena Santos',
    role: 'contributor',
    attributionPreference: 'display_name',
    consentPolicyVersion: '1.0',
    consentRecordedAt: '2026-11-10T08:00:00Z',
  },
  'mock-reviewer': {
    displayName: 'Dr. Marco Reyes',
    role: 'reviewer',
    attributionPreference: 'display_name',
    consentPolicyVersion: '1.0',
    consentRecordedAt: '2026-11-05T08:00:00Z',
  },
  'mock-administrator': {
    displayName: 'Lina Cruz',
    role: 'administrator',
    attributionPreference: 'anonymous',
    consentPolicyVersion: '1.0',
    consentRecordedAt: '2026-11-01T08:00:00Z',
  },
}

function resolveMockProfile(request: ResolvedApiRequest): UserProfile | null {
  const authHeader = request.headers.Authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  const token = authHeader.slice('Bearer '.length).trim()
  if (!token) return null
  return MOCK_PROFILES_BY_TOKEN[token] ?? null
}

function requireMockAuth(
  request: ResolvedApiRequest,
  allowedRoles?: readonly UserProfile['role'][],
): { profile: UserProfile } | { error: MockTransportResponse } {
  const profile = resolveMockProfile(request)
  if (!profile) {
    return { error: envelope(401, null, 'AUTH_REQUIRED', 'Authentication is required.') }
  }
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return { error: envelope(403, null, 'FORBIDDEN', 'This action is not allowed.') }
  }
  return { profile }
}

export const mockApiTransport: ApiTransport = (request) => {
  const { method, path, query, body } = request

  if (method === 'GET' && path === '/v1/health') {
    const data: HealthData = { status: 'ok', service: 'sentinel-api-mock' }
    return envelope(200, data, 'HEALTH_OK', 'Service is healthy.')
  }

  if (method === 'GET' && path === '/v1/taxa') {
    return envelope(200, [...MOCK_TAXA], 'TAXA_LISTED', 'Taxa loaded.')
  }

  if (method === 'GET' && path === '/v1/observations') {
    const filtered = MOCK_PUBLIC_OBSERVATIONS.filter((obs) => {
      if (query.category && obs.taxon.category !== query.category) return false
      if (query.date_from && obs.observedOn < query.date_from) return false
      if (query.date_to && obs.observedOn > query.date_to) return false
      return true
    }).map(({ fieldNotes: _notes, photoUrls: _photos, ...summary }) => summary)

    return envelope(200, filtered, 'OBSERVATIONS_LISTED', 'Approved observations loaded.')
  }

  if (method === 'GET' && path.startsWith('/v1/observations/')) {
    const id = path.slice('/v1/observations/'.length)
    const found = MOCK_PUBLIC_OBSERVATIONS.find((obs) => obs.id === id)
    if (!found) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    return envelope(200, found, 'OBSERVATION_LOADED', 'Observation loaded.')
  }

  if (method === 'GET' && path === '/v1/me') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    return envelope(200, auth.profile, 'PROFILE_LOADED', 'Profile loaded.')
  }

  if (method === 'PATCH' && path === '/v1/me') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    const patch = (body && typeof body === 'object' ? body : {}) as Partial<UserProfile>
    const updated: UserProfile = {
      ...auth.profile,
      ...(patch.displayName ? { displayName: patch.displayName } : {}),
      ...(patch.attributionPreference
        ? { attributionPreference: patch.attributionPreference }
        : {}),
    }
    return envelope(200, updated, 'PROFILE_UPDATED', 'Profile updated.')
  }

  if (method === 'POST' && path === '/v1/me/consent') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    const payload = (body && typeof body === 'object' ? body : {}) as Partial<UserProfile>
    const updated: UserProfile = {
      ...auth.profile,
      displayName: payload.displayName ?? auth.profile.displayName,
      attributionPreference: payload.attributionPreference ?? auth.profile.attributionPreference,
      consentPolicyVersion: payload.consentPolicyVersion ?? '1.0',
      consentRecordedAt: '2026-12-06T00:00:00Z',
    }
    return envelope(200, updated, 'CONSENT_RECORDED', 'Contributor Consent recorded.')
  }

  if (method === 'GET' && path === '/v1/me/observations') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    return envelope(
      200,
      [...MOCK_CONTRIBUTOR_OBSERVATIONS],
      'MY_OBSERVATIONS_LISTED',
      'Contributor observations loaded.',
    )
  }

  if (method === 'POST' && path === '/v1/observations') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    const draft = (body && typeof body === 'object' ? body : {}) as Partial<ContributorObservation>
    const created: ContributorObservation = {
      id: 'obs-mock-created',
      status: 'pending',
      taxon: draft.taxon ?? null,
      claimedName: draft.claimedName ?? null,
      observedOn: draft.observedOn ?? '2026-12-06',
      exactLocation: draft.exactLocation ?? { latitude: 10.7445, longitude: 124.7912 },
      isSensitive: Boolean(draft.isSensitive),
      isClaimed: false,
      fieldNotes: draft.fieldNotes ?? '',
      reviewReason: null,
      aiAnalysis: {
        status: 'pending',
        suggestedTaxonName: null,
        confidenceLabel: null,
        disclaimer: 'AI-assisted suggestion — not verified',
      },
    }
    return envelope(201, created, 'OBSERVATION_CREATED', 'Observation submitted.')
  }

  if (method === 'POST' && /^\/v1\/observations\/[^/]+\/withdraw$/.test(path)) {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    return envelope(200, { status: 'withdrawn' }, 'OBSERVATION_WITHDRAWN', 'Observation withdrawn.')
  }

  if (method === 'GET' && path === '/v1/review/observations') {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'])
    if ('error' in auth) return auth.error
    return envelope(200, [...MOCK_REVIEW_QUEUE], 'REVIEW_QUEUE_LISTED', 'Review queue loaded.')
  }

  if (method === 'POST' && /^\/v1\/observations\/[^/]+\/claim$/.test(path)) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'])
    if ('error' in auth) return auth.error
    return envelope(200, { status: 'claimed' }, 'OBSERVATION_CLAIMED', 'Observation claimed.')
  }

  if (method === 'POST' && /^\/v1\/observations\/[^/]+\/unclaim$/.test(path)) {
    const auth = requireMockAuth(request, ['administrator'])
    if ('error' in auth) return auth.error
    return envelope(200, { status: 'pending' }, 'OBSERVATION_UNCLAIMED', 'Observation unclaimed.')
  }

  if (method === 'POST' && /^\/v1\/observations\/[^/]+\/decision$/.test(path)) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'])
    if ('error' in auth) return auth.error
    return envelope(200, { decided: true }, 'OBSERVATION_DECIDED', 'Review decision recorded.')
  }

  if (method === 'GET' && path === '/v1/reports') {
    const auth = requireMockAuth(request, ['administrator'])
    if ('error' in auth) return auth.error
    return envelope(200, MOCK_REPORT, 'REPORT_GENERATED', 'Report generated.')
  }

  return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
}
