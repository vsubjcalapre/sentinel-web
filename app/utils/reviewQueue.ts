import type { ReviewQueueItem, TaxonCategory, UserRole } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'

export type ReviewQueueBucket = 'waiting' | 'mine' | 'others'
export type ReviewQueueBucketFilter = '' | ReviewQueueBucket

export const REVIEW_QUEUE_BUCKET_FILTERS: ReadonlyArray<{
  value: ReviewQueueBucketFilter
  label: string
}> = [
  { value: '', label: 'All' },
  { value: 'waiting', label: 'Submitted' },
  { value: 'mine', label: 'Claimed by you' },
  { value: 'others', label: 'Claimed by others' },
]

export function isReviewerOrAdmin(role: UserRole | null | undefined): boolean {
  return role === 'reviewer' || role === 'administrator'
}

export function getReviewQueueBucket(
  item: Pick<ReviewQueueItem, 'status' | 'claimedByMe'>,
): ReviewQueueBucket {
  if (item.status === 'pending') return 'waiting'
  return item.claimedByMe ? 'mine' : 'others'
}

export function canClaimObservation(
  item: Pick<ReviewQueueItem, 'status' | 'isOwnObservation'>,
  role: UserRole | null | undefined,
): boolean {
  if (!isReviewerOrAdmin(role)) return false
  if (item.status !== 'pending') return false
  if (item.isOwnObservation) return false
  return true
}

export function canUnclaimObservation(
  item: Pick<ReviewQueueItem, 'status'>,
  role: UserRole | null | undefined,
): boolean {
  if (role !== 'administrator') return false
  return item.status === 'claimed'
}

export function canOpenReviewDetail(
  item: Pick<ReviewQueueItem, 'status' | 'claimedByMe'>,
): boolean {
  return item.status === 'claimed' && item.claimedByMe
}

export function getReviewItemCategory(
  item: Pick<ReviewQueueItem, 'taxon' | 'wildlifeCategory'>,
): TaxonCategory {
  return item.taxon?.category ?? item.wildlifeCategory ?? 'other'
}

export function getReviewItemTitle(
  item: Pick<ReviewQueueItem, 'taxon' | 'claimedName' | 'wildlifeCategory'>,
): string {
  if (item.taxon?.commonName) return item.taxon.commonName
  if (item.claimedName?.trim()) return item.claimedName.trim()
  const category = getReviewItemCategory(item)
  return category === 'other' ? 'Unnamed observation' : `Unnamed ${category}`
}

export interface ReviewStatusMeta {
  label: 'Submitted' | 'Under Review'
  tone: 'neutral' | 'review'
  holderLabel: string
}

export function getReviewStatusMeta(
  item: Pick<ReviewQueueItem, 'status' | 'claimedByMe' | 'claimedByDisplayName'>,
): ReviewStatusMeta {
  if (item.status === 'pending') {
    return {
      label: 'Submitted',
      tone: 'neutral',
      holderLabel: 'Unclaimed',
    }
  }

  if (item.claimedByMe) {
    return {
      label: 'Under Review',
      tone: 'review',
      holderLabel: 'Claimed by you',
    }
  }

  const holder = item.claimedByDisplayName?.trim()
  return {
    label: 'Under Review',
    tone: 'review',
    holderLabel: holder ? `Claimed by ${holder}` : 'Claimed by another Reviewer',
  }
}

/**
 * FIFO review triage: oldest submitted observations first (mirrors
 * `idx_observation_review_queue` on `submitted_at`).
 */
export function sortReviewQueue(items: readonly ReviewQueueItem[]): ReviewQueueItem[] {
  return [...items].sort((a, b) => {
    const timeDiff = a.submittedAt.localeCompare(b.submittedAt)
    if (timeDiff !== 0) return timeDiff
    return a.id.localeCompare(b.id)
  })
}

export interface ReviewQueueFilterOptions {
  bucket: ReviewQueueBucketFilter
  sensitiveOnly: boolean
}

export function filterReviewQueue(
  items: readonly ReviewQueueItem[],
  options: ReviewQueueFilterOptions,
): ReviewQueueItem[] {
  return items.filter((item) => {
    if (options.bucket && getReviewQueueBucket(item) !== options.bucket) {
      return false
    }
    if (options.sensitiveOnly && !item.isSensitive) {
      return false
    }
    return true
  })
}

export interface ReviewQueueCounts {
  all: number
  waiting: number
  mine: number
  others: number
  sensitive: number
}

export function countReviewQueueBuckets(items: readonly ReviewQueueItem[]): ReviewQueueCounts {
  const counts: ReviewQueueCounts = {
    all: items.length,
    waiting: 0,
    mine: 0,
    others: 0,
    sensitive: 0,
  }
  for (const item of items) {
    counts[getReviewQueueBucket(item)] += 1
    if (item.isSensitive) {
      counts.sensitive += 1
    }
  }
  return counts
}

export function formatSubmittedDate(isoDateTime: string): string {
  const parsed = new Date(isoDateTime)
  if (Number.isNaN(parsed.getTime())) return isoDateTime
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(parsed)
}

export interface ReviewActionErrorFeedback {
  tone: 'warning' | 'danger'
  title: string
  message: string
  shouldRefreshQueue: boolean
  markAsOwn: boolean
}

export function classifyClaimError(error: unknown): ReviewActionErrorFeedback {
  if (error instanceof ApiClientError) {
    if (error.opCode === 'ALREADY_CLAIMED') {
      return {
        tone: 'warning',
        title: 'Already claimed by another Reviewer',
        message: error.message || 'This observation was just claimed by another Reviewer. The queue has been refreshed.',
        shouldRefreshQueue: true,
        markAsOwn: false,
      }
    }

    if (error.opCode === 'SELF_CLAIM_NOT_ALLOWED') {
      return {
        tone: 'warning',
        title: 'Self-claim is not allowed',
        message: error.message || 'Reviewers cannot claim their own Observation.',
        shouldRefreshQueue: false,
        markAsOwn: true,
      }
    }

    if (error.opCode === 'INVALID_STATUS_TRANSITION' || error.opCode === 'NOT_FOUND') {
      return {
        tone: 'warning',
        title: 'Observation is no longer available to claim',
        message: error.message || 'This observation changed status before your claim completed. The queue has been refreshed.',
        shouldRefreshQueue: true,
        markAsOwn: false,
      }
    }

    if (error.opCode === 'FORBIDDEN') {
      return {
        tone: 'danger',
        title: 'Reviewer access required',
        message: error.message || 'Your account does not have permission to claim observations.',
        shouldRefreshQueue: false,
        markAsOwn: false,
      }
    }

    return {
      tone: 'danger',
      title: 'Could not claim observation',
      message: error.message,
      shouldRefreshQueue: false,
      markAsOwn: false,
    }
  }

  return {
    tone: 'danger',
    title: 'Could not claim observation',
    message: 'Unable to claim this observation right now. Please try again.',
    shouldRefreshQueue: false,
    markAsOwn: false,
  }
}

export function classifyUnclaimError(error: unknown): Omit<ReviewActionErrorFeedback, 'markAsOwn'> {
  if (error instanceof ApiClientError) {
    if (error.opCode === 'INVALID_STATUS_TRANSITION' || error.opCode === 'NOT_FOUND') {
      return {
        tone: 'warning',
        title: 'Claim state already changed',
        message: error.message || 'This observation is no longer claimed. The queue has been refreshed.',
        shouldRefreshQueue: true,
      }
    }

    if (error.opCode === 'FORBIDDEN') {
      return {
        tone: 'danger',
        title: 'Administrator access required',
        message: error.message || 'Only Administrators can unclaim a claimed observation.',
        shouldRefreshQueue: false,
      }
    }

    return {
      tone: 'danger',
      title: 'Could not release claim',
      message: error.message,
      shouldRefreshQueue: false,
    }
  }

  return {
    tone: 'danger',
    title: 'Could not release claim',
    message: 'Unable to release this claim right now. Please try again.',
    shouldRefreshQueue: false,
  }
}

export function parseBucketQuery(raw: unknown): ReviewQueueBucketFilter {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === 'waiting' || value === 'mine' || value === 'others') {
    return value
  }
  return ''
}
