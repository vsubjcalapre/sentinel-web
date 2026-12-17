import { describe, expect, it } from 'vitest'
import type { ReviewObservationDetail, TaxonSummary } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import {
  REVIEW_REASON_MAX_LENGTH,
  canDecideOnObservation,
  canToggleSensitivity,
  classifyReviewMutationError,
  filterTaxaForReview,
  formatReviewHistoryEvent,
  getReviewDecisionBannerMessage,
  normalizeReviewReason,
  shouldWarnSensitiveDefaultTaxon,
  validateDecisionForm,
} from '~/utils/reviewDetail'

const SAMPLE_TAXA: readonly TaxonSummary[] = [
  {
    id: 'taxon-tarsier',
    commonName: 'Philippine Tarsier',
    scientificName: 'Carlito syrichta',
    category: 'mammal',
    sensitiveByDefault: true,
  },
  {
    id: 'taxon-lemur',
    commonName: 'Philippine Flying Lemur',
    scientificName: 'Cynocephalus volans',
    category: 'mammal',
    sensitiveByDefault: false,
  },
  {
    id: 'taxon-frog',
    commonName: 'Leyte Wart Frog',
    scientificName: 'Limnonectes leytensis',
    category: 'amphibian',
    sensitiveByDefault: false,
  },
]

function makeObservation(
  overrides: Partial<ReviewObservationDetail> = {},
): ReviewObservationDetail {
  return {
    id: 'obs-1',
    status: 'claimed',
    taxon: SAMPLE_TAXA[1]!,
    claimedName: null,
    claimedScientificName: null,
    wildlifeCategory: 'mammal',
    observedOn: '2026-12-01',
    submittedAt: '2026-12-02T04:15:00Z',
    statusChangedAt: '2026-12-02T05:00:00Z',
    exactLocation: { latitude: 10.75, longitude: 124.81 },
    locationAccuracyM: 12,
    isSensitive: false,
    contributorName: 'Jun P.',
    isClaimed: true,
    claimedByMe: true,
    isOwn: false,
    thumbnailUrl: null,
    description: 'Near dusk.',
    habitatNotes: null,
    behaviorNotes: null,
    photoUrls: [],
    aiAnalysis: null,
    reviewHistory: [],
    ...overrides,
  }
}

describe('reviewDetail utilities', () => {
  it('enforces claim-holder and non-own rules for decisions, and allows sensitivity toggling on any non-own non-withdrawn Observation', () => {
    const claimedByMe = makeObservation()
    const unclaimed = makeObservation({ status: 'pending', isClaimed: false, claimedByMe: false })
    const claimedByOther = makeObservation({ claimedByMe: false })
    const ownClaimed = makeObservation({ isOwn: true })
    const approved = makeObservation({ status: 'approved', isClaimed: false, claimedByMe: false })
    const withdrawn = makeObservation({ status: 'withdrawn', isClaimed: false, claimedByMe: false })

    expect(canDecideOnObservation(claimedByMe, 'reviewer')).toBe(true)
    expect(canDecideOnObservation(claimedByMe, 'administrator')).toBe(true)
    expect(canDecideOnObservation(claimedByMe, 'contributor')).toBe(false)
    expect(canDecideOnObservation(unclaimed, 'reviewer')).toBe(false)
    expect(canDecideOnObservation(unclaimed, 'administrator')).toBe(false)
    expect(canDecideOnObservation(claimedByOther, 'administrator')).toBe(false)
    expect(canDecideOnObservation(ownClaimed, 'reviewer')).toBe(false)
    expect(canDecideOnObservation(approved, 'reviewer')).toBe(false)

    expect(canToggleSensitivity(claimedByMe, 'reviewer')).toBe(true)
    expect(canToggleSensitivity(unclaimed, 'reviewer')).toBe(true)
    expect(canToggleSensitivity(approved, 'administrator')).toBe(true)
    expect(canToggleSensitivity(ownClaimed, 'reviewer')).toBe(false)
    expect(canToggleSensitivity(withdrawn, 'administrator')).toBe(false)
    expect(canToggleSensitivity(claimedByMe, 'contributor')).toBe(false)
  })

  it('filters curated Taxa by common name, scientific name, or category and flags sensitiveByDefault warnings', () => {
    expect(filterTaxaForReview(SAMPLE_TAXA, '')).toHaveLength(3)
    expect(filterTaxaForReview(SAMPLE_TAXA, 'carlito').map((t) => t.id)).toEqual(['taxon-tarsier'])
    expect(filterTaxaForReview(SAMPLE_TAXA, 'amphibian').map((t) => t.id)).toEqual(['taxon-frog'])
    expect(filterTaxaForReview(SAMPLE_TAXA, 'Flying').map((t) => t.id)).toEqual(['taxon-lemur'])

    expect(shouldWarnSensitiveDefaultTaxon(SAMPLE_TAXA[0], false)).toBe(true)
    expect(shouldWarnSensitiveDefaultTaxon(SAMPLE_TAXA[0], true)).toBe(false)
    expect(shouldWarnSensitiveDefaultTaxon(SAMPLE_TAXA[1], false)).toBe(false)
    expect(shouldWarnSensitiveDefaultTaxon(null, false)).toBe(false)
  })

  it('normalizes multi-line reasons and validates Approve, Request Changes, and Reject forms', () => {
    expect(normalizeReviewReason('Line one\n\nLine two\t\x07  end')).toBe('Line one Line two end')

    expect(
      validateDecisionForm({ action: 'approve', selectedTaxonId: null, reason: '' }),
    ).toMatchObject({
      valid: false,
      taxonError: 'Select a curated Taxon before approving this Observation.',
      reasonError: null,
    })

    expect(
      validateDecisionForm({ action: 'approve', selectedTaxonId: 'taxon-lemur', reason: '' }),
    ).toMatchObject({ valid: true, taxonError: null, reasonError: null })

    expect(
      validateDecisionForm({ action: 'request_changes', selectedTaxonId: null, reason: '   ' }),
    ).toMatchObject({
      valid: false,
      taxonError: null,
    })
    expect(
      validateDecisionForm({
        action: 'request_changes',
        selectedTaxonId: null,
        reason: 'Please add a clearer wing photo.\nInclude canopy height.',
      }),
    ).toEqual({
      valid: true,
      normalizedReason: 'Please add a clearer wing photo. Include canopy height.',
      taxonError: null,
      reasonError: null,
    })

    expect(
      validateDecisionForm({
        action: 'reject',
        selectedTaxonId: null,
        reason: 'x'.repeat(REVIEW_REASON_MAX_LENGTH + 1),
      }),
    ).toMatchObject({
      valid: false,
      reasonError: `Reason must be at most ${REVIEW_REASON_MAX_LENGTH} characters.`,
    })
  })

  it('classifies API errors and formats privacy-preserving review history and confirmation banners', () => {
    const consentErr = new ApiClientError({
      status: 403,
      opCode: 'CONSENT_REQUIRED',
      message: 'Consent needed.',
    })
    expect(classifyReviewMutationError(consentErr, 'Failed')).toMatchObject({
      requiresConsent: true,
      shouldReloadDetail: false,
    })

    const claimErr = new ApiClientError({
      status: 409,
      opCode: 'CLAIM_REQUIRED',
      message: 'Claim required.',
    })
    expect(classifyReviewMutationError(claimErr, 'Failed')).toMatchObject({
      shouldReloadDetail: true,
      requiresConsent: false,
    })

    expect(
      formatReviewHistoryEvent({
        action: 'set_sensitivity',
        reason: null,
        corrections: { isSensitive: true },
        previousStatus: 'claimed',
        newStatus: 'claimed',
        byMe: false,
        createdAt: '2026-12-02T09:00:00Z',
      }),
    ).toMatchObject({
      actionLabel: 'Flagged as Sensitive Record',
      actorLabel: 'Another Reviewer',
      reason: null,
    })

    expect(getReviewDecisionBannerMessage('approve', 'Philippine Flying Lemur').title).toBe(
      'Observation approved',
    )
    expect(getReviewDecisionBannerMessage('reject', 'Unnamed frog').message).toContain('90 days')
  })
})
