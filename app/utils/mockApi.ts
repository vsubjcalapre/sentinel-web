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
  return MOCK_PROFILES_BY_TOKEN[token] ?? MOCK_PROFILES_BY_TOKEN['mock-contributor']!
}

export const mockApiTransport: ApiTransport = (request) => {
  const { method, path, query } = request

  if (method === 'GET' && path === '/v1/health') {
    const data: HealthData = { status: 'ok', service: 'sentinel-api-mock' }
    return envelope(200, data, 'HEALTH_OK', 'Service is healthy.')
  }

  if (method === 'GET' && path === '/v1/taxa') {
    return envelope(200, [...MOCK_TAXA], 'OK', 'Taxa loaded.')
  }

  if (method === 'GET' && path === '/v1/observations') {
    const filtered = MOCK_PUBLIC_OBSERVATIONS.filter((obs) => {
      if (query.category && obs.taxon.category !== query.category) return false
      if (query.date_from && obs.observedOn < query.date_from) return false
      if (query.date_to && obs.observedOn > query.date_to) return false
      return true
    }).map(({ fieldNotes: _notes, photoUrls: _photos, ...summary }) => summary)

    return envelope(200, filtered, 'OK', 'Approved observations loaded.')
  }

  if (method === 'GET' && path.startsWith('/v1/observations/')) {
    const id = path.slice('/v1/observations/'.length)
    const found = MOCK_PUBLIC_OBSERVATIONS.find((obs) => obs.id === id)
    if (!found) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    return envelope(200, found, 'OK', 'Observation loaded.')
  }

  if (method === 'GET' && path === '/v1/me') {
    const profile = resolveMockProfile(request)
    if (!profile) {
      return envelope(401, null, 'AUTH_REQUIRED', 'Authentication is required.')
    }
    return envelope(200, profile, 'OK', 'Profile loaded.')
  }

  if (method === 'GET' && path === '/v1/me/observations') {
    const profile = resolveMockProfile(request)
    if (!profile) {
      return envelope(401, null, 'AUTH_REQUIRED', 'Authentication is required.')
    }
    return envelope(200, [...MOCK_CONTRIBUTOR_OBSERVATIONS], 'OK', 'Contributor observations loaded.')
  }

  if (method === 'GET' && path === '/v1/review/observations') {
    const profile = resolveMockProfile(request)
    if (!profile) {
      return envelope(401, null, 'AUTH_REQUIRED', 'Authentication is required.')
    }
    if (profile.role !== 'reviewer' && profile.role !== 'administrator') {
      return envelope(403, null, 'FORBIDDEN', 'This action is not allowed.')
    }
    return envelope(200, [...MOCK_REVIEW_QUEUE], 'OK', 'Review queue loaded.')
  }

  if (method === 'GET' && path === '/v1/reports') {
    const profile = resolveMockProfile(request)
    if (!profile) {
      return envelope(401, null, 'AUTH_REQUIRED', 'Authentication is required.')
    }
    if (profile.role !== 'administrator') {
      return envelope(403, null, 'FORBIDDEN', 'This action is not allowed.')
    }
    return envelope(200, MOCK_REPORT, 'OK', 'Report generated.')
  }

  return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
}
