import type {
  AiAnalysisSummary,
  ContributorObservation,
  ExactLocation,
  ObservationStatus,
  TaxonCategory,
  TaxonSummary,
  UpdateObservationRequest,
} from '~/types/api'
import { resolveEffectiveSensitivity, roundCoord } from '~/utils/observationSubmission'

export const AI_SUGGESTION_DISCLAIMER = 'AI-assisted suggestion — not verified' as const

export type ObservationStatusTone = 'planned' | 'neutral' | 'review' | 'active' | 'danger'

export interface ObservationStatusMeta {
  status: ObservationStatus
  label: string
  tone: ObservationStatusTone
  explanation: string
}

const STATUS_META_MAP: Record<ObservationStatus, ObservationStatusMeta> = {
  pending: {
    status: 'pending',
    label: 'Submitted',
    tone: 'neutral',
    explanation: 'Waiting in the Review Queue for a Reviewer to claim and verify it.',
  },
  claimed: {
    status: 'claimed',
    label: 'Under Review',
    tone: 'review',
    explanation: 'A Reviewer has claimed this observation and is checking taxonomy and location sensitivity.',
  },
  needs_changes: {
    status: 'needs_changes',
    label: 'Needs Changes',
    tone: 'planned',
    explanation: 'A Reviewer asked for changes. Edit it and it goes back into the queue.',
  },
  approved: {
    status: 'approved',
    label: 'Approved',
    tone: 'active',
    explanation: 'Verified by a Reviewer and published to the public Explore view.',
  },
  rejected: {
    status: 'rejected',
    label: 'Rejected',
    tone: 'danger',
    explanation: 'Not published to Explore. Rejected observations are deleted 90 days after the decision.',
  },
  withdrawn: {
    status: 'withdrawn',
    label: 'Withdrawn',
    tone: 'neutral',
    explanation: 'Removed from the Review Queue by you. Withdrawn observations are deleted after 90 days.',
  },
}

export type MyObservationStatusFilter = '' | ObservationStatus

export const MY_OBSERVATIONS_STATUS_FILTERS: ReadonlyArray<{
  value: MyObservationStatusFilter
  label: string
}> = [
  { value: '', label: 'All' },
  { value: 'needs_changes', label: 'Needs Changes' },
  { value: 'pending', label: 'Submitted' },
  { value: 'claimed', label: 'Under Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
]

export function getObservationStatusMeta(status: ObservationStatus): ObservationStatusMeta {
  return STATUS_META_MAP[status]
}

export function canEditObservation(observation: Pick<ContributorObservation, 'status'>): boolean {
  return observation.status === 'needs_changes'
}

export function canWithdrawObservation(
  observation: Pick<ContributorObservation, 'status' | 'isClaimed'>,
): boolean {
  if (observation.isClaimed) return false
  return observation.status === 'pending' || observation.status === 'needs_changes'
}

const TERMINAL_STATUSES: ReadonlySet<ObservationStatus> = new Set([
  'approved',
  'rejected',
  'withdrawn',
])

export function canRetryAiAnalysis(
  observation: Pick<ContributorObservation, 'status' | 'aiAnalysis'>,
): boolean {
  if (TERMINAL_STATUSES.has(observation.status)) return false
  return observation.aiAnalysis?.status === 'failed'
}

export interface NormalizedAiSuggestion {
  commonName: string
  scientificName: string | null
  confidenceLabel: string | null
  rationale: string | null
}

export function normalizeAiSuggestions(
  aiAnalysis: AiAnalysisSummary | null | undefined,
): NormalizedAiSuggestion[] {
  if (!aiAnalysis || aiAnalysis.status !== 'completed') return []

  if (Array.isArray(aiAnalysis.suggestions) && aiAnalysis.suggestions.length > 0) {
    return aiAnalysis.suggestions.slice(0, 3).map((item) => ({
      commonName: item.commonName,
      scientificName: item.scientificName ?? null,
      confidenceLabel: `${Math.round(Math.max(0, Math.min(1, item.confidence)) * 100)}% match`,
      rationale: item.rationale?.trim() || null,
    }))
  }

  if (aiAnalysis.suggestedTaxonName?.trim()) {
    return [
      {
        commonName: aiAnalysis.suggestedTaxonName.trim(),
        scientificName: null,
        confidenceLabel: aiAnalysis.confidenceLabel?.trim() || null,
        rationale: null,
      },
    ]
  }

  return []
}

export function formatExactLocation(
  location: ExactLocation,
  accuracyM?: number | null,
): string {
  const lat = location.latitude.toFixed(4)
  const lng = location.longitude.toFixed(4)
  if (typeof accuracyM === 'number' && Number.isFinite(accuracyM) && accuracyM > 0) {
    return `${lat}, ${lng} (±${Math.round(accuracyM)} m)`
  }
  return `${lat}, ${lng}`
}

export function getObservationCategory(observation: ContributorObservation): TaxonCategory {
  return observation.taxon?.category ?? observation.wildlifeCategory ?? 'other'
}

export function getObservationTitle(observation: ContributorObservation): string {
  if (observation.taxon?.commonName) return observation.taxon.commonName
  if (observation.claimedName?.trim()) return observation.claimedName.trim()
  const category = getObservationCategory(observation)
  return category === 'other' ? 'Unnamed observation' : `Unnamed ${category}`
}

export function sortContributorObservations(
  observations: readonly ContributorObservation[],
): ContributorObservation[] {
  return [...observations].sort((a, b) => {
    const dateDiff = b.observedOn.localeCompare(a.observedOn)
    if (dateDiff !== 0) return dateDiff
    const aTime = a.statusChangedAt ?? a.submittedAt ?? ''
    const bTime = b.statusChangedAt ?? b.submittedAt ?? ''
    return bTime.localeCompare(aTime)
  })
}

export function filterContributorObservations(
  observations: readonly ContributorObservation[],
  statusFilter: MyObservationStatusFilter,
): ContributorObservation[] {
  if (!statusFilter) return [...observations]
  return observations.filter((obs) => obs.status === statusFilter)
}

export function countObservationsByStatus(
  observations: readonly ContributorObservation[],
): Record<'all' | ObservationStatus, number> {
  const counts: Record<'all' | ObservationStatus, number> = {
    all: observations.length,
    pending: 0,
    claimed: 0,
    needs_changes: 0,
    approved: 0,
    rejected: 0,
    withdrawn: 0,
  }
  for (const obs of observations) {
    counts[obs.status] += 1
  }
  return counts
}

export interface EditObservationFormInput {
  selectedTaxon: TaxonSummary | null
  claimedName: string
  wildlifeCategory: TaxonCategory
  observedOn: string
  latitude: number
  longitude: number
  locationAccuracyM: number | null
  isSensitive: boolean
  fieldNotes: string
  mediaIds?: string[]
}

export function buildUpdateObservationPayload(
  input: EditObservationFormInput,
): UpdateObservationRequest {
  const effectiveCategory = input.selectedTaxon?.category ?? input.wildlifeCategory
  const { isSensitive: effectiveSensitive } = resolveEffectiveSensitivity(
    input.selectedTaxon,
    input.isSensitive,
  )
  const trimmedClaimed = input.claimedName.trim()

  return {
    taxonId: input.selectedTaxon ? input.selectedTaxon.id : null,
    claimedName: input.selectedTaxon ? null : trimmedClaimed || null,
    wildlifeCategory: effectiveCategory,
    observedOn: input.observedOn,
    exactLocation: {
      latitude: roundCoord(input.latitude),
      longitude: roundCoord(input.longitude),
    },
    locationAccuracyM: input.locationAccuracyM,
    isSensitive: effectiveSensitive,
    fieldNotes: input.fieldNotes.trim(),
    ...(input.mediaIds ? { mediaIds: [...input.mediaIds] } : {}),
  }
}
