export type KnownOperationCode =
  | 'AI_ANALYSIS_COMPLETED'
  | 'AI_ANALYSIS_UNAVAILABLE'
  | 'ALREADY_CLAIMED'
  | 'AUTH_NOT_CONFIGURED'
  | 'AUTH_REQUIRED'
  | 'BAD_REQUEST'
  | 'CLAIM_REQUIRED'
  | 'CONFLICT'
  | 'CONSENT_RECORDED'
  | 'CONSENT_REQUIRED'
  | 'CORS_ORIGIN_DENIED'
  | 'CORS_PREFLIGHT_OK'
  | 'DATABASE_UNAVAILABLE'
  | 'FORBIDDEN'
  | 'HEALTH_OK'
  | 'INTERNAL_ERROR'
  | 'INVALID_STATUS_TRANSITION'
  | 'METHOD_NOT_ALLOWED'
  | 'NOT_FOUND'
  | 'OBSERVATION_APPROVED'
  | 'OBSERVATION_CHANGES_REQUESTED'
  | 'OBSERVATION_CLAIMED'
  | 'OBSERVATION_OK'
  | 'OBSERVATION_REJECTED'
  | 'OBSERVATION_SENSITIVITY_UPDATED'
  | 'OBSERVATION_UNCLAIMED'
  | 'OBSERVATION_UPDATED'
  | 'OBSERVATION_WITHDRAWN'
  | 'OBSERVATIONS_LISTED'
  | 'PAYLOAD_TOO_LARGE'
  | 'PRIVACY_NOTICE_OK'
  | 'PROFILE_OK'
  | 'PROFILE_UPDATED'
  | 'RATE_LIMITED'
  | 'REASON_REQUIRED'
  | 'REPORT_GENERATED'
  | 'REVIEW_QUEUE_LISTED'
  | 'SELF_CLAIM_NOT_ALLOWED'
  | 'SERVICE_UNAVAILABLE'
  | 'TAXA_LISTED'
  | 'TAXON_REQUIRED'
  | 'VALIDATION_ERROR'

export type OperationCode = KnownOperationCode | (string & {})

export type ApiErrorCode = OperationCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE'

export interface ApiFeedback {
  opCode: OperationCode
  message: string
}

export interface ApiEnvelope<T> {
  data: T
  feedback: ApiFeedback
}

export type UserRole = 'contributor' | 'reviewer' | 'administrator'

export type AttributionPreference = 'display_name' | 'anonymous'

export type ObservationStatus =
  | 'pending'
  | 'claimed'
  | 'needs_changes'
  | 'approved'
  | 'rejected'
  | 'withdrawn'

export type TaxonCategory = 'bird' | 'mammal' | 'reptile' | 'amphibian' | 'insect' | 'other'

export type AllowedPhotoMimeType = 'image/jpeg' | 'image/png' | 'image/webp'

export interface UploadSignedUrlRequest {
  fileType: AllowedPhotoMimeType
  fileSize: number
}

export interface UploadSignedUrlResponse {
  mediaId: string
  uploadUrl: string
  storagePath: string
  expiresAt: string
}

export interface CreateObservationRequest {
  clientUuid: string
  taxonId: string | null
  claimedName: string | null
  wildlifeCategory: TaxonCategory
  observedOn: string
  exactLocation: ExactLocation
  locationAccuracyM: number | null
  isSensitive: boolean
  fieldNotes: string
  mediaIds: string[]
}

export interface UpdateObservationRequest {
  taxonId?: string | null
  claimedName?: string | null
  wildlifeCategory?: TaxonCategory
  observedOn?: string
  exactLocation?: ExactLocation
  locationAccuracyM?: number | null
  isSensitive?: boolean
  fieldNotes?: string
  mediaIds?: string[]
}

export interface PublicLocation {
  latitude: number
  longitude: number
  isGridMasked: boolean
  gridPrecisionKm: number | null
}

export interface ExactLocation {
  latitude: number
  longitude: number
}

export interface TaxonSummary {
  id: string
  scientificName: string | null
  commonName: string
  category: TaxonCategory
  sensitiveByDefault: boolean
}

export interface AiSuggestion {
  commonName: string
  scientificName: string | null
  confidence: number
  rationale: string
}

export interface AiAnalysisSummary {
  id?: string
  observationId?: string
  analysisType?: 'species_suggestion'
  status: 'completed' | 'failed' | 'pending' | 'processing'
  provider?: string
  model?: string
  suggestions?: AiSuggestion[]
  suggestedTaxonName?: string | null
  confidenceLabel?: string | null
  disclaimer: 'AI-assisted suggestion — not verified'
  updatedAt?: string | null
}

export interface PublicObservation {
  id: string
  taxon: TaxonSummary
  observedOn: string
  publicLocation: PublicLocation
  isSensitive: boolean
  attribution: string
  license: 'CC BY-NC 4.0'
  thumbnailUrl: string | null
}

export interface PublicObservationDetail extends PublicObservation {
  description: string | null
  habitatNotes: string | null
  behaviorNotes: string | null
  photoUrls: string[]
}

export interface ContributorObservation {
  id: string
  status: ObservationStatus
  taxon: TaxonSummary | null
  claimedName: string | null
  wildlifeCategory?: TaxonCategory
  observedOn: string
  exactLocation: ExactLocation
  locationAccuracyM?: number | null
  isSensitive: boolean
  isClaimed: boolean
  fieldNotes: string
  reviewReason: string | null
  aiAnalysis: AiAnalysisSummary | null
  thumbnailUrl?: string | null
  photoUrls?: string[]
  mediaIds?: string[]
  source?: 'web' | 'android'
  submittedAt?: string
  statusChangedAt?: string
}

export interface ReviewQueueItem {
  id: string
  status: 'pending' | 'claimed'
  /** Contributor display name only — never email, contributor ID, or per-person history. */
  contributorName: string
  submittedAt: string
  observedOn: string
  observedAt?: string
  taxon: TaxonSummary | null
  claimedName: string | null
  claimedScientificName?: string | null
  wildlifeCategory?: TaxonCategory
  exactLocation?: ExactLocation
  locationAccuracyM?: number | null
  thumbnailUrl?: string | null
  isSensitive: boolean
  /** True when the signed-in Reviewer/Administrator submitted this Observation (prevents self-claim). */
  isOwn?: boolean
  isClaimed?: boolean
  claimedByMe: boolean
  claimedByDisplayName?: string | null
}

export type ReviewHistoryAction =
  | 'claim'
  | 'unclaim'
  | 'approve'
  | 'request_changes'
  | 'reject'
  | 'set_sensitivity'
  | (string & {})

export interface ReviewHistoryEvent {
  action: ReviewHistoryAction
  reason: string | null
  corrections: Record<string, unknown> | null
  previousStatus: ObservationStatus | null
  newStatus: ObservationStatus | null
  byMe: boolean
  createdAt: string
}

export interface ReviewObservationDetail {
  id: string
  status: ObservationStatus
  taxon: TaxonSummary | null
  claimedName: string | null
  claimedScientificName: string | null
  wildlifeCategory: TaxonCategory
  observedOn: string
  observedAt?: string
  submittedAt: string
  statusChangedAt: string | null
  exactLocation: ExactLocation
  locationAccuracyM: number | null
  isSensitive: boolean
  /** Contributor display name only — never email, contributor ID, or per-person history. */
  contributorName: string
  isClaimed: boolean
  claimedByMe: boolean
  isOwn: boolean
  thumbnailUrl: string | null
  description: string | null
  habitatNotes: string | null
  behaviorNotes: string | null
  photoUrls: string[]
  aiAnalysis: AiAnalysisSummary | null
  reviewHistory: ReviewHistoryEvent[]
}

export interface ReviewActionResponse {
  id: string
  status: ObservationStatus
}

export interface ReviewClaimMutationResponse {
  id?: string
  status: 'pending' | 'claimed'
  claimedByMe?: boolean
  claimedByDisplayName?: string | null
}

export interface UpdateSensitivityRequest {
  isSensitive: boolean
}

export interface UpdateSensitivityResponse {
  id: string
  status: ObservationStatus
  isSensitive: boolean
}

export interface ApproveObservationRequest {
  taxonId?: string
}

export interface RequestChangesRequest {
  reason: string
  taxonId?: string
}

export interface RejectObservationRequest {
  reason: string
}

export type ThresholdedCount = number | '<5'

export interface ReportSummary {
  dateFrom: string
  dateTo: string
  totalContributors: ThresholdedCount
  /** Optional server-thresholded total; never inferred client-side from breakdown rows. */
  totalObservations?: ThresholdedCount
  byStatus: Record<ObservationStatus, ThresholdedCount>
  byCategory: Record<TaxonCategory, ThresholdedCount>
  byMonth: Array<{ month: string; count: ThresholdedCount }>
}

/** Flat row shape returned by `report_observation_counts` via `sentinel-api`. */
export interface ReportCountRow {
  dimension: 'status' | 'category' | 'month' | 'total'
  bucket: string
  observationCount: string | number
}

/**
 * Web domain view of the signed-in person. `consentRequired` is decided by
 * sentinel-api against the current `privacy_notice` row (ADR 0004); the web
 * never compares notice versions itself.
 */
export interface UserProfile {
  displayName: string
  role: UserRole
  attributionPreference: AttributionPreference
  consentRequired: boolean
  /** Version label of the Privacy Notice the person last accepted, for re-prompt copy. */
  consentNoticeVersion: string | null
  consentGivenAt: string | null
  licenseAcceptedAt: string | null
}

/** Wire shape of `GET /v1/me`, `PATCH /v1/me`, and `POST /v1/me/consent` (sentinel-api camelCase). */
export interface ApiUserProfile {
  displayName: string
  role: UserRole
  attributionPreference: AttributionPreference
  consentPolicyVersion: string | null
  consentRecordedAt: string | null
  consentCurrent: boolean
}

/** Wire body of `PATCH /v1/me` (at least one field required; unknown fields rejected). */
export interface UpdateProfileRequest {
  displayName?: string
  attributionPreference?: AttributionPreference
}

/** `GET /v1/privacy-notice/current`. */
export interface PrivacyNotice {
  uuid: string
  version: string
  effectiveDate: string
}

/** Wire body of `POST /v1/me/consent`. */
export interface RecordConsentRequest {
  privacyNoticeUuid: string
  displayName: string
  attributionPreference: AttributionPreference
  acceptPrivacyNotice: true
  acceptLicense: true
}

export interface HealthData {
  status: 'ok'
  service: string
}
