import { describe, expect, it } from 'vitest'
import type { ReviewQueueItem } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { evaluateRouteAccess } from '~/utils/authGuard'
import { MOCK_REVIEW_QUEUE } from '~/utils/mockApi'
import {
  canClaimObservation,
  canOpenReviewDetail,
  canUnclaimObservation,
  classifyClaimError,
  classifyUnclaimError,
  countReviewQueueBuckets,
  filterReviewQueue,
  getReviewItemTitle,
  getReviewQueueBucket,
  getReviewStatusMeta,
  sortReviewQueue,
} from '~/utils/reviewQueue'

describe('reviewQueue utilities', () => {
  it('enforces Reviewer and Administrator role gating on /review routes without requiring Contributor Consent', () => {
    expect(
      evaluateRouteAccess({
        path: '/review',
        fullPath: '/review',
        isAuthenticated: false,
        role: null,
      }),
    ).toEqual({ action: 'redirect', to: '/sign-in?redirect=%2Freview' })

    expect(
      evaluateRouteAccess({
        path: '/review',
        fullPath: '/review',
        isAuthenticated: true,
        role: 'contributor',
      }),
    ).toEqual({ action: 'redirect', to: '/?notice=restricted' })

    expect(
      evaluateRouteAccess({
        path: '/review',
        fullPath: '/review',
        isAuthenticated: true,
        role: 'reviewer',
        needsConsent: true,
      }),
    ).toEqual({ action: 'allow' })

    expect(
      evaluateRouteAccess({
        path: '/review/obs-review-001',
        fullPath: '/review/obs-review-001',
        isAuthenticated: true,
        role: 'administrator',
        needsConsent: true,
      }),
    ).toEqual({ action: 'allow' })
  })

  it('prevents self-claim and restricts Unclaim strictly to Administrators', () => {
    const unclaimedOther: Pick<ReviewQueueItem, 'status' | 'isOwnObservation'> = {
      status: 'pending',
      isOwnObservation: false,
    }
    const unclaimedOwn: Pick<ReviewQueueItem, 'status' | 'isOwnObservation'> = {
      status: 'pending',
      isOwnObservation: true,
    }
    const claimedItem: Pick<ReviewQueueItem, 'status' | 'isOwnObservation'> = {
      status: 'claimed',
      isOwnObservation: false,
    }

    expect(canClaimObservation(unclaimedOther, 'contributor')).toBe(false)
    expect(canClaimObservation(unclaimedOther, 'reviewer')).toBe(true)
    expect(canClaimObservation(unclaimedOther, 'administrator')).toBe(true)

    expect(canClaimObservation(unclaimedOwn, 'reviewer')).toBe(false)
    expect(canClaimObservation(unclaimedOwn, 'administrator')).toBe(false)
    expect(canClaimObservation(claimedItem, 'reviewer')).toBe(false)

    expect(canUnclaimObservation(claimedItem, 'contributor')).toBe(false)
    expect(canUnclaimObservation(claimedItem, 'reviewer')).toBe(false)
    expect(canUnclaimObservation(claimedItem, 'administrator')).toBe(true)
    expect(canUnclaimObservation(unclaimedOther, 'administrator')).toBe(false)

    expect(canOpenReviewDetail({ status: 'claimed', claimedByMe: true })).toBe(true)
    expect(canOpenReviewDetail({ status: 'claimed', claimedByMe: false })).toBe(false)
    expect(canOpenReviewDetail({ status: 'pending', claimedByMe: false })).toBe(false)
  })

  it('sorts oldest-first (FIFO) and groups/filters by bucket and Sensitive Record flag', () => {
    const sorted = sortReviewQueue(MOCK_REVIEW_QUEUE)
    expect(sorted.map((item) => item.id)).toEqual([
      'obs-review-004',
      'obs-review-005',
      'obs-review-001',
      'obs-review-002',
      'obs-review-003',
    ])

    const counts = countReviewQueueBuckets(sorted)
    expect(counts).toEqual({
      all: 5,
      waiting: 3,
      mine: 1,
      others: 1,
      sensitive: 2,
    })

    expect(
      filterReviewQueue(sorted, { bucket: 'waiting', sensitiveOnly: true }).map((i) => i.id),
    ).toEqual(['obs-review-001'])

    expect(
      filterReviewQueue(sorted, { bucket: 'others', sensitiveOnly: false }).map((i) => i.id),
    ).toEqual(['obs-review-005'])

    expect(getReviewQueueBucket(sorted[0]!)).toBe('mine')
    expect(getReviewQueueBucket(sorted[1]!)).toBe('others')
    expect(getReviewQueueBucket(sorted[2]!)).toBe('waiting')
  })

  it('derives display titles and GLOSSARY status metadata accurately', () => {
    const claimedNameItem = MOCK_REVIEW_QUEUE.find((i) => i.id === 'obs-review-002')!
    expect(getReviewItemTitle(claimedNameItem)).toBe('Unnamed frog')

    const hornbill = MOCK_REVIEW_QUEUE.find((i) => i.id === 'obs-review-001')!
    expect(getReviewItemTitle(hornbill)).toBe('Rufous Hornbill')
    expect(getReviewStatusMeta(hornbill)).toEqual({
      label: 'Submitted',
      tone: 'neutral',
      holderLabel: 'Unclaimed',
    })

    const claimedByOther = MOCK_REVIEW_QUEUE.find((i) => i.id === 'obs-review-005')!
    expect(getReviewStatusMeta(claimedByOther)).toEqual({
      label: 'Under Review',
      tone: 'review',
      holderLabel: 'Claimed by Lina Cruz',
    })
  })

  it('classifies concurrent-claim conflicts, self-claim blocks, and unclaim errors cleanly', () => {
    const conflict = classifyClaimError(
      new ApiClientError({
        status: 409,
        opCode: 'ALREADY_CLAIMED',
        message: 'This Observation is already claimed by another Reviewer.',
      }),
    )
    expect(conflict.tone).toBe('warning')
    expect(conflict.shouldRefreshQueue).toBe(true)
    expect(conflict.markAsOwn).toBe(false)

    const selfClaim = classifyClaimError(
      new ApiClientError({
        status: 403,
        opCode: 'SELF_CLAIM_NOT_ALLOWED',
        message: 'Reviewers cannot claim their own Observation.',
      }),
    )
    expect(selfClaim.tone).toBe('warning')
    expect(selfClaim.shouldRefreshQueue).toBe(false)
    expect(selfClaim.markAsOwn).toBe(true)

    const unclaimForbidden = classifyUnclaimError(
      new ApiClientError({
        status: 403,
        opCode: 'FORBIDDEN',
        message: 'This action is not allowed.',
      }),
    )
    expect(unclaimForbidden.tone).toBe('danger')
    expect(unclaimForbidden.shouldRefreshQueue).toBe(false)
  })
})
