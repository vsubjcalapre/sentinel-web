import type {
  ApiEnvelope,
  ApiUserProfile,
  ContributorObservation,
  CreateObservationRequest,
  HealthData,
  OperationCode,
  PrivacyNotice,
  PublicObservationDetail,
  RecordConsentRequest,
  ReportSummary,
  ReviewQueueItem,
  TaxonSummary,
  UploadSignedUrlRequest,
  UploadSignedUrlResponse,
} from '~/types/api'
import { COMPLIANCE_META } from '~/data/compliance'
import type { ApiTransport, MockTransportResponse, ResolvedApiRequest } from '~/utils/apiClient'
import { ALLOWED_PHOTO_MIME_TYPES, MAX_PHOTO_SIZE_BYTES } from '~/utils/observationSubmission'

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
  {
    id: 'taxon-colugo',
    scientificName: 'Cynocephalus volans',
    commonName: 'Philippine Colugo',
    category: 'mammal',
    sensitiveByDefault: false,
  },
  {
    id: 'taxon-sailfin-lizard',
    scientificName: 'Hydrosaurus pustulatus',
    commonName: 'Philippine Sailfin Lizard',
    category: 'reptile',
    sensitiveByDefault: false,
  },
  {
    id: 'taxon-tree-frog',
    scientificName: 'Polypedates leucomystax',
    commonName: 'Common Tree Frog',
    category: 'amphibian',
    sensitiveByDefault: false,
  },
  {
    id: 'taxon-atlas-moth',
    scientificName: 'Attacus atlas',
    commonName: 'Atlas Moth',
    category: 'insect',
    sensitiveByDefault: false,
  },
  {
    id: 'taxon-land-crab',
    scientificName: 'Cardisoma carnifex',
    commonName: 'Coastal Land Crab',
    category: 'other',
    sensitiveByDefault: false,
  },
] as const

export const MOCK_PUBLIC_OBSERVATIONS: readonly PublicObservationDetail[] = [
  {
    id: 'obs-burauen-003',
    taxon: MOCK_TAXA[1]!,
    observedOn: '2026-11-29',
    publicLocation: {
      latitude: 10.9125,
      longitude: 124.8975,
      isGridMasked: true,
      gridPrecisionKm: 5,
    },
    isSensitive: true,
    attribution: 'Elena Santos',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Pair heard calling along upper forest ridge canopy near Lake Mahagnao.',
    photoUrls: [],
  },
  {
    id: 'obs-baybay-002',
    taxon: MOCK_TAXA[0]!,
    observedOn: '2026-11-28',
    publicLocation: {
      latitude: 10.7325,
      longitude: 124.8075,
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
  {
    id: 'obs-ormoc-004',
    taxon: MOCK_TAXA[4]!,
    observedOn: '2026-11-27',
    publicLocation: {
      latitude: 11.0064,
      longitude: 124.6075,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Marco Reyes',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Gliding between mature dipterocarp trunks near Lake Danao trail.',
    photoUrls: [],
  },
  {
    id: 'obs-abuyog-005',
    taxon: MOCK_TAXA[5]!,
    observedOn: '2026-11-24',
    publicLocation: {
      latitude: 10.7472,
      longitude: 125.0114,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Anonymous Contributor',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Basking on river boulders beside clear tributary stream.',
    photoUrls: [],
  },
  {
    id: 'obs-baybay-006',
    taxon: MOCK_TAXA[6]!,
    observedOn: '2026-11-22',
    publicLocation: {
      latitude: 10.7481,
      longitude: 124.7945,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Elena Santos',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Clinging to banana leaf near damp hillside drainage after evening rain.',
    photoUrls: [],
  },
  {
    id: 'obs-palo-007',
    taxon: MOCK_TAXA[7]!,
    observedOn: '2026-11-19',
    publicLocation: {
      latitude: 11.1575,
      longitude: 124.9908,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Lina Cruz',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Resting on shaded veranda wall at dawn with wings intact.',
    photoUrls: [],
  },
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
    id: 'obs-baybay-008',
    taxon: MOCK_TAXA[2]!,
    observedOn: '2026-11-15',
    publicLocation: {
      latitude: 10.7418,
      longitude: 124.7896,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Marco Reyes',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Foraging quietly along estuarine creek bank at mid-morning.',
    photoUrls: [],
  },
  {
    id: 'obs-baybay-009',
    taxon: MOCK_TAXA[8]!,
    observedOn: '2026-11-12',
    publicLocation: {
      latitude: 10.6782,
      longitude: 124.8018,
      isGridMasked: false,
      gridPrecisionKm: null,
    },
    isSensitive: false,
    attribution: 'Anonymous Contributor',
    license: 'CC BY-NC 4.0',
    thumbnailUrl: null,
    fieldNotes: 'Emerging from mangrove burrow along muddy intertidal margin.',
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
    insect: '<5',
    other: '<5',
  },
  byMonth: [{ month: '2026-11', count: 18 }],
}

/**
 * Stored mock profile mirrors sentinel-api's `profile` row: consent is tracked by
 * notice UUID, and `consentRequired` is derived per request against the current notice.
 */
interface MockStoredProfile {
  displayName: string
  role: ApiUserProfile['role']
  publicAttributionEnabled: boolean
  consentNoticeUuid: string | null
  consentGivenAt: string | null
  licenseAcceptedAt: string | null
}

const INITIAL_NOTICE: PrivacyNotice = {
  uuid: 'notice-0001',
  version: COMPLIANCE_META.policyVersion,
  effectiveDate: '2026-11-01',
}

const mockNoticeHistory = new Map<string, PrivacyNotice>([[INITIAL_NOTICE.uuid, INITIAL_NOTICE]])
let mockCurrentNotice: PrivacyNotice = INITIAL_NOTICE

const MOCK_PROFILES_BY_TOKEN: Record<string, MockStoredProfile> = {
  'mock-contributor': {
    displayName: 'Elena Santos',
    role: 'contributor',
    publicAttributionEnabled: true,
    consentNoticeUuid: INITIAL_NOTICE.uuid,
    consentGivenAt: '2026-11-10T08:00:00Z',
    licenseAcceptedAt: '2026-11-10T08:00:00Z',
  },
  'mock-reviewer': {
    displayName: 'Dr. Marco Reyes',
    role: 'reviewer',
    publicAttributionEnabled: true,
    consentNoticeUuid: INITIAL_NOTICE.uuid,
    consentGivenAt: '2026-11-05T08:00:00Z',
    licenseAcceptedAt: '2026-11-05T08:00:00Z',
  },
  'mock-administrator': {
    displayName: 'Lina Cruz',
    role: 'administrator',
    publicAttributionEnabled: false,
    consentNoticeUuid: INITIAL_NOTICE.uuid,
    consentGivenAt: '2026-11-01T08:00:00Z',
    licenseAcceptedAt: '2026-11-01T08:00:00Z',
  },
  'mock-newcomer': {
    displayName: 'Mike',
    role: 'contributor',
    publicAttributionEnabled: true,
    consentNoticeUuid: null,
    consentGivenAt: null,
    licenseAcceptedAt: null,
  },
}

const mockProfilesBySubject = new Map<string, MockStoredProfile>()

/** Test/dev hook: publish a new Privacy Notice so every Contributor gets a Consent Re-prompt. */
export function publishMockPrivacyNotice(version: string, effectiveDate = '2026-12-10'): PrivacyNotice {
  const notice: PrivacyNotice = { uuid: `notice-${version}`, version, effectiveDate }
  mockNoticeHistory.set(notice.uuid, notice)
  mockCurrentNotice = notice
  return notice
}

export function resetMockApiState(): void {
  mockProfilesBySubject.clear()
  mockNoticeHistory.clear()
  mockNoticeHistory.set(INITIAL_NOTICE.uuid, INITIAL_NOTICE)
  mockCurrentNotice = INITIAL_NOTICE
}

function hasCurrentConsent(profile: MockStoredProfile): boolean {
  return (
    profile.consentNoticeUuid === mockCurrentNotice.uuid &&
    profile.consentGivenAt !== null &&
    profile.licenseAcceptedAt !== null
  )
}

function toWireProfile(profile: MockStoredProfile): ApiUserProfile {
  return {
    ...profile,
    consentRequired: !hasCurrentConsent(profile),
    consentNoticeVersion: profile.consentNoticeUuid
      ? (mockNoticeHistory.get(profile.consentNoticeUuid)?.version ?? null)
      : null,
  }
}

function saveProfile(key: string, profile: MockStoredProfile) {
  mockProfilesBySubject.set(key, profile)
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  try {
    if (typeof atob !== 'function') return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = decodeURIComponent(
      Array.from(atob(padded))
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    )
    const parsed = JSON.parse(json) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function resolveMockProfile(
  request: ResolvedApiRequest,
): { key: string; profile: MockStoredProfile } | null {
  const authHeader = request.headers.Authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  const token = authHeader.slice('Bearer '.length).trim()
  if (!token) return null

  const staticProfile = MOCK_PROFILES_BY_TOKEN[token]
  if (staticProfile) {
    return { key: token, profile: mockProfilesBySubject.get(token) ?? staticProfile }
  }

  const jwtPayload = decodeJwtPayload(token)
  if (!jwtPayload || typeof jwtPayload.sub !== 'string' || !jwtPayload.sub.trim()) {
    return null
  }

  const subjectKey = `jwt:${jwtPayload.sub}`
  const existing = mockProfilesBySubject.get(subjectKey)
  if (existing) {
    return { key: subjectKey, profile: existing }
  }

  const metadata =
    jwtPayload.user_metadata && typeof jwtPayload.user_metadata === 'object'
      ? (jwtPayload.user_metadata as Record<string, unknown>)
      : {}
  const candidateName =
    (typeof metadata.given_name === 'string' && metadata.given_name.trim()) ||
    (typeof metadata.full_name === 'string' && metadata.full_name.trim()) ||
    (typeof metadata.name === 'string' && metadata.name.trim()) ||
    'Contributor'

  const created: MockStoredProfile = {
    displayName: candidateName,
    role: 'contributor',
    publicAttributionEnabled: true,
    consentNoticeUuid: null,
    consentGivenAt: null,
    licenseAcceptedAt: null,
  }
  mockProfilesBySubject.set(subjectKey, created)
  return { key: subjectKey, profile: created }
}

function requireMockAuth(
  request: ResolvedApiRequest,
  allowedRoles?: readonly ApiUserProfile['role'][],
  options: { requireConsent?: boolean } = {},
): { key: string; profile: MockStoredProfile } | { error: MockTransportResponse } {
  const resolved = resolveMockProfile(request)
  if (!resolved) {
    return { error: envelope(401, null, 'AUTH_REQUIRED', 'Authentication is required.') }
  }
  if (allowedRoles && !allowedRoles.includes(resolved.profile.role)) {
    return { error: envelope(403, null, 'FORBIDDEN', 'This action is not allowed.') }
  }
  if (options.requireConsent && !hasCurrentConsent(resolved.profile)) {
    return {
      error: envelope(403, null, 'CONSENT_REQUIRED', 'Current Contributor Consent is required.'),
    }
  }
  return resolved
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

    const offset = query.offset ? Math.max(0, Number.parseInt(query.offset, 10) || 0) : 0
    const limit = query.limit ? Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 50)) : 50
    const page = filtered.slice(offset, offset + limit)

    return envelope(200, page, 'OBSERVATIONS_LISTED', 'Approved observations loaded.')
  }

  if (method === 'GET' && path.startsWith('/v1/observations/')) {
    const id = path.slice('/v1/observations/'.length)
    const found = MOCK_PUBLIC_OBSERVATIONS.find((obs) => obs.id === id)
    if (!found) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    return envelope(200, found, 'OBSERVATION_LOADED', 'Observation loaded.')
  }

  if (method === 'GET' && path === '/v1/privacy-notice/current') {
    return envelope(200, mockCurrentNotice, 'PRIVACY_NOTICE_OK', 'Current Privacy Notice retrieved.')
  }

  if (method === 'GET' && path === '/v1/me') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    return envelope(200, toWireProfile(auth.profile), 'PROFILE_LOADED', 'Profile loaded.')
  }

  if (method === 'PATCH' && path === '/v1/me') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    const patch = (body && typeof body === 'object' ? body : {}) as Partial<ApiUserProfile>
    const updated: MockStoredProfile = {
      ...auth.profile,
      ...(patch.displayName ? { displayName: patch.displayName } : {}),
      ...(typeof patch.publicAttributionEnabled === 'boolean'
        ? { publicAttributionEnabled: patch.publicAttributionEnabled }
        : {}),
    }
    saveProfile(auth.key, updated)
    return envelope(200, toWireProfile(updated), 'PROFILE_UPDATED', 'Profile updated.')
  }

  if (method === 'POST' && path === '/v1/me/consent') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    const payload = (body && typeof body === 'object' ? body : {}) as Partial<RecordConsentRequest>
    const displayName = typeof payload.displayName === 'string' ? payload.displayName.trim() : ''
    if (
      !displayName ||
      typeof payload.publicAttributionEnabled !== 'boolean' ||
      payload.privacyNoticeAccepted !== true ||
      payload.licenseAccepted !== true
    ) {
      return envelope(
        400,
        null,
        'BAD_REQUEST',
        'Display name, attribution choice, and both acceptances are required.',
      )
    }
    if (payload.privacyNoticeUuid !== mockCurrentNotice.uuid) {
      return envelope(
        409,
        null,
        'CONFLICT',
        'The Privacy Notice changed while you were reviewing it. Reload to see the current version.',
      )
    }
    const now = new Date().toISOString()
    const updated: MockStoredProfile = {
      ...auth.profile,
      displayName,
      publicAttributionEnabled: payload.publicAttributionEnabled,
      consentNoticeUuid: mockCurrentNotice.uuid,
      consentGivenAt: now,
      licenseAcceptedAt: now,
    }
    saveProfile(auth.key, updated)
    return envelope(200, toWireProfile(updated), 'CONSENT_RECORDED', 'Contributor Consent recorded.')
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

  if (method === 'POST' && path === '/v1/uploads') {
    const auth = requireMockAuth(request, undefined, { requireConsent: true })
    if ('error' in auth) return auth.error
    const payload = (body && typeof body === 'object' ? body : {}) as Partial<UploadSignedUrlRequest>
    if (
      !payload.fileType ||
      !(ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(payload.fileType)
    ) {
      return envelope(400, null, 'BAD_REQUEST', 'Only JPEG, PNG, and WebP photos are supported.')
    }
    if (typeof payload.fileSize !== 'number' || payload.fileSize <= 0) {
      return envelope(400, null, 'BAD_REQUEST', 'Photo file size must be greater than zero.')
    }
    if (payload.fileSize > MAX_PHOTO_SIZE_BYTES) {
      return envelope(413, null, 'PAYLOAD_TOO_LARGE', 'Each photo must be 10 MB or smaller.')
    }
    const mediaId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `mock-media-${Date.now()}`
    const data: UploadSignedUrlResponse = {
      mediaId,
      uploadUrl: `mock://storage/observations/${mediaId}`,
      storagePath: `observations/${mediaId}`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }
    return envelope(201, data, 'UPLOAD_URL_ISSUED', 'Signed upload URL issued.')
  }

  if (method === 'POST' && path === '/v1/observations') {
    const auth = requireMockAuth(request, undefined, { requireConsent: true })
    if ('error' in auth) return auth.error
    const draft = (body && typeof body === 'object' ? body : {}) as Partial<
      CreateObservationRequest & ContributorObservation
    >
    const matchedTaxon =
      draft.taxon ??
      (draft.taxonId ? (MOCK_TAXA.find((t) => t.id === draft.taxonId) ?? null) : null)
    const created: ContributorObservation = {
      id: draft.clientUuid || 'obs-mock-created',
      status: 'pending',
      taxon: matchedTaxon,
      claimedName: matchedTaxon ? null : (draft.claimedName ?? null),
      wildlifeCategory: draft.wildlifeCategory ?? matchedTaxon?.category ?? 'other',
      observedOn: draft.observedOn ?? '2026-12-06',
      exactLocation: draft.exactLocation ?? { latitude: 10.7445, longitude: 124.7912 },
      locationAccuracyM: draft.locationAccuracyM ?? null,
      isSensitive: Boolean(draft.isSensitive || matchedTaxon?.sensitiveByDefault),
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
    return envelope(201, created, 'OBSERVATION_CREATED', 'Observation submitted for review.')
  }

  if (method === 'POST' && /^\/v1\/observations\/[^/]+\/withdraw$/.test(path)) {
    const auth = requireMockAuth(request, undefined, { requireConsent: true })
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
