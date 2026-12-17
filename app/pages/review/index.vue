<script setup lang="ts">
import UnclaimConfirmModal from '~/components/review/UnclaimConfirmModal.vue'
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import type { ReviewClaimMutationResponse, ReviewQueueItem } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { formatObservationDate, getCategoryLabel } from '~/utils/explore'
import {
  REVIEW_QUEUE_BUCKET_FILTERS,
  canClaimObservation,
  canOpenReviewDetail,
  canUnclaimObservation,
  classifyClaimError,
  classifyUnclaimError,
  countReviewQueueBuckets,
  filterReviewQueue,
  formatSubmittedDate,
  getReviewItemCategory,
  getReviewItemTitle,
  getReviewQueueBucket,
  getReviewStatusMeta,
  parseBucketQuery,
  sortReviewQueue,
  type ReviewQueueBucket,
  type ReviewQueueBucketFilter,
} from '~/utils/reviewQueue'
import { getReviewDecisionBannerMessage, type ReviewDecisionAction } from '~/utils/reviewDetail'
import { getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

definePageMeta({
  layout: 'workspace',
  requiredRoles: ['reviewer', 'administrator'],
})

useHead({
  title: 'Review Queue',
})

const route = useRoute()
const router = useRouter()
const api = useApiClient()
const auth = useAuthSession()

const queueItems = ref<ReviewQueueItem[]>([])
const isLoading = ref(false)
const loadError = ref<string | null>(null)
const actionBanner = ref<{
  tone: 'info' | 'warning' | 'danger'
  title: string
  message: string
} | null>(null)

const bucketFilter = ref<ReviewQueueBucketFilter>(parseBucketQuery(route.query.bucket))
const sensitiveOnly = ref<boolean>(route.query.sensitive === '1')
const selectedId = ref<string | null>(
  typeof route.query.id === 'string' && route.query.id.trim() ? route.query.id.trim() : null,
)

const claimingIds = ref<Record<string, boolean>>({})
const unclaimTarget = ref<ReviewQueueItem | null>(null)
const isUnclaiming = ref(false)
const unclaimError = ref<string | null>(null)

const currentRole = computed(() => auth.role.value)
const isAdministrator = computed(() => currentRole.value === 'administrator')

const sortedItems = computed(() => sortReviewQueue(queueItems.value))
const counts = computed(() => countReviewQueueBuckets(sortedItems.value))
const filteredItems = computed(() =>
  filterReviewQueue(sortedItems.value, {
    bucket: bucketFilter.value,
    sensitiveOnly: sensitiveOnly.value,
  }),
)

const queueGroups = computed<
  Array<{ bucket: ReviewQueueBucket; label: string; items: ReviewQueueItem[] }>
>(() => {
  const waiting = filteredItems.value.filter((item) => getReviewQueueBucket(item) === 'waiting')
  const mine = filteredItems.value.filter((item) => getReviewQueueBucket(item) === 'mine')
  const others = filteredItems.value.filter((item) => getReviewQueueBucket(item) === 'others')

  return [
    { bucket: 'waiting' as const, label: 'Submitted', items: waiting },
    { bucket: 'mine' as const, label: 'Claimed by you', items: mine },
    { bucket: 'others' as const, label: 'Claimed by others', items: others },
  ].filter((group) => group.items.length > 0)
})

const selectedItem = computed<ReviewQueueItem | null>(() => {
  if (filteredItems.value.length === 0) return null
  if (selectedId.value) {
    const match = filteredItems.value.find((item) => item.id === selectedId.value)
    if (match) return match
  }
  return filteredItems.value[0] ?? null
})

const selectedStatusMeta = computed(() =>
  selectedItem.value ? getReviewStatusMeta(selectedItem.value) : null,
)

const isSelectedClaiming = computed(() =>
  selectedItem.value ? Boolean(claimingIds.value[selectedItem.value.id]) : false,
)

function getBucketCount(value: ReviewQueueBucketFilter): number {
  return value === '' ? counts.value.all : counts.value[value]
}

function getThumbToneClass(item: ReviewQueueItem): string {
  return `bm-review-thumb--${getReviewItemCategory(item)}`
}

function getStatusPillClass(item: ReviewQueueItem): string {
  const tone = getReviewStatusMeta(item).tone
  return `bm-review-pill bm-review-pill--${tone}`
}

function isRowClaiming(id: string): boolean {
  return Boolean(claimingIds.value[id])
}

async function syncStateToUrl() {
  const nextQuery: Record<string, string> = {}
  if (selectedId.value) nextQuery.id = selectedId.value
  if (bucketFilter.value) nextQuery.bucket = bucketFilter.value
  if (sensitiveOnly.value) nextQuery.sensitive = '1'

  const currentId = typeof route.query.id === 'string' ? route.query.id : undefined
  const currentBucket = typeof route.query.bucket === 'string' ? route.query.bucket : undefined
  const currentSensitive =
    typeof route.query.sensitive === 'string' ? route.query.sensitive : undefined

  const hasTransientDecisionParams =
    route.query.decision !== undefined || route.query.title !== undefined

  if (
    !hasTransientDecisionParams &&
    currentId === nextQuery.id &&
    currentBucket === nextQuery.bucket &&
    currentSensitive === nextQuery.sensitive
  ) {
    return
  }

  await router.replace({ query: nextQuery })
}

async function loadQueue(options: { preserveBanner?: boolean } = {}) {
  isLoading.value = true
  loadError.value = null
  if (!options.preserveBanner) {
    actionBanner.value = null
  }

  try {
    const response = await api.get<ReviewQueueItem[]>('/v1/review/queue')
    queueItems.value = Array.isArray(response.data) ? response.data : []

    if (
      selectedId.value &&
      !queueItems.value.some((item) => item.id === selectedId.value)
    ) {
      selectedId.value = filteredItems.value[0]?.id ?? null
    } else if (!selectedId.value && filteredItems.value[0]) {
      selectedId.value = filteredItems.value[0].id
    }
  } catch (error) {
    loadError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Unable to load the Review Queue right now.'
  } finally {
    isLoading.value = false
  }
}

function selectObservation(item: ReviewQueueItem) {
  selectedId.value = item.id
  void syncStateToUrl()
}

function setBucketFilter(next: ReviewQueueBucketFilter) {
  bucketFilter.value = next
  if (selectedId.value && !filteredItems.value.some((item) => item.id === selectedId.value)) {
    selectedId.value = filteredItems.value[0]?.id ?? null
  }
  void syncStateToUrl()
}

function toggleSensitiveOnly() {
  sensitiveOnly.value = !sensitiveOnly.value
  if (selectedId.value && !filteredItems.value.some((item) => item.id === selectedId.value)) {
    selectedId.value = filteredItems.value[0]?.id ?? null
  }
  void syncStateToUrl()
}

function resetFilters() {
  bucketFilter.value = ''
  sensitiveOnly.value = false
  selectedId.value = sortedItems.value[0]?.id ?? null
  void syncStateToUrl()
}

function mergeClaimedItem(
  existing: ReviewQueueItem,
  payload: ReviewClaimMutationResponse | ReviewQueueItem | null | undefined,
): ReviewQueueItem {
  if (payload && 'contributorName' in payload && typeof payload.id === 'string') {
    return payload
  }
  return {
    ...existing,
    status: 'claimed',
    isClaimed: true,
    claimedByMe: payload?.claimedByMe ?? true,
    claimedByDisplayName:
      payload?.claimedByDisplayName ?? auth.user.value?.displayName ?? 'You',
  }
}

function mergeUnclaimedItem(
  existing: ReviewQueueItem,
  payload: ReviewClaimMutationResponse | ReviewQueueItem | null | undefined,
): ReviewQueueItem {
  if (payload && 'contributorName' in payload && typeof payload.id === 'string') {
    return payload
  }
  return {
    ...existing,
    status: 'pending',
    isClaimed: false,
    claimedByMe: false,
    claimedByDisplayName: null,
  }
}

async function claimObservation(item: ReviewQueueItem) {
  if (!canClaimObservation(item, currentRole.value) || isRowClaiming(item.id)) {
    return
  }

  claimingIds.value = { ...claimingIds.value, [item.id]: true }
  actionBanner.value = null

  try {
    const response = await api.post<ReviewClaimMutationResponse | ReviewQueueItem>(
      `/v1/review/observations/${encodeURIComponent(item.id)}/claim`,
    )
    const updated = mergeClaimedItem(item, response.data)
    queueItems.value = queueItems.value.map((entry) =>
      entry.id === item.id ? updated : entry,
    )
    selectedId.value = updated.id
    if (bucketFilter.value === 'waiting') {
      bucketFilter.value = ''
    }
    actionBanner.value = {
      tone: 'info',
      title: 'Observation claimed',
      message:
        response.feedback.message ||
        `${getReviewItemTitle(updated)} is now Under Review and locked to you.`,
    }
    void syncStateToUrl()
  } catch (error) {
    const classified = classifyClaimError(error)
    if (classified.markAsOwn) {
      queueItems.value = queueItems.value.map((entry) =>
        entry.id === item.id ? { ...entry, isOwn: true } : entry,
      )
    }
    actionBanner.value = {
      tone: classified.tone,
      title: classified.title,
      message: classified.message,
    }
    if (classified.shouldRefreshQueue) {
      await loadQueue({ preserveBanner: true })
    }
  } finally {
    const { [item.id]: _removed, ...rest } = claimingIds.value
    claimingIds.value = rest
  }
}

function openUnclaimModal(item: ReviewQueueItem) {
  if (!canUnclaimObservation(item, currentRole.value)) return
  unclaimTarget.value = item
  unclaimError.value = null
}

function closeUnclaimModal() {
  if (isUnclaiming.value) return
  unclaimTarget.value = null
  unclaimError.value = null
}

async function confirmUnclaim() {
  const target = unclaimTarget.value
  if (!target || isUnclaiming.value) return

  isUnclaiming.value = true
  unclaimError.value = null

  try {
    const response = await api.post<ReviewClaimMutationResponse | ReviewQueueItem>(
      `/v1/review/observations/${encodeURIComponent(target.id)}/unclaim`,
    )
    const updated = mergeUnclaimedItem(target, response.data)
    queueItems.value = queueItems.value.map((entry) =>
      entry.id === target.id ? updated : entry,
    )
    unclaimTarget.value = null
    selectedId.value = updated.id
    if (bucketFilter.value === 'mine' || bucketFilter.value === 'others') {
      bucketFilter.value = ''
    }
    actionBanner.value = {
      tone: 'info',
      title: 'Claim released',
      message:
        response.feedback.message ||
        `${getReviewItemTitle(updated)} returned to Submitted in the Review Queue.`,
    }
    void syncStateToUrl()
  } catch (error) {
    const classified = classifyUnclaimError(error)
    if (classified.shouldRefreshQueue) {
      unclaimTarget.value = null
      actionBanner.value = {
        tone: classified.tone,
        title: classified.title,
        message: classified.message,
      }
      await loadQueue({ preserveBanner: true })
    } else {
      unclaimError.value = classified.message
    }
  } finally {
    isUnclaiming.value = false
  }
}

function applyDecisionQueryBanner(): boolean {
  const rawDecision = Array.isArray(route.query.decision)
    ? route.query.decision[0]
    : route.query.decision
  if (
    rawDecision !== 'approve' &&
    rawDecision !== 'request_changes' &&
    rawDecision !== 'reject'
  ) {
    return false
  }
  const rawTitle = Array.isArray(route.query.title) ? route.query.title[0] : route.query.title
  const title = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : 'Observation'
  const copy = getReviewDecisionBannerMessage(rawDecision as ReviewDecisionAction, title)
  actionBanner.value = {
    tone: 'info',
    title: copy.title,
    message: copy.message,
  }
  void syncStateToUrl()
  return true
}

onMounted(() => {
  const hasDecisionBanner = applyDecisionQueryBanner()
  void loadQueue({ preserveBanner: hasDecisionBanner })
})
</script>

<template>
  <div class="bm-review-page" data-testid="review-queue-page">
    <header class="bm-review-header">
      <div class="bm-review-header__copy">
        <h1 class="bm-review-header__title">Review Queue</h1>
        <p class="bm-review-header__subtitle">
          Claim another Contributor’s observation to review it exclusively. You can’t claim your
          own.
        </p>
      </div>

      <div class="bm-review-header__actions">
        <UiButton
          variant="secondary"
          size="sm"
          :loading="isLoading"
          data-testid="refresh-queue-btn"
          @click="loadQueue()"
        >
          Refresh queue
        </UiButton>
      </div>
    </header>

    <div class="bm-review-toolbar" role="region" aria-label="Filter Review Queue">
      <div class="bm-review-filters" role="group" aria-label="Queue status">
        <button
          v-for="filter in REVIEW_QUEUE_BUCKET_FILTERS"
          :key="filter.value || 'all'"
          type="button"
          class="bm-review-chip"
          :class="{ 'is-active': bucketFilter === filter.value }"
          :aria-pressed="bucketFilter === filter.value"
          :data-testid="`bucket-filter-${filter.value || 'all'}`"
          @click="setBucketFilter(filter.value)"
        >
          <span>{{ filter.label }}</span>
          <span class="bm-review-chip__count">{{ getBucketCount(filter.value) }}</span>
        </button>
      </div>

      <button
        type="button"
        class="bm-review-chip bm-review-chip--sensitive"
        :class="{ 'is-active': sensitiveOnly }"
        :aria-pressed="sensitiveOnly"
        data-testid="sensitive-filter-toggle"
        @click="toggleSensitiveOnly"
      >
        <span>Sensitive Records only</span>
        <span class="bm-review-chip__count">{{ counts.sensitive }}</span>
      </button>
    </div>

    <UiCallout
      v-if="actionBanner"
      :tone="actionBanner.tone"
      :title="actionBanner.title"
      class="bm-review-banner"
      data-testid="review-action-banner"
    >
      <div class="bm-review-banner__row">
        <span>{{ actionBanner.message }}</span>
        <button
          type="button"
          class="bm-review-banner__dismiss"
          aria-label="Dismiss notice"
          @click="actionBanner = null"
        >
          Dismiss
        </button>
      </div>
    </UiCallout>

    <UiCallout
      v-if="loadError"
      tone="danger"
      title="Could not load the Review Queue"
      class="bm-review-banner"
      data-testid="review-load-error"
    >
      <div class="bm-review-banner__row">
        <span>{{ loadError }}</span>
        <UiButton variant="secondary" size="sm" @click="loadQueue()">Try again</UiButton>
      </div>
    </UiCallout>

    <div v-else-if="isLoading && queueItems.length === 0" class="bm-review-grid" data-testid="review-loading">
      <section class="bm-review-panel bm-review-list-panel" aria-label="Loading Review Queue">
        <div v-for="n in 4" :key="n" class="bm-review-skeleton-row" aria-hidden="true" />
      </section>
      <section class="bm-review-panel bm-review-detail-panel" aria-label="Loading observation summary">
        <div class="bm-review-skeleton-head" aria-hidden="true" />
        <div class="bm-review-skeleton-block" aria-hidden="true" />
      </section>
    </div>

    <section
      v-else-if="queueItems.length === 0"
      class="bm-review-panel bm-review-empty"
      data-testid="review-empty-state"
    >
      <h2 class="bm-review-empty__title">The Review Queue is clear</h2>
      <p class="bm-review-empty__copy">
        No submitted or claimed observations are waiting right now. New submissions appear here
        oldest-first for triage.
      </p>
      <UiButton variant="secondary" @click="loadQueue()">Check again</UiButton>
    </section>

    <section
      v-else-if="filteredItems.length === 0"
      class="bm-review-panel bm-review-empty"
      data-testid="review-filtered-empty"
    >
      <h2 class="bm-review-empty__title">No observations match this filter</h2>
      <p class="bm-review-empty__copy">
        Clear your active queue filter to see all {{ counts.all }} observations currently in the
        Review Queue.
      </p>
      <UiButton variant="secondary" data-testid="reset-filters-btn" @click="resetFilters">
        Show all observations
      </UiButton>
    </section>

    <div v-else class="bm-review-grid">
      <section class="bm-review-panel bm-review-list-panel" aria-label="Review Queue list">
        <div
          v-for="group in queueGroups"
          :key="group.bucket"
          class="bm-review-group"
          :data-testid="`queue-group-${group.bucket}`"
        >
          <div class="bm-review-group__header">
            <h2 class="bm-review-group__title">{{ group.label }}</h2>
            <span class="bm-review-group__count">{{ group.items.length }}</span>
          </div>

          <ul class="bm-review-list">
            <li
              v-for="item in group.items"
              :key="item.id"
              class="bm-review-row-wrap"
            >
              <div
                class="bm-review-row"
                :class="{
                  'is-selected': selectedItem?.id === item.id,
                  'is-own': item.isOwn,
                }"
                :data-testid="`queue-item-${item.id}`"
              >
                <button
                  type="button"
                  class="bm-review-row__select"
                  :aria-current="selectedItem?.id === item.id ? 'true' : undefined"
                  :data-testid="`select-item-${item.id}`"
                  @click="selectObservation(item)"
                >
                  <span
                    class="bm-review-thumb"
                    :class="getThumbToneClass(item)"
                    aria-hidden="true"
                  >
                    <img
                      v-if="item.thumbnailUrl"
                      :src="item.thumbnailUrl"
                      alt=""
                      class="bm-review-thumb__img"
                    />
                    <span
                      v-else
                      class="bm-review-thumb__icon"
                      v-html="getWildlifeCategoryIconSvg(getReviewItemCategory(item))"
                    />
                  </span>

                  <span class="bm-review-row__content">
                    <span class="bm-review-row__title">
                      {{ getReviewItemTitle(item) }}
                    </span>

                    <span class="bm-review-row__meta">
                      <span>{{ getCategoryLabel(getReviewItemCategory(item)) }}</span>
                      <span>Submitted {{ formatSubmittedDate(item.submittedAt) }}</span>
                      <span data-testid="queue-item-contributor">
                        by {{ item.contributorName }}
                      </span>
                    </span>

                    <span class="bm-review-row__tags">
                      <span
                        v-if="item.isSensitive"
                        class="bm-review-pill bm-review-pill--sensitive"
                        data-testid="queue-item-sensitive-badge"
                      >
                        Sensitive Record
                      </span>
                      <span
                        v-if="item.isOwn"
                        class="bm-review-pill bm-review-pill--own"
                        data-testid="queue-item-own-badge"
                      >
                        Submitted by you
                      </span>
                      <span
                        v-else-if="item.status === 'claimed' && !item.claimedByMe"
                        class="bm-review-pill bm-review-pill--review"
                      >
                        {{ getReviewStatusMeta(item).holderLabel }}
                      </span>
                    </span>
                  </span>
                </button>

                <div v-if="canClaimObservation(item, currentRole)" class="bm-review-row__cta">
                  <UiButton
                    variant="bark"
                    size="sm"
                    :loading="isRowClaiming(item.id)"
                    :data-testid="`quick-claim-btn-${item.id}`"
                    @click.stop="claimObservation(item)"
                  >
                    Claim
                  </UiButton>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section
        v-if="selectedItem && selectedStatusMeta"
        class="bm-review-panel bm-review-detail-panel"
        aria-label="Selected observation details"
        data-testid="review-detail-panel"
      >
        <div class="bm-review-detail__top">
          <div class="bm-review-detail__badges">
            <span
              :class="getStatusPillClass(selectedItem)"
              data-testid="detail-status-badge"
            >
              {{ selectedStatusMeta.label }}
            </span>
            <span class="bm-review-detail__holder" data-testid="detail-holder-label">
              {{ selectedStatusMeta.holderLabel }}
            </span>
            <span
              v-if="selectedItem.isSensitive"
              class="bm-review-pill bm-review-pill--sensitive"
              data-testid="detail-sensitive-badge"
            >
              Sensitive Record
            </span>
          </div>

          <UiButton
            v-if="canUnclaimObservation(selectedItem, currentRole)"
            variant="secondary"
            size="sm"
            data-testid="detail-unclaim-btn"
            @click="openUnclaimModal(selectedItem)"
          >
            Unclaim
          </UiButton>
        </div>

        <div class="bm-review-detail__heading">
          <h2 class="bm-review-detail__title" data-testid="detail-title">
            {{ getReviewItemTitle(selectedItem) }}
          </h2>
          <p
            v-if="selectedItem.taxon"
            class="bm-review-detail__scientific"
            data-testid="detail-scientific-name"
          >
            {{ selectedItem.taxon.scientificName }}
          </p>
          <p
            v-else-if="selectedItem.claimedName"
            class="bm-review-detail__claimed-note"
            data-testid="detail-claimed-name-note"
          >
            Claimed Name provided by Contributor; curated Taxon not yet linked.
          </p>
        </div>

        <dl class="bm-review-meta-grid">
          <div class="bm-review-meta-item">
            <dt class="bm-review-meta-item__label">Contributor</dt>
            <dd class="bm-review-meta-item__value" data-testid="detail-contributor-name">
              {{ selectedItem.contributorName }}
            </dd>
          </div>

          <div class="bm-review-meta-item">
            <dt class="bm-review-meta-item__label">Submitted</dt>
            <dd class="bm-review-meta-item__value" data-testid="detail-submitted-at">
              {{ formatSubmittedDate(selectedItem.submittedAt) }}
            </dd>
          </div>

          <div class="bm-review-meta-item">
            <dt class="bm-review-meta-item__label">Observed on</dt>
            <dd class="bm-review-meta-item__value" data-testid="detail-observed-on">
              {{ formatObservationDate(selectedItem.observedOn) }}
            </dd>
          </div>

          <div class="bm-review-meta-item">
            <dt class="bm-review-meta-item__label">Wildlife Category</dt>
            <dd class="bm-review-meta-item__value">
              {{ getCategoryLabel(getReviewItemCategory(selectedItem)) }}
            </dd>
          </div>

          <div class="bm-review-meta-item">
            <dt class="bm-review-meta-item__label">Location sensitivity</dt>
            <dd class="bm-review-meta-item__value">
              {{
                selectedItem.isSensitive
                  ? 'Sensitive Record (masked to ~5 km grid on public Explore)'
                  : 'Standard location'
              }}
            </dd>
          </div>

          <div class="bm-review-meta-item">
            <dt class="bm-review-meta-item__label">Review lock</dt>
            <dd class="bm-review-meta-item__value">
              {{ selectedStatusMeta.holderLabel }}
            </dd>
          </div>
        </dl>

        <div class="bm-review-action-band" data-testid="detail-action-band">
          <template v-if="selectedItem.status === 'pending' && selectedItem.isOwn">
            <UiCallout
              tone="warning"
              title="Submitted by you"
              data-testid="self-claim-notice"
            >
              Reviewers cannot claim their own Observation. Another Reviewer will claim and verify
              this record.
            </UiCallout>
          </template>

          <template v-else-if="canClaimObservation(selectedItem, currentRole)">
            <div class="bm-review-action-band__copy">
              <h3 class="bm-review-action-band__title">Ready to claim for review</h3>
              <p class="bm-review-action-band__desc">
                Claiming locks this observation exclusively to you so no two Reviewers decide on it
                at the same time.
              </p>
            </div>
            <div class="bm-review-action-band__buttons">
              <UiButton
                variant="bark"
                :loading="isSelectedClaiming"
                data-testid="detail-claim-btn"
                @click="claimObservation(selectedItem)"
              >
                Claim observation
              </UiButton>
              <NuxtLink
                :to="`/review/${selectedItem.id}`"
                class="bm-btn bm-btn--secondary"
                data-testid="inspect-observation-link"
              >
                Inspect observation
              </NuxtLink>
            </div>
          </template>

          <template v-else-if="canOpenReviewDetail(selectedItem)">
            <div class="bm-review-action-band__copy">
              <h3 class="bm-review-action-band__title">Claimed by you</h3>
              <p class="bm-review-action-band__desc">
                Inspect photos, Exact Location, AI Analysis, and record your verification decision.
              </p>
            </div>
            <div class="bm-review-action-band__buttons">
              <NuxtLink
                :to="`/review/${selectedItem.id}`"
                class="bm-btn bm-btn--primary"
                data-testid="open-review-workspace-link"
              >
                Open review workspace
              </NuxtLink>
            </div>
          </template>

          <template v-else>
            <div class="bm-review-action-band__copy">
              <h3 class="bm-review-action-band__title">
                {{ selectedStatusMeta.holderLabel }}
              </h3>
              <p v-if="isAdministrator" class="bm-review-action-band__desc" data-testid="admin-other-claim-copy">
                As an Administrator, you can release this Claim if the observation needs to return
                to the Review Queue.
              </p>
              <p v-else class="bm-review-action-band__desc" data-testid="reviewer-other-claim-copy">
                Another Reviewer holds an active Claim on this observation. Only an Administrator
                can release another Reviewer’s Claim.
              </p>
            </div>
            <div class="bm-review-action-band__buttons">
              <NuxtLink
                :to="`/review/${selectedItem.id}`"
                class="bm-btn bm-btn--secondary"
                data-testid="inspect-observation-link"
              >
                Inspect observation
              </NuxtLink>
            </div>
          </template>
        </div>

        <p class="bm-review-privacy-note" data-testid="review-privacy-note">
          Contributors are shown by display name only. Email addresses, account identifiers, and
          per-person submission histories are never exposed in review workflows.
        </p>
      </section>
    </div>

    <UnclaimConfirmModal
      :open="Boolean(unclaimTarget)"
      :observation-title="unclaimTarget ? getReviewItemTitle(unclaimTarget) : ''"
      :claimed-by-label="
        unclaimTarget
          ? unclaimTarget.claimedByMe
            ? 'you'
            : unclaimTarget.claimedByDisplayName || 'another Reviewer'
          : ''
      "
      :is-submitting="isUnclaiming"
      :error-message="unclaimError"
      @close="closeUnclaimModal"
      @confirm="confirmUnclaim"
    />
  </div>
</template>

<style scoped>
.bm-review-page {
  margin-inline: auto;
  max-width: var(--bm-container-max);
  padding: var(--bm-space-8) var(--bm-space-6) var(--bm-space-12);
  width: 100%;
}

.bm-review-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  margin-bottom: var(--bm-space-5);
}

.bm-review-header__copy {
  min-width: 0;
  max-width: var(--bm-prose-max);
}

.bm-review-header__title {
  font-size: var(--bm-text-2xl);
  line-height: var(--bm-leading-tight);
}

.bm-review-header__subtitle {
  margin-top: var(--bm-space-2);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-base);
  line-height: var(--bm-leading-normal);
}

.bm-review-header__actions {
  display: flex;
  align-items: center;
  gap: var(--bm-space-3);
}

.bm-review-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-bottom: var(--bm-space-5);
}

.bm-review-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-review-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--bm-space-2);
  min-height: 2.5rem;
  padding: 0 var(--bm-space-3);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  background: var(--bm-bg-surface);
  color: var(--bm-ink-secondary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-review-chip:hover {
  background: var(--bm-bg-card-hover);
  border-color: var(--bm-border-strong);
  color: var(--bm-ink-primary);
}

.bm-review-chip:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-review-chip.is-active {
  background: var(--bm-brand-primary);
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-review-chip--sensitive.is-active {
  background: var(--bm-status-planned-soft);
  border-color: var(--bm-status-planned);
  color: var(--bm-status-planned);
}

.bm-review-chip__count {
  font-variant-numeric: tabular-nums;
  opacity: 0.85;
}

.bm-review-banner {
  margin-bottom: var(--bm-space-5);
}

.bm-review-banner__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-review-banner__dismiss {
  border: 0;
  background: transparent;
  color: inherit;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
  padding: var(--bm-space-1) var(--bm-space-2);
}

.bm-review-banner__dismiss:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-review-grid {
  display: grid;
  grid-template-columns: minmax(19rem, 25rem) minmax(0, 1fr);
  gap: var(--bm-space-6);
  align-items: start;
}

.bm-review-panel {
  background: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  min-width: 0;
}

.bm-review-list-panel {
  padding: var(--bm-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-review-group__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--bm-space-2);
  padding: 0 var(--bm-space-1) var(--bm-space-2);
  border-bottom: 1px solid var(--bm-border-hairline);
}

.bm-review-group__title {
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 700;
  color: var(--bm-ink-primary);
  letter-spacing: normal;
}

.bm-review-group__count {
  font-size: var(--bm-text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--bm-ink-muted);
}

.bm-review-list {
  list-style: none;
  margin: var(--bm-space-2) 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-review-row {
  display: flex;
  align-items: center;
  gap: var(--bm-space-2);
  border: 1px solid transparent;
  border-radius: var(--bm-radius-md);
  padding: var(--bm-space-2);
  background: transparent;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast);
}

.bm-review-row:hover {
  background: var(--bm-bg-card-hover);
  border-color: var(--bm-border-subtle);
}

.bm-review-row.is-selected {
  background: var(--bm-bg-subtle);
  border-color: var(--bm-brand-primary);
}

.bm-review-row__select {
  display: flex;
  align-items: flex-start;
  gap: var(--bm-space-3);
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  background: transparent;
  padding: var(--bm-space-1);
  text-align: left;
  cursor: pointer;
  color: inherit;
  font-family: var(--bm-font-sans);
}

.bm-review-row__select:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
  border-radius: var(--bm-radius-sm);
}

.bm-review-thumb {
  width: 2.75rem;
  height: 2.75rem;
  border-radius: var(--bm-radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid var(--bm-border-hairline);
}

.bm-review-thumb__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.bm-review-thumb__icon {
  width: 1.5rem;
  height: 1.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.bm-review-thumb--bird {
  background: var(--bm-cat-bird-soft);
  color: var(--bm-cat-bird-ink);
}
.bm-review-thumb--mammal {
  background: var(--bm-cat-mammal-soft);
  color: var(--bm-cat-mammal-ink);
}
.bm-review-thumb--reptile {
  background: var(--bm-cat-reptile-soft);
  color: var(--bm-cat-reptile-ink);
}
.bm-review-thumb--amphibian {
  background: var(--bm-cat-amphibian-soft);
  color: var(--bm-cat-amphibian-ink);
}
.bm-review-thumb--insect {
  background: var(--bm-cat-insect-soft);
  color: var(--bm-cat-insect-ink);
}
.bm-review-thumb--other {
  background: var(--bm-cat-other-soft);
  color: var(--bm-cat-other-ink);
}

.bm-review-row__content {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.bm-review-row__title {
  font-size: var(--bm-text-sm);
  font-weight: 700;
  color: var(--bm-ink-primary);
  line-height: var(--bm-leading-snug);
  overflow-wrap: break-word;
}

.bm-review-row__meta {
  display: flex;
  flex-wrap: wrap;
  column-gap: var(--bm-space-2);
  row-gap: var(--bm-space-1);
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
  line-height: var(--bm-leading-snug);
}

.bm-review-row__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-1);
  margin-top: var(--bm-space-1);
}

.bm-review-row__cta {
  flex-shrink: 0;
}

.bm-review-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.15rem 0.55rem;
  border-radius: var(--bm-radius-pill);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  line-height: 1.4;
}

.bm-review-pill--neutral {
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
}

.bm-review-pill--review {
  background: var(--bm-status-review-soft);
  color: var(--bm-status-review);
}

.bm-review-pill--sensitive {
  background: var(--bm-status-planned-soft);
  color: var(--bm-status-planned);
}

.bm-review-pill--own {
  background: var(--bm-bg-inset);
  color: var(--bm-ink-secondary);
  border: 1px solid var(--bm-border-subtle);
}

.bm-review-detail-panel {
  padding: var(--bm-space-6);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-review-detail__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-review-detail__badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-review-detail__holder {
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-secondary);
  font-weight: 600;
}

.bm-review-detail__heading {
  min-width: 0;
}

.bm-review-detail__title {
  font-size: var(--bm-text-2xl);
  line-height: var(--bm-leading-snug);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-review-detail__scientific {
  margin-top: var(--bm-space-1);
  color: var(--bm-ink-secondary);
  font-style: italic;
  font-size: var(--bm-text-base);
}

.bm-review-detail__claimed-note {
  margin-top: var(--bm-space-1);
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-review-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--bm-space-4);
  margin: 0;
  padding: var(--bm-space-4) 0;
  border-top: 1px solid var(--bm-border-hairline);
  border-bottom: 1px solid var(--bm-border-hairline);
}

.bm-review-meta-item {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.bm-review-meta-item__label {
  font-size: var(--bm-text-xs);
  font-weight: 600;
  color: var(--bm-ink-muted);
}

.bm-review-meta-item__value {
  margin: 0;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  color: var(--bm-ink-primary);
  overflow-wrap: break-word;
}

.bm-review-action-band {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  padding: var(--bm-space-4);
  border-radius: var(--bm-radius-md);
  background: var(--bm-bg-inset);
}

.bm-review-action-band__copy {
  flex: 1 1 16rem;
  min-width: 0;
}

.bm-review-action-band__title {
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-base);
  font-weight: 700;
  letter-spacing: normal;
  color: var(--bm-ink-primary);
}

.bm-review-action-band__desc {
  margin-top: var(--bm-space-1);
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-secondary);
  line-height: var(--bm-leading-normal);
}

.bm-review-action-band__buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-review-privacy-note {
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
  line-height: var(--bm-leading-normal);
}

.bm-review-empty {
  padding: var(--bm-space-10) var(--bm-space-6);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--bm-space-3);
  max-width: var(--bm-prose-max);
}

.bm-review-empty__title {
  font-size: var(--bm-text-xl);
}

.bm-review-empty__copy {
  font-size: var(--bm-text-base);
  color: var(--bm-ink-secondary);
}

.bm-review-skeleton-row,
.bm-review-skeleton-head,
.bm-review-skeleton-block {
  border-radius: var(--bm-radius-md);
  background: var(--bm-bg-subtle);
  animation: bm-review-pulse 1.4s ease-in-out infinite;
}

.bm-review-skeleton-row {
  height: 4.5rem;
}

.bm-review-skeleton-head {
  height: 2.25rem;
  width: 60%;
}

.bm-review-skeleton-block {
  height: 11rem;
  width: 100%;
}

@keyframes bm-review-pulse {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 0.95;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-review-skeleton-row,
  .bm-review-skeleton-head,
  .bm-review-skeleton-block {
    animation: none;
    opacity: 0.75;
  }
}

@media (max-width: 960px) {
  .bm-review-page {
    padding: var(--bm-space-6) var(--bm-space-4) var(--bm-space-10);
  }

  .bm-review-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .bm-review-meta-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
