import { describe, expect, it } from 'vitest'
import type { ContributorObservation, ObservationStatus } from '~/types/api'
import {
  AI_SUGGESTION_DISCLAIMER,
  MY_OBSERVATIONS_STATUS_FILTERS,
  buildUpdateObservationPayload,
  canEditObservation,
  canRetryAiAnalysis,
  canWithdrawObservation,
  countObservationsByStatus,
  filterContributorObservations,
  formatExactLocation,
  getObservationStatusMeta,
  getObservationTitle,
  normalizeAiSuggestions,
  sortContributorObservations,
} from '~/utils/myObservations'
import { MOCK_TAXA } from '~/utils/mockApi'

function makeObservation(overrides: Partial<ContributorObservation> = {}): ContributorObservation {
  return {
    id: 'obs-test-1',
    status: 'pending',
    taxon: null,
    claimedName: 'Forest bird',
    wildlifeCategory: 'bird',
    observedOn: '2026-12-05',
    exactLocation: { latitude: 10.74612, longitude: 124.79844 },
    locationAccuracyM: 12,
    isSensitive: false,
    isClaimed: false,
    fieldNotes: 'Perching near creek edge.',
    reviewReason: null,
    aiAnalysis: null,
    submittedAt: '2026-12-05T08:00:00Z',
    statusChangedAt: '2026-12-05T08:00:00Z',
    ...overrides,
  }
}

describe('myObservations domain helpers', () => {
  it('maps wire ObservationStatus values to canonical BioMap Leyte UI labels', () => {
    const expected: Record<ObservationStatus, string> = {
      pending: 'Submitted',
      claimed: 'Under Review',
      needs_changes: 'Needs Changes',
      approved: 'Approved',
      rejected: 'Rejected',
      withdrawn: 'Withdrawn',
    }

    for (const [status, label] of Object.entries(expected) as Array<[ObservationStatus, string]>) {
      const meta = getObservationStatusMeta(status)
      expect(meta.label).toBe(label)
      expect(meta.explanation.length).toBeGreaterThan(10)
    }

    expect(MY_OBSERVATIONS_STATUS_FILTERS.map((item) => item.value)).toEqual([
      '',
      'needs_changes',
      'pending',
      'claimed',
      'approved',
      'rejected',
      'withdrawn',
    ])
  })

  it('enforces edit gating strictly to Needs Changes', () => {
    expect(canEditObservation(makeObservation({ status: 'needs_changes' }))).toBe(true)
    expect(canEditObservation(makeObservation({ status: 'pending' }))).toBe(false)
    expect(canEditObservation(makeObservation({ status: 'claimed', isClaimed: true }))).toBe(false)
    expect(canEditObservation(makeObservation({ status: 'approved' }))).toBe(false)
    expect(canEditObservation(makeObservation({ status: 'rejected' }))).toBe(false)
    expect(canEditObservation(makeObservation({ status: 'withdrawn' }))).toBe(false)
  })

  it('enforces withdraw gating to unclaimed Submitted or Needs Changes observations only', () => {
    expect(canWithdrawObservation(makeObservation({ status: 'pending', isClaimed: false }))).toBe(true)
    expect(canWithdrawObservation(makeObservation({ status: 'needs_changes', isClaimed: false }))).toBe(true)

    expect(canWithdrawObservation(makeObservation({ status: 'pending', isClaimed: true }))).toBe(false)
    expect(canWithdrawObservation(makeObservation({ status: 'claimed', isClaimed: true }))).toBe(false)
    expect(canWithdrawObservation(makeObservation({ status: 'claimed', isClaimed: false }))).toBe(false)
    expect(canWithdrawObservation(makeObservation({ status: 'approved', isClaimed: false }))).toBe(false)
    expect(canWithdrawObservation(makeObservation({ status: 'rejected', isClaimed: false }))).toBe(false)
    expect(canWithdrawObservation(makeObservation({ status: 'withdrawn', isClaimed: false }))).toBe(false)
  })

  it('enforces AI retry gating to failed AI Analysis on non-terminal statuses only', () => {
    const failedAi = {
      status: 'failed' as const,
      disclaimer: AI_SUGGESTION_DISCLAIMER,
      suggestions: [],
    }
    const completedAi = {
      status: 'completed' as const,
      disclaimer: AI_SUGGESTION_DISCLAIMER,
      suggestions: [],
    }

    expect(canRetryAiAnalysis(makeObservation({ status: 'pending', aiAnalysis: failedAi }))).toBe(true)
    expect(canRetryAiAnalysis(makeObservation({ status: 'claimed', isClaimed: true, aiAnalysis: failedAi }))).toBe(true)
    expect(canRetryAiAnalysis(makeObservation({ status: 'needs_changes', aiAnalysis: failedAi }))).toBe(true)

    expect(canRetryAiAnalysis(makeObservation({ status: 'approved', aiAnalysis: failedAi }))).toBe(false)
    expect(canRetryAiAnalysis(makeObservation({ status: 'rejected', aiAnalysis: failedAi }))).toBe(false)
    expect(canRetryAiAnalysis(makeObservation({ status: 'withdrawn', aiAnalysis: failedAi }))).toBe(false)

    expect(canRetryAiAnalysis(makeObservation({ status: 'pending', aiAnalysis: completedAi }))).toBe(false)
    expect(canRetryAiAnalysis(makeObservation({ status: 'pending', aiAnalysis: null }))).toBe(false)
  })

  it('normalizes both full suggestions[] and legacy suggestedTaxonName shapes with the required disclaimer', () => {
    expect(AI_SUGGESTION_DISCLAIMER).toBe('AI-assisted suggestion — not verified')

    const rich = normalizeAiSuggestions({
      status: 'completed',
      disclaimer: AI_SUGGESTION_DISCLAIMER,
      suggestions: [
        {
          commonName: 'Rufous Hornbill',
          scientificName: 'Buceros hydrocorax',
          confidence: 0.874,
          rationale: 'Large rufous head and heavy bill.',
        },
        {
          commonName: 'Visayan Tarictic Hornbill',
          scientificName: 'Penelopides panini',
          confidence: 0.34,
          rationale: 'Smaller canopy hornbill.',
        },
      ],
    })
    expect(rich).toHaveLength(2)
    expect(rich[0]).toEqual({
      commonName: 'Rufous Hornbill',
      scientificName: 'Buceros hydrocorax',
      confidenceLabel: '87% match',
      rationale: 'Large rufous head and heavy bill.',
    })

    const legacy = normalizeAiSuggestions({
      status: 'completed',
      suggestedTaxonName: 'Todiramphus chloris',
      confidenceLabel: 'Moderate',
      disclaimer: AI_SUGGESTION_DISCLAIMER,
    })
    expect(legacy).toEqual([
      {
        commonName: 'Todiramphus chloris',
        scientificName: null,
        confidenceLabel: 'Moderate',
        rationale: null,
      },
    ])
  })

  it('formats Exact Location coordinates and optional accuracy cleanly', () => {
    expect(formatExactLocation({ latitude: 10.74612, longitude: 124.79844 }, 12)).toBe(
      '10.7461, 124.7984 (±12 m)',
    )
    expect(formatExactLocation({ latitude: 10.74612, longitude: 124.79844 }, null)).toBe(
      '10.7461, 124.7984',
    )
  })

  it('sorts newest-first, filters by status, counts statuses, and resolves display titles', () => {
    const a = makeObservation({ id: 'a', status: 'pending', observedOn: '2026-12-01', taxon: MOCK_TAXA[0]!, claimedName: null })
    const b = makeObservation({ id: 'b', status: 'needs_changes', observedOn: '2026-12-05', taxon: null, claimedName: 'Hornbill' })
    const c = makeObservation({ id: 'c', status: 'approved', observedOn: '2026-12-03', taxon: null, claimedName: null, wildlifeCategory: 'amphibian' })

    expect(getObservationTitle(a)).toBe('Philippine Tarsier')
    expect(getObservationTitle(b)).toBe('Hornbill')
    expect(getObservationTitle(c)).toBe('Unnamed amphibian')

    const sorted = sortContributorObservations([a, b, c])
    expect(sorted.map((o) => o.id)).toEqual(['b', 'c', 'a'])

    expect(filterContributorObservations(sorted, '').map((o) => o.id)).toEqual(['b', 'c', 'a'])
    expect(filterContributorObservations(sorted, 'needs_changes').map((o) => o.id)).toEqual(['b'])

    const counts = countObservationsByStatus(sorted)
    expect(counts.all).toBe(3)
    expect(counts.needs_changes).toBe(1)
    expect(counts.pending).toBe(1)
    expect(counts.approved).toBe(1)
    expect(counts.rejected).toBe(0)
  })

  it('builds PATCH update payload enforcing Taxon vs Claimed Name exclusivity and taxon sensitivity', () => {
    const withSensitiveTaxon = buildUpdateObservationPayload({
      selectedTaxon: MOCK_TAXA[0]!,
      claimedName: 'Ignored guess',
      wildlifeCategory: 'bird',
      observedOn: '2026-12-05',
      latitude: 10.746123,
      longitude: 124.798456,
      locationAccuracyM: 15,
      isSensitive: false,
      fieldNotes: '  Added head and bill photo.  ',
      mediaIds: ['media-1', 'media-2'],
    })

    expect(withSensitiveTaxon).toEqual({
      taxonId: 'taxon-tarsier',
      claimedName: null,
      wildlifeCategory: 'mammal',
      observedOn: '2026-12-05',
      exactLocation: { latitude: 10.746123, longitude: 124.798456 },
      locationAccuracyM: 15,
      isSensitive: true,
      fieldNotes: 'Added head and bill photo.',
      mediaIds: ['media-1', 'media-2'],
    })
  })
})
