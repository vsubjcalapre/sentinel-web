import type {
  AiAnalysisSummary,
  ApiEnvelope,
  ApiUserProfile,
  ContributorObservation,
  CreateObservationRequest,
  ExactLocation,
  HealthData,
  ObservationStatus,
  OperationCode,
  PrivacyNotice,
  PublicObservationDetail,
  ReportSummary,
  ReviewHistoryAction,
  ReviewHistoryEvent,
  ReviewObservationDetail,
  ReviewQueueItem,
  TaxonCategory,
  TaxonSummary,
  UpdateObservationRequest,
  UploadSignedUrlRequest,
  UploadSignedUrlResponse,
} from '~/types/api'
import { COMPLIANCE_META } from '~/data/compliance'
import { validateDisplayName } from '~/utils/profileSettings'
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

function createMockFieldPhotoDataUri(
  title: string,
  subtitle: string,
  topHex: string,
  bottomHex: string,
  accentHex: string,
): string {
  const safeTitle = title.replace(/[<>&'"]/g, '')
  const safeSubtitle = subtitle.replace(/[<>&'"]/g, '')
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 540" role="img">',
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${topHex}"/><stop offset="100%" stop-color="${bottomHex}"/></linearGradient></defs>`,
    '<rect width="800" height="540" fill="url(#g)"/>',
    `<path d="M0 360 Q220 300 440 340 T800 320 L800 540 L0 540 Z" fill="${accentHex}" opacity="0.45"/>`,
    `<circle cx="640" cy="120" r="46" fill="#f7f4ed" opacity="0.16"/>`,
    `<text x="48" y="452" font-family="Georgia,serif" font-size="30" fill="#f7f4ed" font-weight="600">${safeTitle}</text>`,
    `<text x="48" y="490" font-family="system-ui,sans-serif" font-size="18" fill="#f7f4ed" opacity="0.86">${safeSubtitle}</text>`,
    '</svg>',
  ].join('')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const MOCK_PHOTOS = {
  hornbillCanopy: createMockFieldPhotoDataUri(
    'Rufous Hornbill — Canopy',
    'Mock field photograph · Upper ridge forest',
    '#2a4035',
    '#5e4a35',
    '#1b2d24',
  ),
  hornbillProfile: createMockFieldPhotoDataUri(
    'Rufous Hornbill — Perched',
    'Mock field photograph · Dipterocarp branch',
    '#344b3c',
    '#6c573f',
    '#213328',
  ),
  tarsierDusk: createMockFieldPhotoDataUri(
    'Philippine Tarsier — Understory',
    'Mock field photograph · Secondary forest at dusk',
    '#253a30',
    '#5c4833',
    '#1a2a22',
  ),
  tarsierBranch: createMockFieldPhotoDataUri(
    'Philippine Tarsier — Clinging',
    'Mock field photograph · Vertical sapling perch',
    '#304637',
    '#6a553d',
    '#1f3126',
  ),
  tarsierHabitat: createMockFieldPhotoDataUri(
    'Philippine Tarsier — Habitat',
    'Mock field photograph · Shaded bamboo and fern thicket',
    '#2d4838',
    '#524231',
    '#1d3326',
  ),
  colugoTrunk: createMockFieldPhotoDataUri(
    'Philippine Flying Lemur',
    'Mock field photograph · Dipterocarp trunk',
    '#384c3d',
    '#67533f',
    '#243328',
  ),
  monitorStream: createMockFieldPhotoDataUri(
    'Water Monitor',
    'Mock field photograph · Tributary river boulders',
    '#324b4c',
    '#5e5441',
    '#1f3435',
  ),
  treeFrogLeaf: createMockFieldPhotoDataUri(
    'Common Tree Frog',
    'Mock field photograph · Banana leaf after rain',
    '#2e513e',
    '#4c573c',
    '#1e382a',
  ),
  atlasMothWall: createMockFieldPhotoDataUri(
    'Atlas Moth',
    'Mock field photograph · Shaded veranda at dawn',
    '#4c3c31',
    '#6d5542',
    '#2f241c',
  ),
  kingfisherMangrove: createMockFieldPhotoDataUri(
    'Collared Kingfisher — Mangrove',
    'Mock field photograph · Coastal ViSCA shoreline',
    '#264b56',
    '#486153',
    '#1a353d',
  ),
  kingfisherPerch: createMockFieldPhotoDataUri(
    'Collared Kingfisher — Perch',
    'Mock field photograph · Low tide tidal branch',
    '#2d5460',
    '#526a5a',
    '#1d3b44',
  ),
  heronCreek: createMockFieldPhotoDataUri(
    'Little Heron',
    'Mock field photograph · Estuarine creek bank',
    '#324f54',
    '#5a5e4d',
    '#20363a',
  ),
} as const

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
    thumbnailUrl: MOCK_PHOTOS.hornbillCanopy,
    description: 'Pair heard calling along upper forest ridge canopy near Lake Mahagnao.',
    habitatNotes: 'Tall dipterocarp ridge canopy with epiphytes and fruiting figs.',
    behaviorNotes: 'Alternating resonant calls between two individuals before gliding east.',
    photoUrls: [MOCK_PHOTOS.hornbillCanopy, MOCK_PHOTOS.hornbillProfile],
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
    thumbnailUrl: MOCK_PHOTOS.tarsierDusk,
    description: 'Observed resting in secondary forest understory at dusk.',
    habitatNotes: 'Dense bamboo and sapling understory along shaded foothill slope.',
    behaviorNotes: 'Remained motionless on a vertical stem, turning head slowly toward insects.',
    photoUrls: [
      MOCK_PHOTOS.tarsierDusk,
      MOCK_PHOTOS.tarsierBranch,
      MOCK_PHOTOS.tarsierHabitat,
    ],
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
    thumbnailUrl: MOCK_PHOTOS.colugoTrunk,
    description: 'Gliding between mature dipterocarp trunks near Lake Danao trail.',
    habitatNotes: 'Mid-elevation mossy forest edge.',
    behaviorNotes: null,
    photoUrls: [MOCK_PHOTOS.colugoTrunk],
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
    thumbnailUrl: MOCK_PHOTOS.monitorStream,
    description: 'Basking on river boulders beside clear tributary stream.',
    habitatNotes: 'Rocky riparian corridor bordered by secondary vegetation.',
    behaviorNotes: null,
    photoUrls: [MOCK_PHOTOS.monitorStream],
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
    thumbnailUrl: MOCK_PHOTOS.treeFrogLeaf,
    description: 'Clinging to banana leaf near damp hillside drainage after evening rain.',
    habitatNotes: null,
    behaviorNotes: 'Stationary on broad leaf surface during light drizzle.',
    photoUrls: [MOCK_PHOTOS.treeFrogLeaf],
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
    thumbnailUrl: MOCK_PHOTOS.atlasMothWall,
    description: 'Resting on shaded veranda wall at dawn with wings intact.',
    habitatNotes: null,
    behaviorNotes: null,
    photoUrls: [MOCK_PHOTOS.atlasMothWall],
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
    thumbnailUrl: MOCK_PHOTOS.kingfisherMangrove,
    description: 'Perched along coastal mangroves near ViSCA shoreline at low tide.',
    habitatNotes: 'Coastal mangrove fringe overlooking shallow intertidal flats.',
    behaviorNotes: null,
    photoUrls: [MOCK_PHOTOS.kingfisherMangrove, MOCK_PHOTOS.kingfisherPerch],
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
    thumbnailUrl: MOCK_PHOTOS.heronCreek,
    description: 'Foraging quietly along estuarine creek bank at mid-morning.',
    habitatNotes: null,
    behaviorNotes: 'Stalking shallow water edge with slow steps.',
    photoUrls: [MOCK_PHOTOS.heronCreek],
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
    description: null,
    habitatNotes: null,
    behaviorNotes: null,
    photoUrls: [],
  },
] as const

export const MOCK_CONTRIBUTOR_OBSERVATIONS: readonly ContributorObservation[] = [
  {
    id: 'obs-mine-001',
    status: 'needs_changes',
    taxon: MOCK_TAXA[1]!,
    claimedName: null,
    wildlifeCategory: 'bird',
    observedOn: '2026-12-05',
    exactLocation: { latitude: 10.7461, longitude: 124.7984 },
    locationAccuracyM: 12,
    isSensitive: true,
    isClaimed: false,
    fieldNotes: 'Heard calling along the forest ridge near Mount Pangasugan before spotting it perched in the upper canopy.',
    reviewReason: 'Please add a photo that shows the head and bill clearly, or note the casque shape in your field notes.',
    aiAnalysis: {
      id: 'ai-mine-001',
      observationId: 'obs-mine-001',
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: 'Rufous Hornbill',
          scientificName: 'Buceros hydrocorax',
          confidence: 0.87,
          rationale: 'Large rufous head and heavy bill silhouette consistent with Leyte canopy hornbills.',
        },
        {
          commonName: 'Visayan Tarictic Hornbill',
          scientificName: 'Penelopides panini',
          confidence: 0.34,
          rationale: 'Smaller forest hornbill sharing overlapping dipterocarp habitat.',
        },
      ],
      suggestedTaxonName: 'Buceros hydrocorax',
      confidenceLabel: 'High',
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-12-05T08:14:00Z',
    },
    thumbnailUrl: null,
    photoUrls: [],
    mediaIds: ['media-mine-001-a'],
    source: 'android',
    submittedAt: '2026-12-05T08:12:00Z',
    statusChangedAt: '2026-12-05T11:30:00Z',
  },
  {
    id: 'obs-mine-002',
    status: 'pending',
    taxon: null,
    claimedName: 'Unnamed frog',
    wildlifeCategory: 'amphibian',
    observedOn: '2026-12-04',
    exactLocation: { latitude: 10.7429, longitude: 124.7931 },
    locationAccuracyM: 8,
    isSensitive: false,
    isClaimed: false,
    fieldNotes: 'Resting on wet banana leaf beside creek embankment after evening rain.',
    reviewReason: null,
    aiAnalysis: {
      id: 'ai-mine-002',
      observationId: 'obs-mine-002',
      analysisType: 'species_suggestion',
      status: 'failed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [],
      suggestedTaxonName: null,
      confidenceLabel: null,
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-12-04T19:02:00Z',
    },
    thumbnailUrl: null,
    photoUrls: [],
    mediaIds: ['media-mine-002-a'],
    source: 'web',
    submittedAt: '2026-12-04T19:00:00Z',
    statusChangedAt: '2026-12-04T19:00:00Z',
  },
  {
    id: 'obs-mine-003',
    status: 'claimed',
    taxon: MOCK_TAXA[4]!,
    claimedName: null,
    wildlifeCategory: 'mammal',
    observedOn: '2026-11-27',
    exactLocation: { latitude: 11.0064, longitude: 124.6075 },
    locationAccuracyM: 18,
    isSensitive: false,
    isClaimed: true,
    fieldNotes: 'Observed clinging to a tall trunk near Lake Danao trail just before dusk.',
    reviewReason: null,
    aiAnalysis: {
      id: 'ai-mine-003',
      observationId: 'obs-mine-003',
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: 'Philippine Colugo',
          scientificName: 'Cynocephalus volans',
          confidence: 0.92,
          rationale: 'Mottled grey-brown patagium and arboreal posture match Cynocephalus volans.',
        },
      ],
      suggestedTaxonName: 'Cynocephalus volans',
      confidenceLabel: 'High',
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-11-27T17:42:00Z',
    },
    thumbnailUrl: null,
    photoUrls: [],
    mediaIds: ['media-mine-003-a'],
    source: 'android',
    submittedAt: '2026-11-27T17:40:00Z',
    statusChangedAt: '2026-11-28T09:15:00Z',
  },
  {
    id: 'obs-mine-004',
    status: 'approved',
    taxon: MOCK_TAXA[0]!,
    claimedName: null,
    wildlifeCategory: 'mammal',
    observedOn: '2026-11-24',
    exactLocation: { latitude: 10.7332, longitude: 124.8069 },
    locationAccuracyM: 10,
    isSensitive: true,
    isClaimed: false,
    fieldNotes: 'Resting quietly in secondary forest bamboo understory at dusk.',
    reviewReason: null,
    aiAnalysis: {
      id: 'ai-mine-004',
      observationId: 'obs-mine-004',
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: 'Philippine Tarsier',
          scientificName: 'Carlito syrichta',
          confidence: 0.96,
          rationale: 'Distinctive large forward-facing eyes and elongated tarsal structure.',
        },
      ],
      suggestedTaxonName: 'Carlito syrichta',
      confidenceLabel: 'High',
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-11-24T18:20:00Z',
    },
    thumbnailUrl: null,
    photoUrls: [],
    mediaIds: ['media-mine-004-a'],
    source: 'web',
    submittedAt: '2026-11-24T18:18:00Z',
    statusChangedAt: '2026-11-25T14:05:00Z',
  },
  {
    id: 'obs-mine-005',
    status: 'rejected',
    taxon: null,
    claimedName: 'Moth',
    wildlifeCategory: 'insect',
    observedOn: '2026-11-12',
    exactLocation: { latitude: 11.1575, longitude: 124.9908 },
    locationAccuracyM: 25,
    isSensitive: false,
    isClaimed: false,
    fieldNotes: 'Spotted on exterior wall lamp at night.',
    reviewReason: 'Photo is too blurry to confirm whether the subject is wildlife or debris; please submit a sharper image if seen again.',
    aiAnalysis: {
      id: 'ai-mine-005',
      observationId: 'obs-mine-005',
      analysisType: 'species_suggestion',
      status: 'failed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [],
      suggestedTaxonName: null,
      confidenceLabel: null,
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-11-12T20:15:00Z',
    },
    thumbnailUrl: null,
    photoUrls: [],
    mediaIds: ['media-mine-005-a'],
    source: 'web',
    submittedAt: '2026-11-12T20:12:00Z',
    statusChangedAt: '2026-11-14T10:00:00Z',
  },
] as const

interface MockStoredReviewHistoryEvent {
  action: ReviewHistoryAction
  reason: string | null
  corrections: Record<string, unknown> | null
  previousStatus: ObservationStatus | null
  newStatus: ObservationStatus | null
  actorKey: string
  createdAt: string
}

interface MockStoredReviewQueueItem {
  id: string
  status: ObservationStatus
  contributorKey: string
  contributorName: string
  submittedAt: string
  statusChangedAt: string | null
  observedOn: string
  taxon: TaxonSummary | null
  claimedName: string | null
  claimedScientificName: string | null
  wildlifeCategory: TaxonCategory
  exactLocation: ExactLocation
  locationAccuracyM: number | null
  thumbnailUrl: string | null
  photoUrls: string[]
  description: string | null
  habitatNotes: string | null
  behaviorNotes: string | null
  isSensitive: boolean
  claimedByKey: string | null
  claimedByDisplayName: string | null
  aiAnalysis: AiAnalysisSummary | null
  reviewHistory: MockStoredReviewHistoryEvent[]
}

const INITIAL_MOCK_REVIEW_QUEUE: readonly MockStoredReviewQueueItem[] = [
  {
    id: 'obs-review-001',
    status: 'pending',
    contributorKey: 'mock-contributor',
    contributorName: 'Elena Santos',
    submittedAt: '2026-12-02T04:15:00Z',
    statusChangedAt: '2026-12-02T04:15:00Z',
    observedOn: '2026-12-01',
    taxon: MOCK_TAXA[1]!,
    claimedName: null,
    claimedScientificName: null,
    wildlifeCategory: 'bird',
    exactLocation: { latitude: 10.7462, longitude: 124.8015 },
    locationAccuracyM: 12,
    thumbnailUrl: 'https://placehold.co/640x420/2f5c3a/f7f4ed?text=Rufous+Hornbill+1',
    photoUrls: [
      'https://placehold.co/960x640/2f5c3a/f7f4ed?text=Rufous+Hornbill+1',
      'https://placehold.co/960x640/3b2618/f7f4ed?text=Rufous+Hornbill+2',
    ],
    description: 'Pair calling from emergent dipterocarp canopy near upper ridge.',
    habitatNotes: 'Old-growth lowland rainforest edge along Mt. Pangasugan.',
    behaviorNotes: 'Perching and calling repeatedly before gliding eastward.',
    isSensitive: true,
    claimedByKey: null,
    claimedByDisplayName: null,
    aiAnalysis: {
      id: 'ai-review-001',
      observationId: 'obs-review-001',
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: 'Rufous Hornbill',
          scientificName: 'Buceros hydrocorax',
          confidence: 0.91,
          rationale: 'Large crimson bill and rufous head coloration match Buceros hydrocorax.',
        },
        {
          commonName: 'Samar Hornbill',
          scientificName: 'Penelopides samarensis',
          confidence: 0.24,
          rationale: 'Sympatric hornbill in Leyte, though noticeably smaller bill silhouette.',
        },
      ],
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-12-02T04:16:00Z',
    },
    reviewHistory: [],
  },
  {
    id: 'obs-review-002',
    status: 'pending',
    contributorKey: 'contributor-jun',
    contributorName: 'Jun P.',
    submittedAt: '2026-12-03T06:40:00Z',
    statusChangedAt: '2026-12-03T06:40:00Z',
    observedOn: '2026-12-03',
    taxon: null,
    claimedName: 'Unnamed frog',
    claimedScientificName: 'Limnonectes sp.',
    wildlifeCategory: 'amphibian',
    exactLocation: { latitude: 10.7318, longitude: 124.7924 },
    locationAccuracyM: 18,
    thumbnailUrl: 'https://placehold.co/640x420/2b6752/f7f4ed?text=Stream+Frog',
    photoUrls: ['https://placehold.co/960x640/2b6752/f7f4ed?text=Stream+Frog'],
    description: 'Spotted beside a rocky shaded creek after heavy evening rain.',
    habitatNotes: 'Mossy boulders along clear upland stream.',
    behaviorNotes: 'Stationary on wet leaf litter, vocalizing softly.',
    isSensitive: false,
    claimedByKey: null,
    claimedByDisplayName: null,
    aiAnalysis: {
      id: 'ai-review-002',
      observationId: 'obs-review-002',
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: 'Leyte Wart Frog',
          scientificName: 'Limnonectes leytensis',
          confidence: 0.82,
          rationale: 'Warty dorsal skin and stream-bank microhabitat align with Leyte Wart Frog.',
        },
      ],
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-12-03T06:41:00Z',
    },
    reviewHistory: [],
  },
  {
    id: 'obs-review-003',
    status: 'pending',
    contributorKey: 'mock-reviewer',
    contributorName: 'Dr. Marco Reyes',
    submittedAt: '2026-12-04T01:20:00Z',
    statusChangedAt: '2026-12-04T01:20:00Z',
    observedOn: '2026-12-03',
    taxon: MOCK_TAXA[3]!,
    claimedName: null,
    claimedScientificName: null,
    wildlifeCategory: 'bird',
    exactLocation: { latitude: 10.7421, longitude: 124.7949 },
    locationAccuracyM: 10,
    thumbnailUrl: null,
    photoUrls: [],
    description: 'Observed foraging along coastal coconut grove.',
    habitatNotes: 'Coastal agroforestry edge.',
    behaviorNotes: 'Darting from low branches.',
    isSensitive: false,
    claimedByKey: null,
    claimedByDisplayName: null,
    aiAnalysis: null,
    reviewHistory: [],
  },
  {
    id: 'obs-review-004',
    status: 'claimed',
    contributorKey: 'contributor-jun',
    contributorName: 'Jun P.',
    submittedAt: '2026-11-28T09:10:00Z',
    statusChangedAt: '2026-11-29T02:15:00Z',
    observedOn: '2026-11-27',
    taxon: MOCK_TAXA[4]!,
    claimedName: 'Gliding lemur',
    claimedScientificName: null,
    wildlifeCategory: 'mammal',
    exactLocation: { latitude: 10.7514, longitude: 124.8122 },
    locationAccuracyM: 15,
    thumbnailUrl: 'https://placehold.co/640x420/6c4628/f7f4ed?text=Flying+Lemur+1',
    photoUrls: [
      'https://placehold.co/960x640/6c4628/f7f4ed?text=Flying+Lemur+1',
      'https://placehold.co/960x640/4d5852/f7f4ed?text=Flying+Lemur+2',
    ],
    description: 'Clinging to a shaded tree trunk near dusk before gliding across trail.',
    habitatNotes: 'Secondary forest canopy near VSU watershed trail.',
    behaviorNotes: 'Glided roughly 30 meters between trunks at sunset.',
    isSensitive: false,
    claimedByKey: 'mock-reviewer',
    claimedByDisplayName: 'Dr. Marco Reyes',
    aiAnalysis: {
      id: 'ai-review-004',
      observationId: 'obs-review-004',
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: 'Philippine Flying Lemur',
          scientificName: 'Cynocephalus volans',
          confidence: 0.88,
          rationale: 'Mottled gray-brown pelage and patagium fold along trunk match Cynocephalus volans.',
        },
        {
          commonName: 'Philippine Tarsier',
          scientificName: 'Carlito syrichta',
          confidence: 0.14,
          rationale: 'Nocturnal arboreal mammal in Leyte, though body size and head shape differ.',
        },
      ],
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-11-28T09:11:00Z',
    },
    reviewHistory: [
      {
        action: 'claim',
        reason: null,
        corrections: null,
        previousStatus: 'pending',
        newStatus: 'claimed',
        actorKey: 'mock-reviewer',
        createdAt: '2026-11-29T02:15:00Z',
      },
    ],
  },
  {
    id: 'obs-review-005',
    status: 'claimed',
    contributorKey: 'mock-contributor',
    contributorName: 'Elena Santos',
    submittedAt: '2026-11-29T14:30:00Z',
    statusChangedAt: '2026-11-30T05:00:00Z',
    observedOn: '2026-11-28',
    taxon: MOCK_TAXA[0]!,
    claimedName: null,
    claimedScientificName: null,
    wildlifeCategory: 'mammal',
    exactLocation: { latitude: 10.7611, longitude: 124.8195 },
    locationAccuracyM: 9,
    thumbnailUrl: 'https://placehold.co/640x420/6c4628/f7f4ed?text=Philippine+Tarsier',
    photoUrls: ['https://placehold.co/960x640/6c4628/f7f4ed?text=Philippine+Tarsier'],
    description: 'Single individual resting on slender sapling two meters off the ground.',
    habitatNotes: 'Dense understory bamboo and second-growth thicket.',
    behaviorNotes: 'Motionless daytime roosting.',
    isSensitive: true,
    claimedByKey: 'mock-administrator',
    claimedByDisplayName: 'Lina Cruz',
    aiAnalysis: {
      id: 'ai-review-005',
      observationId: 'obs-review-005',
      analysisType: 'species_suggestion',
      status: 'failed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [],
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: '2026-11-29T14:31:00Z',
    },
    reviewHistory: [
      {
        action: 'claim',
        reason: null,
        corrections: null,
        previousStatus: 'pending',
        newStatus: 'claimed',
        actorKey: 'mock-administrator',
        createdAt: '2026-11-30T05:00:00Z',
      },
    ],
  },
  {
    id: 'obs-review-006',
    status: 'approved',
    contributorKey: 'contributor-jun',
    contributorName: 'Jun P.',
    submittedAt: '2026-11-15T06:00:00Z',
    statusChangedAt: '2026-11-16T08:30:00Z',
    observedOn: '2026-11-14',
    taxon: MOCK_TAXA[2]!,
    claimedName: null,
    claimedScientificName: null,
    wildlifeCategory: 'reptile',
    exactLocation: { latitude: 10.7385, longitude: 124.8041 },
    locationAccuracyM: 14,
    thumbnailUrl: null,
    photoUrls: [],
    description: 'Basking on sunlit branch beside forest stream.',
    habitatNotes: 'Riparian shrubland.',
    behaviorNotes: 'Dived into stream when approached.',
    isSensitive: false,
    claimedByKey: null,
    claimedByDisplayName: null,
    aiAnalysis: null,
    reviewHistory: [
      {
        action: 'claim',
        reason: null,
        corrections: null,
        previousStatus: 'pending',
        newStatus: 'claimed',
        actorKey: 'mock-administrator',
        createdAt: '2026-11-16T08:00:00Z',
      },
      {
        action: 'approve',
        reason: null,
        corrections: null,
        previousStatus: 'claimed',
        newStatus: 'approved',
        actorKey: 'mock-administrator',
        createdAt: '2026-11-16T08:30:00Z',
      },
    ],
  },
] as const

function toWireReviewQueueItem(
  item: MockStoredReviewQueueItem,
  viewerKey: string,
): ReviewQueueItem {
  return {
    id: item.id,
    status: item.status === 'claimed' ? 'claimed' : 'pending',
    contributorName: item.contributorName,
    submittedAt: item.submittedAt,
    observedOn: item.observedOn,
    taxon: item.taxon ? { ...item.taxon } : null,
    claimedName: item.claimedName,
    claimedScientificName: item.claimedScientificName,
    wildlifeCategory: item.wildlifeCategory,
    exactLocation: { ...item.exactLocation },
    locationAccuracyM: item.locationAccuracyM,
    thumbnailUrl: item.thumbnailUrl,
    isSensitive: item.isSensitive,
    isOwn: item.contributorKey === viewerKey,
    isClaimed: item.status === 'claimed' && Boolean(item.claimedByKey),
    claimedByMe: item.status === 'claimed' && item.claimedByKey === viewerKey,
  }
}

function toWireReviewObservationDetail(
  item: MockStoredReviewQueueItem,
  viewerKey: string,
): ReviewObservationDetail {
  return {
    id: item.id,
    status: item.status,
    taxon: item.taxon ? { ...item.taxon } : null,
    claimedName: item.claimedName,
    claimedScientificName: item.claimedScientificName,
    wildlifeCategory: item.wildlifeCategory,
    observedOn: item.observedOn,
    submittedAt: item.submittedAt,
    statusChangedAt: item.statusChangedAt,
    exactLocation: { ...item.exactLocation },
    locationAccuracyM: item.locationAccuracyM,
    isSensitive: item.isSensitive,
    contributorName: item.contributorName,
    isClaimed: item.status === 'claimed' && Boolean(item.claimedByKey),
    claimedByMe: item.status === 'claimed' && item.claimedByKey === viewerKey,
    isOwn: item.contributorKey === viewerKey,
    thumbnailUrl: item.thumbnailUrl,
    description: item.description,
    habitatNotes: item.habitatNotes,
    behaviorNotes: item.behaviorNotes,
    photoUrls: [...item.photoUrls],
    aiAnalysis: item.aiAnalysis
      ? {
          ...item.aiAnalysis,
          suggestions: item.aiAnalysis.suggestions?.map((entry) => ({ ...entry })),
        }
      : null,
    reviewHistory: item.reviewHistory.map(
      (event): ReviewHistoryEvent => ({
        action: event.action,
        reason: event.reason,
        corrections: event.corrections ? { ...event.corrections } : null,
        previousStatus: event.previousStatus,
        newStatus: event.newStatus,
        byMe: event.actorKey === viewerKey,
        createdAt: event.createdAt,
      }),
    ),
  }
}

export const MOCK_REVIEW_QUEUE: readonly ReviewQueueItem[] = INITIAL_MOCK_REVIEW_QUEUE.filter(
  (item) => item.status === 'pending' || item.status === 'claimed',
).map((item) => toWireReviewQueueItem(item, 'mock-reviewer'))

export const MOCK_REPORT: ReportSummary = {
  dateFrom: '2026-09-01',
  dateTo: '2026-12-06',
  totalContributors: 38,
  byStatus: {
    approved: 71,
    pending: '<5',
    claimed: 14,
    needs_changes: 9,
    rejected: 6,
    withdrawn: '<5',
  },
  byCategory: {
    bird: 48,
    insect: 27,
    mammal: 19,
    reptile: 16,
    amphibian: 11,
    other: '<5',
  },
  byMonth: [
    { month: '2026-09', count: 17 },
    { month: '2026-10', count: 31 },
    { month: '2026-11', count: 56 },
    { month: '2026-12', count: '<5' },
  ],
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
  effectiveDate: '2026-12-17',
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

function cloneContributorObservation(obs: ContributorObservation): ContributorObservation {
  return {
    ...obs,
    taxon: obs.taxon ? { ...obs.taxon } : null,
    exactLocation: { ...obs.exactLocation },
    photoUrls: obs.photoUrls ? [...obs.photoUrls] : undefined,
    mediaIds: obs.mediaIds ? [...obs.mediaIds] : undefined,
    aiAnalysis: obs.aiAnalysis
      ? {
          ...obs.aiAnalysis,
          suggestions: obs.aiAnalysis.suggestions
            ? obs.aiAnalysis.suggestions.map((item) => ({ ...item }))
            : undefined,
        }
      : null,
  }
}

let mockContributorObservations: ContributorObservation[] = MOCK_CONTRIBUTOR_OBSERVATIONS.map(
  cloneContributorObservation,
)

function cloneStoredReviewItem(item: MockStoredReviewQueueItem): MockStoredReviewQueueItem {
  return {
    ...item,
    taxon: item.taxon ? { ...item.taxon } : null,
    exactLocation: { ...item.exactLocation },
    photoUrls: [...item.photoUrls],
    aiAnalysis: item.aiAnalysis
      ? {
          ...item.aiAnalysis,
          suggestions: item.aiAnalysis.suggestions?.map((entry) => ({ ...entry })),
        }
      : null,
    reviewHistory: item.reviewHistory.map((event) => ({
      ...event,
      corrections: event.corrections ? { ...event.corrections } : null,
    })),
  }
}

let mockReviewQueue: MockStoredReviewQueueItem[] = INITIAL_MOCK_REVIEW_QUEUE.map(
  cloneStoredReviewItem,
)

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
  mockContributorObservations = MOCK_CONTRIBUTOR_OBSERVATIONS.map(cloneContributorObservation)
  mockReviewQueue = INITIAL_MOCK_REVIEW_QUEUE.map(cloneStoredReviewItem)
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
    displayName: profile.displayName,
    role: profile.role,
    attributionPreference: profile.publicAttributionEnabled ? 'display_name' : 'anonymous',
    consentPolicyVersion: profile.consentNoticeUuid
      ? (mockNoticeHistory.get(profile.consentNoticeUuid)?.version ?? null)
      : null,
    consentRecordedAt: profile.consentGivenAt,
    consentCurrent: hasCurrentConsent(profile),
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
    }).map(
      ({
        description: _description,
        habitatNotes: _habitat,
        behaviorNotes: _behavior,
        photoUrls: _photos,
        ...summary
      }) => summary,
    )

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
    return envelope(200, toWireProfile(auth.profile), 'PROFILE_OK', 'Profile loaded.')
  }

  if (method === 'PATCH' && path === '/v1/me') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return envelope(400, null, 'VALIDATION_ERROR', 'Profile update payload must be an object.')
    }
    const raw = body as Record<string, unknown>
    const keys = Object.keys(raw)
    const allowedKeys = new Set(['displayName', 'attributionPreference'])
    if (keys.length === 0 || keys.some((key) => !allowedKeys.has(key))) {
      return envelope(
        400,
        null,
        'VALIDATION_ERROR',
        'Provide displayName and/or attributionPreference with no unknown fields.',
      )
    }

    let nextDisplayName = auth.profile.displayName
    if ('displayName' in raw) {
      if (typeof raw.displayName !== 'string') {
        return envelope(400, null, 'VALIDATION_ERROR', 'Display name must be a string.')
      }
      const displayNameError = validateDisplayName(raw.displayName)
      if (displayNameError) {
        return envelope(400, null, 'VALIDATION_ERROR', displayNameError)
      }
      nextDisplayName = raw.displayName.trim()
    }

    let nextPublicAttribution = auth.profile.publicAttributionEnabled
    if ('attributionPreference' in raw) {
      if (raw.attributionPreference !== 'display_name' && raw.attributionPreference !== 'anonymous') {
        return envelope(
          400,
          null,
          'VALIDATION_ERROR',
          'Attribution preference must be "display_name" or "anonymous".',
        )
      }
      nextPublicAttribution = raw.attributionPreference === 'display_name'
    }

    const updated: MockStoredProfile = {
      ...auth.profile,
      displayName: nextDisplayName,
      publicAttributionEnabled: nextPublicAttribution,
    }
    saveProfile(auth.key, updated)
    return envelope(200, toWireProfile(updated), 'PROFILE_UPDATED', 'Profile updated.')
  }

  if (method === 'POST' && path === '/v1/me/consent') {
    const auth = requireMockAuth(request)
    if ('error' in auth) return auth.error
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return envelope(
        400,
        null,
        'VALIDATION_ERROR',
        'One or more request fields are invalid.',
      )
    }
    const payload = body as Record<string, unknown>
    const allowedKeys = new Set([
      'privacyNoticeUuid',
      'displayName',
      'attributionPreference',
      'acceptPrivacyNotice',
      'acceptLicense',
    ])
    const keys = Object.keys(payload)
    if (keys.length !== allowedKeys.size || keys.some((key) => !allowedKeys.has(key))) {
      return envelope(
        400,
        null,
        'VALIDATION_ERROR',
        'One or more request fields are invalid.',
      )
    }
    const trimmedName =
      typeof payload.displayName === 'string' ? payload.displayName.trim() : ''
    if (
      typeof payload.privacyNoticeUuid !== 'string' ||
      !payload.privacyNoticeUuid.trim() ||
      !trimmedName ||
      trimmedName.length > 40 ||
      (payload.attributionPreference !== 'display_name' &&
        payload.attributionPreference !== 'anonymous') ||
      payload.acceptPrivacyNotice !== true ||
      payload.acceptLicense !== true
    ) {
      return envelope(
        400,
        null,
        'VALIDATION_ERROR',
        'One or more request fields are invalid.',
      )
    }
    if (payload.privacyNoticeUuid !== mockCurrentNotice.uuid) {
      return envelope(
        409,
        null,
        'CONFLICT',
        'A newer Privacy Notice is in effect. Review it before agreeing.',
      )
    }
    const now = new Date().toISOString()
    const updated: MockStoredProfile = {
      ...auth.profile,
      displayName: trimmedName,
      publicAttributionEnabled: payload.attributionPreference === 'display_name',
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
      mockContributorObservations.map(cloneContributorObservation),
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
      photoUrls: [],
      mediaIds: Array.isArray(draft.mediaIds) ? [...draft.mediaIds] : [],
      source: 'web',
      submittedAt: new Date().toISOString(),
      statusChangedAt: new Date().toISOString(),
    }
    mockContributorObservations = [cloneContributorObservation(created), ...mockContributorObservations]
    return envelope(201, created, 'OBSERVATION_CREATED', 'Observation submitted for review.')
  }

  const patchObsMatch = method === 'PATCH' ? path.match(/^\/v1\/observations\/([^/]+)$/) : null
  if (patchObsMatch) {
    const auth = requireMockAuth(request, undefined, { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(patchObsMatch[1]!)
    const index = mockContributorObservations.findIndex((obs) => obs.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested observation was not found.')
    }
    const existing = mockContributorObservations[index]!
    if (existing.status !== 'needs_changes') {
      return envelope(
        409,
        null,
        'INVALID_STATUS_TRANSITION',
        'Only observations in Needs Changes can be edited and resubmitted.',
      )
    }

    const patch = (body && typeof body === 'object' ? body : {}) as UpdateObservationRequest
    const matchedTaxon =
      patch.taxonId === undefined
        ? existing.taxon
        : patch.taxonId
          ? (MOCK_TAXA.find((t) => t.id === patch.taxonId) ?? null)
          : null
    const nextClaimedName = matchedTaxon
      ? null
      : patch.claimedName !== undefined
        ? patch.claimedName
        : existing.claimedName
    const nextSensitive = Boolean(
      (patch.isSensitive !== undefined ? patch.isSensitive : existing.isSensitive) ||
        matchedTaxon?.sensitiveByDefault,
    )

    const updated: ContributorObservation = {
      ...existing,
      status: 'pending',
      isClaimed: false,
      reviewReason: null,
      taxon: matchedTaxon,
      claimedName: nextClaimedName,
      wildlifeCategory:
        patch.wildlifeCategory ?? matchedTaxon?.category ?? existing.wildlifeCategory ?? 'other',
      observedOn: patch.observedOn ?? existing.observedOn,
      exactLocation: patch.exactLocation ? { ...patch.exactLocation } : { ...existing.exactLocation },
      locationAccuracyM:
        patch.locationAccuracyM !== undefined ? patch.locationAccuracyM : existing.locationAccuracyM,
      isSensitive: nextSensitive,
      fieldNotes: patch.fieldNotes !== undefined ? patch.fieldNotes : existing.fieldNotes,
      mediaIds: patch.mediaIds !== undefined ? [...patch.mediaIds] : existing.mediaIds,
      statusChangedAt: new Date().toISOString(),
    }

    mockContributorObservations[index] = cloneContributorObservation(updated)
    return envelope(
      200,
      cloneContributorObservation(updated),
      'OBSERVATION_UPDATED',
      'Observation updated and resubmitted for review.',
    )
  }

  const withdrawMatch = method === 'POST' ? path.match(/^\/v1\/observations\/([^/]+)\/withdraw$/) : null
  if (withdrawMatch) {
    const auth = requireMockAuth(request, undefined, { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(withdrawMatch[1]!)
    const index = mockContributorObservations.findIndex((obs) => obs.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested observation was not found.')
    }
    const existing = mockContributorObservations[index]!
    if (existing.status === 'claimed' || existing.isClaimed) {
      return envelope(
        409,
        null,
        'ALREADY_CLAIMED',
        'This observation is already Under Review and can no longer be withdrawn.',
      )
    }
    if (existing.status !== 'pending' && existing.status !== 'needs_changes') {
      return envelope(
        409,
        null,
        'INVALID_STATUS_TRANSITION',
        'Only unclaimed observations in Submitted or Needs Changes can be withdrawn.',
      )
    }

    const updated: ContributorObservation = {
      ...existing,
      status: 'withdrawn',
      isClaimed: false,
      statusChangedAt: new Date().toISOString(),
    }
    mockContributorObservations[index] = cloneContributorObservation(updated)
    return envelope(200, { status: 'withdrawn' }, 'OBSERVATION_WITHDRAWN', 'Observation withdrawn.')
  }

  const aiRetryMatch =
    method === 'POST' ? path.match(/^\/v1\/me\/observations\/([^/]+)\/ai\/retry$/) : null
  if (aiRetryMatch) {
    const auth = requireMockAuth(request, undefined, { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(aiRetryMatch[1]!)
    const index = mockContributorObservations.findIndex((obs) => obs.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested observation was not found.')
    }
    const existing = mockContributorObservations[index]!
    if (existing.status === 'approved' || existing.status === 'rejected' || existing.status === 'withdrawn') {
      return envelope(
        409,
        null,
        'INVALID_STATUS_TRANSITION',
        'AI Analysis cannot be retried for finalized observations.',
      )
    }
    if (existing.aiAnalysis?.status !== 'failed') {
      return envelope(
        409,
        null,
        'CONFLICT',
        'AI Analysis can only be retried when the previous attempt failed.',
      )
    }

    const fallbackTaxon =
      existing.taxon ??
      MOCK_TAXA.find((t) => t.category === existing.wildlifeCategory) ??
      MOCK_TAXA[6]!
    const refreshedAi: AiAnalysisSummary = {
      id: existing.aiAnalysis.id ?? `ai-${existing.id}`,
      observationId: existing.id,
      analysisType: 'species_suggestion',
      status: 'completed',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      suggestions: [
        {
          commonName: fallbackTaxon.commonName,
          scientificName: fallbackTaxon.scientificName,
          confidence: 0.78,
          rationale: 'Visual features and Leyte habitat notes are consistent with this species.',
        },
      ],
      suggestedTaxonName: fallbackTaxon.scientificName,
      confidenceLabel: 'Moderate',
      disclaimer: 'AI-assisted suggestion — not verified',
      updatedAt: new Date().toISOString(),
    }

    mockContributorObservations[index] = cloneContributorObservation({
      ...existing,
      aiAnalysis: refreshedAi,
    })
    return envelope(
      200,
      refreshedAi,
      'AI_ANALYSIS_COMPLETED',
      'AI-assisted suggestion generated.',
    )
  }

  if (method === 'GET' && path === '/v1/review/queue') {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'])
    if ('error' in auth) return auth.error
    const items = mockReviewQueue
      .filter((item) => item.status === 'pending' || item.status === 'claimed')
      .map((item) => toWireReviewQueueItem(item, auth.key))
    return envelope(200, items, 'REVIEW_QUEUE_LISTED', 'Review Queue retrieved.')
  }

  const reviewDetailMatch =
    method === 'GET' ? path.match(/^\/v1\/review\/observations\/([^/]+)$/) : null
  if (reviewDetailMatch) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'])
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(reviewDetailMatch[1]!)
    const found = mockReviewQueue.find((item) => item.id === id)
    if (!found) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    return envelope(
      200,
      toWireReviewObservationDetail(found, auth.key),
      'OBSERVATION_OK',
      'Observation retrieved for review.',
    )
  }

  const claimMatch =
    method === 'POST' ? path.match(/^\/v1\/review\/observations\/([^/]+)\/claim$/) : null
  if (claimMatch) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'], { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(claimMatch[1]!)
    const index = mockReviewQueue.findIndex((item) => item.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    const existing = mockReviewQueue[index]!
    if (existing.contributorKey === auth.key) {
      return envelope(
        403,
        null,
        'SELF_CLAIM_NOT_ALLOWED',
        'Reviewers cannot claim their own Observation.',
      )
    }
    if (existing.status === 'claimed') {
      return envelope(
        409,
        null,
        'ALREADY_CLAIMED',
        'This Observation is already claimed by another Reviewer.',
      )
    }
    if (existing.status !== 'pending') {
      return envelope(
        409,
        null,
        'INVALID_STATUS_TRANSITION',
        'This action is not allowed for the Observation\'s current status.',
      )
    }
    const now = new Date().toISOString()
    const updated: MockStoredReviewQueueItem = {
      ...existing,
      status: 'claimed',
      statusChangedAt: now,
      claimedByKey: auth.key,
      claimedByDisplayName: auth.profile.displayName,
      reviewHistory: [
        ...existing.reviewHistory,
        {
          action: 'claim',
          reason: null,
          corrections: null,
          previousStatus: existing.status,
          newStatus: 'claimed',
          actorKey: auth.key,
          createdAt: now,
        },
      ],
    }
    mockReviewQueue[index] = updated
    return envelope(
      200,
      { id: updated.id, status: 'claimed' },
      'OBSERVATION_CLAIMED',
      'Observation claimed for review.',
    )
  }

  const unclaimMatch =
    method === 'POST' ? path.match(/^\/v1\/review\/observations\/([^/]+)\/unclaim$/) : null
  if (unclaimMatch) {
    const auth = requireMockAuth(request, ['administrator'], { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(unclaimMatch[1]!)
    const index = mockReviewQueue.findIndex((item) => item.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    const existing = mockReviewQueue[index]!
    if (existing.status !== 'claimed') {
      return envelope(
        409,
        null,
        'INVALID_STATUS_TRANSITION',
        'This action is not allowed for the Observation\'s current status.',
      )
    }
    const now = new Date().toISOString()
    const updated: MockStoredReviewQueueItem = {
      ...existing,
      status: 'pending',
      statusChangedAt: now,
      claimedByKey: null,
      claimedByDisplayName: null,
      reviewHistory: [
        ...existing.reviewHistory,
        {
          action: 'unclaim',
          reason: null,
          corrections: null,
          previousStatus: existing.status,
          newStatus: 'pending',
          actorKey: auth.key,
          createdAt: now,
        },
      ],
    }
    mockReviewQueue[index] = updated
    return envelope(
      200,
      { id: updated.id, status: 'pending' },
      'OBSERVATION_UNCLAIMED',
      'Observation claim released.',
    )
  }

  const sensitivityMatch =
    method === 'PUT' ? path.match(/^\/v1\/review\/observations\/([^/]+)\/sensitivity$/) : null
  if (sensitivityMatch) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'], { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(sensitivityMatch[1]!)
    const index = mockReviewQueue.findIndex((item) => item.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    const existing = mockReviewQueue[index]!
    if (existing.contributorKey === auth.key) {
      return envelope(
        403,
        null,
        'SELF_CLAIM_NOT_ALLOWED',
        'Reviewers cannot modify sensitivity on their own Observation.',
      )
    }
    if (existing.status === 'withdrawn') {
      return envelope(
        409,
        null,
        'INVALID_STATUS_TRANSITION',
        'Cannot update sensitivity on a withdrawn Observation.',
      )
    }
    const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : null
    if (!payload || typeof payload.isSensitive !== 'boolean') {
      return envelope(400, null, 'VALIDATION_ERROR', 'isSensitive must be a boolean.')
    }
    const nextSensitive = payload.isSensitive
    const now = new Date().toISOString()
    const updated: MockStoredReviewQueueItem = {
      ...existing,
      isSensitive: nextSensitive,
      reviewHistory: [
        ...existing.reviewHistory,
        {
          action: 'set_sensitivity',
          reason: null,
          corrections: { isSensitive: nextSensitive },
          previousStatus: existing.status,
          newStatus: existing.status,
          actorKey: auth.key,
          createdAt: now,
        },
      ],
    }
    mockReviewQueue[index] = updated
    return envelope(
      200,
      { id: updated.id, status: updated.status, isSensitive: updated.isSensitive },
      'OBSERVATION_SENSITIVITY_UPDATED',
      nextSensitive
        ? 'Observation flagged as a Sensitive Record.'
        : 'Sensitive Record flag removed.',
    )
  }

  const approveMatch =
    method === 'POST' ? path.match(/^\/v1\/review\/observations\/([^/]+)\/approve$/) : null
  if (approveMatch) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'], { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(approveMatch[1]!)
    const index = mockReviewQueue.findIndex((item) => item.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    const existing = mockReviewQueue[index]!
    if (existing.contributorKey === auth.key) {
      return envelope(
        403,
        null,
        'SELF_CLAIM_NOT_ALLOWED',
        'Reviewers cannot decide on their own Observation.',
      )
    }
    if (existing.status !== 'claimed' || existing.claimedByKey !== auth.key) {
      return envelope(
        409,
        null,
        'CLAIM_REQUIRED',
        'You must hold an active Claim on this Observation before recording a decision.',
      )
    }
    const payload =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    let nextTaxon = existing.taxon
    if (typeof payload.taxonId === 'string' && payload.taxonId.trim()) {
      const matched = MOCK_TAXA.find((t) => t.id === payload.taxonId)
      if (!matched) {
        return envelope(400, null, 'VALIDATION_ERROR', 'taxonId is not an active Taxon.')
      }
      nextTaxon = { ...matched }
    }
    if (!nextTaxon) {
      return envelope(
        400,
        null,
        'TAXON_REQUIRED',
        'A curated Taxon must be linked before approving this Observation.',
      )
    }
    const now = new Date().toISOString()
    const updated: MockStoredReviewQueueItem = {
      ...existing,
      status: 'approved',
      statusChangedAt: now,
      taxon: nextTaxon,
      wildlifeCategory: nextTaxon.category,
      claimedByKey: null,
      claimedByDisplayName: null,
      reviewHistory: [
        ...existing.reviewHistory,
        {
          action: 'approve',
          reason: null,
          corrections: payload.taxonId ? { taxonId: nextTaxon.id } : null,
          previousStatus: existing.status,
          newStatus: 'approved',
          actorKey: auth.key,
          createdAt: now,
        },
      ],
    }
    mockReviewQueue[index] = updated
    return envelope(
      200,
      { id: updated.id, status: 'approved' },
      'OBSERVATION_APPROVED',
      'Observation approved and published.',
    )
  }

  const requestChangesMatch =
    method === 'POST' ? path.match(/^\/v1\/review\/observations\/([^/]+)\/request-changes$/) : null
  if (requestChangesMatch) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'], { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(requestChangesMatch[1]!)
    const index = mockReviewQueue.findIndex((item) => item.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    const existing = mockReviewQueue[index]!
    if (existing.contributorKey === auth.key) {
      return envelope(
        403,
        null,
        'SELF_CLAIM_NOT_ALLOWED',
        'Reviewers cannot decide on their own Observation.',
      )
    }
    if (existing.status !== 'claimed' || existing.claimedByKey !== auth.key) {
      return envelope(
        409,
        null,
        'CLAIM_REQUIRED',
        'You must hold an active Claim on this Observation before recording a decision.',
      )
    }
    const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const rawReason = typeof payload.reason === 'string' ? payload.reason.trim() : ''
    if (!rawReason) {
      return envelope(400, null, 'REASON_REQUIRED', 'A reason is required to request changes.')
    }
    if (rawReason.length > 1000) {
      return envelope(400, null, 'VALIDATION_ERROR', 'reason must be at most 1000 characters.')
    }
    if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(rawReason)) {
      return envelope(400, null, 'VALIDATION_ERROR', 'reason must not contain control characters.')
    }
    let nextTaxon = existing.taxon
    if (typeof payload.taxonId === 'string' && payload.taxonId.trim()) {
      const matched = MOCK_TAXA.find((t) => t.id === payload.taxonId)
      if (!matched) {
        return envelope(400, null, 'VALIDATION_ERROR', 'taxonId is not an active Taxon.')
      }
      nextTaxon = { ...matched }
    }
    const now = new Date().toISOString()
    const updated: MockStoredReviewQueueItem = {
      ...existing,
      status: 'needs_changes',
      statusChangedAt: now,
      taxon: nextTaxon,
      claimedByKey: null,
      claimedByDisplayName: null,
      reviewHistory: [
        ...existing.reviewHistory,
        {
          action: 'request_changes',
          reason: rawReason,
          corrections: payload.taxonId && nextTaxon ? { taxonId: nextTaxon.id } : null,
          previousStatus: existing.status,
          newStatus: 'needs_changes',
          actorKey: auth.key,
          createdAt: now,
        },
      ],
    }
    mockReviewQueue[index] = updated
    return envelope(
      200,
      { id: updated.id, status: 'needs_changes' },
      'OBSERVATION_CHANGES_REQUESTED',
      'Changes requested from the Contributor.',
    )
  }

  const rejectMatch =
    method === 'POST' ? path.match(/^\/v1\/review\/observations\/([^/]+)\/reject$/) : null
  if (rejectMatch) {
    const auth = requireMockAuth(request, ['reviewer', 'administrator'], { requireConsent: true })
    if ('error' in auth) return auth.error
    const id = decodeURIComponent(rejectMatch[1]!)
    const index = mockReviewQueue.findIndex((item) => item.id === id)
    if (index === -1) {
      return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
    }
    const existing = mockReviewQueue[index]!
    if (existing.contributorKey === auth.key) {
      return envelope(
        403,
        null,
        'SELF_CLAIM_NOT_ALLOWED',
        'Reviewers cannot decide on their own Observation.',
      )
    }
    if (existing.status !== 'claimed' || existing.claimedByKey !== auth.key) {
      return envelope(
        409,
        null,
        'CLAIM_REQUIRED',
        'You must hold an active Claim on this Observation before recording a decision.',
      )
    }
    const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const rawReason = typeof payload.reason === 'string' ? payload.reason.trim() : ''
    if (!rawReason) {
      return envelope(400, null, 'REASON_REQUIRED', 'A reason is required to reject an Observation.')
    }
    if (rawReason.length > 1000) {
      return envelope(400, null, 'VALIDATION_ERROR', 'reason must be at most 1000 characters.')
    }
    if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(rawReason)) {
      return envelope(400, null, 'VALIDATION_ERROR', 'reason must not contain control characters.')
    }
    const now = new Date().toISOString()
    const updated: MockStoredReviewQueueItem = {
      ...existing,
      status: 'rejected',
      statusChangedAt: now,
      claimedByKey: null,
      claimedByDisplayName: null,
      reviewHistory: [
        ...existing.reviewHistory,
        {
          action: 'reject',
          reason: rawReason,
          corrections: null,
          previousStatus: existing.status,
          newStatus: 'rejected',
          actorKey: auth.key,
          createdAt: now,
        },
      ],
    }
    mockReviewQueue[index] = updated
    return envelope(
      200,
      { id: updated.id, status: 'rejected' },
      'OBSERVATION_REJECTED',
      'Observation rejected.',
    )
  }

  if (method === 'GET' && path === '/v1/reports') {
    const auth = requireMockAuth(request, ['administrator'])
    if ('error' in auth) return auth.error
    const dateFrom = query.date_from || MOCK_REPORT.dateFrom
    const dateTo = query.date_to || MOCK_REPORT.dateTo
    if (dateFrom > dateTo) {
      return envelope(400, null, 'BAD_REQUEST', 'date_from must not be after date_to.')
    }
    const startMonth = dateFrom.slice(0, 7)
    const endMonth = dateTo.slice(0, 7)
    const filteredMonths = MOCK_REPORT.byMonth.filter(
      (entry) => entry.month >= startMonth && entry.month <= endMonth,
    )
    const report: ReportSummary = {
      ...MOCK_REPORT,
      dateFrom,
      dateTo,
      byStatus: { ...MOCK_REPORT.byStatus },
      byCategory: { ...MOCK_REPORT.byCategory },
      byMonth: filteredMonths.length > 0 ? filteredMonths.map((entry) => ({ ...entry })) : [],
    }
    return envelope(200, report, 'REPORT_GENERATED', 'Report generated.')
  }

  return envelope(404, null, 'NOT_FOUND', 'The requested resource was not found.')
}
