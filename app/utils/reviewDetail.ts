import type {
  ReviewHistoryEvent,
  ReviewObservationDetail,
  TaxonSummary,
  UserRole,
} from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { isReviewerOrAdmin } from '~/utils/reviewQueue'

export type ReviewDecisionAction = 'approve' | 'request_changes' | 'reject'

export const REVIEW_REASON_MAX_LENGTH = 1000

// Matches Unicode C0/C1 control characters and line/paragraph separators (Cc, Zl, Zp).
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\x00-\x1F\x7F-\x9F\u2028\u2029]/g

export function canDecideOnObservation(
  observation: Pick<ReviewObservationDetail, 'status' | 'claimedByMe' | 'isOwn'>,
  role: UserRole | null | undefined,
): boolean {
  if (!isReviewerOrAdmin(role)) return false
  if (observation.isOwn) return false
  return observation.status === 'claimed' && observation.claimedByMe
}

export function canToggleSensitivity(
  observation: Pick<ReviewObservationDetail, 'status' | 'isOwn'>,
  role: UserRole | null | undefined,
): boolean {
  if (!isReviewerOrAdmin(role)) return false
  if (observation.isOwn) return false
  return observation.status !== 'withdrawn'
}

export function shouldWarnSensitiveDefaultTaxon(
  selectedTaxon: TaxonSummary | null | undefined,
  isSensitive: boolean,
): boolean {
  return Boolean(selectedTaxon?.sensitiveByDefault && !isSensitive)
}

export function filterTaxaForReview(
  taxa: readonly TaxonSummary[],
  query: string,
): TaxonSummary[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return [...taxa]
  return taxa.filter((taxon) => {
    const common = taxon.commonName.toLowerCase()
    const scientific = (taxon.scientificName ?? '').toLowerCase()
    const category = taxon.category.toLowerCase()
    return (
      common.includes(normalized) ||
      scientific.includes(normalized) ||
      category.includes(normalized)
    )
  })
}

/**
 * Collapses line breaks to single spaces, strips remaining control characters,
 * and trims surrounding whitespace so `sentinel-api` accepts the reason cleanly.
 */
export function normalizeReviewReason(raw: string): string {
  return raw
    .replace(/[\r\n\u2028\u2029]+/g, ' ')
    .replace(CONTROL_CHAR_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export interface DecisionValidationInput {
  action: ReviewDecisionAction
  selectedTaxonId: string | null
  reason: string
}

export interface DecisionValidationResult {
  valid: boolean
  normalizedReason: string
  taxonError: string | null
  reasonError: string | null
}

export function validateDecisionForm(input: DecisionValidationInput): DecisionValidationResult {
  const normalizedReason = normalizeReviewReason(input.reason)
  let taxonError: string | null = null
  let reasonError: string | null = null

  if (input.action === 'approve' && !input.selectedTaxonId) {
    taxonError = 'Select a curated Taxon before approving this Observation.'
  }

  if (input.action === 'request_changes' || input.action === 'reject') {
    if (!normalizedReason) {
      reasonError =
        input.action === 'reject'
          ? 'Enter a reason explaining why this Observation is being rejected.'
          : 'Enter a reason explaining what the Contributor needs to revise.'
    } else if (normalizedReason.length > REVIEW_REASON_MAX_LENGTH) {
      reasonError = `Reason must be at most ${REVIEW_REASON_MAX_LENGTH} characters.`
    }
  }

  return {
    valid: taxonError === null && reasonError === null,
    normalizedReason,
    taxonError,
    reasonError,
  }
}

export interface ReviewMutationErrorFeedback {
  tone: 'warning' | 'danger'
  title: string
  message: string
  shouldReloadDetail: boolean
  requiresConsent: boolean
}

export function classifyReviewMutationError(
  error: unknown,
  fallbackTitle: string,
): ReviewMutationErrorFeedback {
  if (error instanceof ApiClientError) {
    if (error.opCode === 'CONSENT_REQUIRED') {
      return {
        tone: 'warning',
        title: 'Contributor Consent required',
        message:
          error.message ||
          'Accept the current Privacy Notice and CC BY-NC 4.0 license before taking review actions.',
        shouldReloadDetail: false,
        requiresConsent: true,
      }
    }

    if (error.opCode === 'CLAIM_REQUIRED') {
      return {
        tone: 'warning',
        title: 'Active Claim required',
        message:
          error.message ||
          'You no longer hold the Claim on this Observation. Reloading the latest review state.',
        shouldReloadDetail: true,
        requiresConsent: false,
      }
    }

    if (error.opCode === 'SELF_CLAIM_NOT_ALLOWED') {
      return {
        tone: 'warning',
        title: 'Own Observation cannot be reviewed',
        message: error.message || 'Reviewers cannot decide on or modify their own Observation.',
        shouldReloadDetail: false,
        requiresConsent: false,
      }
    }

    if (error.opCode === 'TAXON_REQUIRED') {
      return {
        tone: 'warning',
        title: 'Curated Taxon required',
        message:
          error.message || 'Link a curated Taxon before approving this Observation.',
        shouldReloadDetail: false,
        requiresConsent: false,
      }
    }

    if (error.opCode === 'REASON_REQUIRED') {
      return {
        tone: 'warning',
        title: 'Reason required',
        message: error.message || 'Provide a reason before submitting this decision.',
        shouldReloadDetail: false,
        requiresConsent: false,
      }
    }

    if (error.opCode === 'INVALID_STATUS_TRANSITION' || error.opCode === 'NOT_FOUND') {
      return {
        tone: 'warning',
        title: 'Observation status changed',
        message:
          error.message ||
          'This Observation changed status before your action completed. Reloading the latest state.',
        shouldReloadDetail: true,
        requiresConsent: false,
      }
    }

    return {
      tone: 'danger',
      title: fallbackTitle,
      message: error.message,
      shouldReloadDetail: false,
      requiresConsent: false,
    }
  }

  return {
    tone: 'danger',
    title: fallbackTitle,
    message: 'Something went wrong while saving your review action. Please try again.',
    shouldReloadDetail: false,
    requiresConsent: false,
  }
}

export interface FormattedReviewHistoryEvent {
  actionLabel: string
  actorLabel: 'You' | 'Another Reviewer'
  timestampLabel: string
  reason: string | null
}

const REVIEW_ACTION_LABELS: Record<string, string> = {
  claim: 'Claimed for review',
  unclaim: 'Released Claim',
  approve: 'Approved Observation',
  request_changes: 'Requested changes',
  reject: 'Rejected Observation',
  set_sensitivity: 'Updated Sensitive Record status',
}

export function formatReviewHistoryTimestamp(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Manila',
  }).format(parsed)
}

export function formatReviewHistoryEvent(
  event: ReviewHistoryEvent,
): FormattedReviewHistoryEvent {
  let actionLabel = REVIEW_ACTION_LABELS[event.action] ?? event.action
  if (
    event.action === 'set_sensitivity' &&
    event.corrections &&
    typeof event.corrections.isSensitive === 'boolean'
  ) {
    actionLabel = event.corrections.isSensitive
      ? 'Flagged as Sensitive Record'
      : 'Unflagged Sensitive Record'
  }

  return {
    actionLabel,
    actorLabel: event.byMe ? 'You' : 'Another Reviewer',
    timestampLabel: formatReviewHistoryTimestamp(event.createdAt),
    reason: event.reason,
  }
}

export function getReviewDecisionBannerMessage(
  action: ReviewDecisionAction,
  observationTitle: string,
): { title: string; message: string } {
  switch (action) {
    case 'approve':
      return {
        title: 'Observation approved',
        message: `${observationTitle} has been approved and published to Explore.`,
      }
    case 'request_changes':
      return {
        title: 'Changes requested',
        message: `${observationTitle} was returned to the Contributor with your requested changes.`,
      }
    case 'reject':
      return {
        title: 'Observation rejected',
        message: `${observationTitle} was rejected and scheduled for deletion after 90 days.`,
      }
  }
}
