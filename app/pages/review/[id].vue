<script setup lang="ts">
import ReviewExactLocationMap from '~/components/map/ReviewExactLocationMap.client.vue'
import RejectConfirmModal from '~/components/review/RejectConfirmModal.vue'
import UnclaimConfirmModal from '~/components/review/UnclaimConfirmModal.vue'
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiSwitch from '~/components/ui/Switch.vue'
import type {
  ApproveObservationRequest,
  RejectObservationRequest,
  RequestChangesRequest,
  ReviewActionResponse,
  ReviewObservationDetail,
  TaxonSummary,
  UpdateSensitivityResponse,
} from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { formatObservationDate, getCategoryLabel } from '~/utils/explore'
import {
  AI_SUGGESTION_DISCLAIMER,
  formatExactLocation,
  getObservationStatusMeta,
  normalizeAiSuggestions,
} from '~/utils/myObservations'
import {
  REVIEW_REASON_MAX_LENGTH,
  canDecideOnObservation,
  canToggleSensitivity,
  classifyReviewMutationError,
  filterTaxaForReview,
  formatReviewHistoryEvent,
  normalizeReviewReason,
  shouldWarnSensitiveDefaultTaxon,
  validateDecisionForm,
  type ReviewDecisionAction,
} from '~/utils/reviewDetail'
import {
  canClaimObservation,
  canUnclaimObservation,
  classifyClaimError,
  classifyUnclaimError,
  formatSubmittedDate,
  getReviewItemCategory,
  getReviewItemTitle,
} from '~/utils/reviewQueue'

definePageMeta({
  layout: 'workspace',
  requiredRoles: ['reviewer', 'administrator'],
})

const route = useRoute()
const router = useRouter()
const api = useApiClient()
const auth = useAuthSession()

const observationId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '') : String(raw ?? '')
})

const observation = ref<ReviewObservationDetail | null>(null)
const taxa = ref<TaxonSummary[]>([])
const isLoading = ref(false)
const loadError = ref<string | null>(null)
const taxaError = ref<string | null>(null)
const activePhotoIndex = ref(0)

const actionBanner = ref<{
  tone: 'info' | 'warning' | 'danger'
  title: string
  message: string
  requiresConsent?: boolean
} | null>(null)

const isClaiming = ref(false)
const unclaimModalOpen = ref(false)
const isUnclaiming = ref(false)
const unclaimError = ref<string | null>(null)

const isSavingSensitivity = ref(false)
const sensitivityNotice = ref<{
  tone: 'info' | 'warning' | 'danger'
  title: string
  message: string
} | null>(null)

const taxonSearch = ref('')
const selectedTaxonId = ref<string | null>(null)

const decisionAction = ref<ReviewDecisionAction>('approve')
const decisionReason = ref('')
const decisionTaxonError = ref<string | null>(null)
const decisionReasonError = ref<string | null>(null)
const isSubmittingDecision = ref(false)

const rejectModalOpen = ref(false)
const rejectModalError = ref<string | null>(null)

const currentRole = computed(() => auth.role.value)

const observationTitle = computed(() =>
  observation.value ? getReviewItemTitle(observation.value) : 'Observation review',
)

const observationCategory = computed(() =>
  observation.value ? getReviewItemCategory(observation.value) : 'other',
)

const statusMeta = computed(() =>
  observation.value ? getObservationStatusMeta(observation.value.status) : null,
)

const claimHolderLabel = computed(() => {
  const obs = observation.value
  if (!obs) return ''
  if (obs.status === 'pending') return 'Unclaimed'
  if (obs.status === 'claimed') {
    return obs.claimedByMe ? 'Claimed by you' : 'Claimed by another Reviewer'
  }
  return ''
})

const canClaim = computed(() =>
  observation.value ? canClaimObservation(observation.value, currentRole.value) : false,
)

const canUnclaim = computed(() =>
  observation.value ? canUnclaimObservation(observation.value, currentRole.value) : false,
)

const canToggleSensitive = computed(() =>
  observation.value ? canToggleSensitivity(observation.value, currentRole.value) : false,
)

const canDecide = computed(() =>
  observation.value ? canDecideOnObservation(observation.value, currentRole.value) : false,
)

const selectedTaxon = computed<TaxonSummary | null>(() => {
  if (!selectedTaxonId.value) return null
  return (
    taxa.value.find((item) => item.id === selectedTaxonId.value) ??
    (observation.value?.taxon?.id === selectedTaxonId.value ? observation.value.taxon : null)
  )
})

const filteredTaxa = computed(() => filterTaxaForReview(taxa.value, taxonSearch.value))

const showSensitiveDefaultWarning = computed(() =>
  observation.value
    ? shouldWarnSensitiveDefaultTaxon(selectedTaxon.value, observation.value.isSensitive)
    : false,
)

const normalizedReasonLength = computed(() => normalizeReviewReason(decisionReason.value).length)

const aiSuggestions = computed(() => normalizeAiSuggestions(observation.value?.aiAnalysis))

const formattedHistory = computed(() =>
  (observation.value?.reviewHistory ?? []).map((event) => formatReviewHistoryEvent(event)),
)

const activePhotoUrl = computed(() => {
  const urls = observation.value?.photoUrls ?? []
  if (urls.length === 0) return null
  return urls[activePhotoIndex.value] ?? urls[0] ?? null
})

const structuredNotes = computed(() => {
  const obs = observation.value
  if (!obs) return []
  return [
    { label: 'Description', value: obs.description?.trim() || null },
    { label: 'Habitat notes', value: obs.habitatNotes?.trim() || null },
    { label: 'Behavior notes', value: obs.behaviorNotes?.trim() || null },
  ].filter((entry): entry is { label: string; value: string } => Boolean(entry.value))
})

const decisionLockCopy = computed(() => {
  const obs = observation.value
  if (!obs) return null
  if (obs.isOwn) {
    return {
      title: 'Submitted by you',
      message:
        'Reviewers cannot claim, modify sensitivity, or record decisions on their own Observation.',
    }
  }
  if (obs.status === 'pending') {
    return {
      title: 'Claim required before deciding',
      message:
        'This Observation is still Submitted in the Review Queue. Claim it first to unlock Approve, Request Changes, and Reject.',
    }
  }
  if (obs.status === 'claimed' && !obs.claimedByMe) {
    return {
      title: 'Claimed by another Reviewer',
      message:
        currentRole.value === 'administrator'
          ? 'Another Reviewer holds the active Claim. Release their Claim and claim this Observation yourself before recording a decision.'
          : 'Another Reviewer holds the active Claim on this Observation. Decisions are locked to the Claim holder.',
    }
  }
  return {
    title: `Observation is ${statusMeta.value?.label ?? obs.status}`,
    message:
      'Decisions can only be recorded while an Observation is Under Review and claimed by you.',
  }
})

useHead({
  title: computed(() =>
    observation.value ? `Review: ${observationTitle.value}` : 'Observation Review',
  ),
})

function syncSelectionFromObservation(detail: ReviewObservationDetail) {
  selectedTaxonId.value = detail.taxon?.id ?? null
  activePhotoIndex.value = 0
}

async function loadObservationDetail(options: { preserveBanner?: boolean } = {}) {
  if (!observationId.value) {
    loadError.value = 'Missing Observation identifier.'
    return
  }

  isLoading.value = true
  loadError.value = null
  if (!options.preserveBanner) {
    actionBanner.value = null
  }

  try {
    const [detailResult, taxaResult] = await Promise.allSettled([
      api.get<ReviewObservationDetail>(
        `/v1/review/observations/${encodeURIComponent(observationId.value)}`,
      ),
      taxa.value.length > 0 ? Promise.resolve(null) : api.get<TaxonSummary[]>('/v1/taxa'),
    ])

    if (detailResult.status === 'rejected') {
      const error = detailResult.reason
      loadError.value =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to load this Observation for review.'
      observation.value = null
      return
    }

    observation.value = detailResult.value.data
    syncSelectionFromObservation(detailResult.value.data)

    if (taxaResult.status === 'fulfilled' && taxaResult.value) {
      taxa.value = Array.isArray(taxaResult.value.data) ? taxaResult.value.data : []
      taxaError.value = null
    } else if (taxaResult.status === 'rejected') {
      taxaError.value = 'Could not load the curated Taxon list. Refresh to retry.'
    }
  } finally {
    isLoading.value = false
  }
}

async function handleClaim() {
  const obs = observation.value
  if (!obs || !canClaim.value || isClaiming.value) return

  isClaiming.value = true
  actionBanner.value = null

  try {
    const response = await api.post<ReviewActionResponse>(
      `/v1/review/observations/${encodeURIComponent(obs.id)}/claim`,
    )
    await loadObservationDetail({ preserveBanner: true })
    actionBanner.value = {
      tone: 'info',
      title: 'Observation claimed',
      message:
        response.feedback.message ||
        `${observationTitle.value} is now Under Review and locked to you.`,
    }
  } catch (error) {
    const classified = classifyClaimError(error)
    const consentRequired =
      error instanceof ApiClientError && error.opCode === 'CONSENT_REQUIRED'
    actionBanner.value = {
      tone: classified.tone,
      title: consentRequired ? 'Contributor Consent required' : classified.title,
      message: classified.message,
      requiresConsent: consentRequired,
    }
    if (classified.shouldRefreshQueue) {
      await loadObservationDetail({ preserveBanner: true })
    }
  } finally {
    isClaiming.value = false
  }
}

async function confirmUnclaim() {
  const obs = observation.value
  if (!obs || !canUnclaim.value || isUnclaiming.value) return

  isUnclaiming.value = true
  unclaimError.value = null

  try {
    const response = await api.post<ReviewActionResponse>(
      `/v1/review/observations/${encodeURIComponent(obs.id)}/unclaim`,
    )
    unclaimModalOpen.value = false
    await loadObservationDetail({ preserveBanner: true })
    actionBanner.value = {
      tone: 'info',
      title: 'Claim released',
      message:
        response.feedback.message ||
        `${observationTitle.value} returned to Submitted in the Review Queue.`,
    }
  } catch (error) {
    const consentRequired =
      error instanceof ApiClientError && error.opCode === 'CONSENT_REQUIRED'
    if (consentRequired) {
      unclaimModalOpen.value = false
      actionBanner.value = {
        tone: 'warning',
        title: 'Contributor Consent required',
        message:
          error.message ||
          'Accept the current Privacy Notice and CC BY-NC 4.0 license before taking review actions.',
        requiresConsent: true,
      }
      return
    }
    const classified = classifyUnclaimError(error)
    if (classified.shouldRefreshQueue) {
      unclaimModalOpen.value = false
      actionBanner.value = {
        tone: classified.tone,
        title: classified.title,
        message: classified.message,
      }
      await loadObservationDetail({ preserveBanner: true })
    } else {
      unclaimError.value = classified.message
    }
  } finally {
    isUnclaiming.value = false
  }
}

async function handleSensitivityChange(nextValue: boolean) {
  const obs = observation.value
  if (!obs || !canToggleSensitive.value || isSavingSensitivity.value) return

  const previousValue = obs.isSensitive
  if (nextValue === previousValue) return

  isSavingSensitivity.value = true
  sensitivityNotice.value = null
  obs.isSensitive = nextValue

  try {
    const response = await api.put<UpdateSensitivityResponse>(
      `/v1/review/observations/${encodeURIComponent(obs.id)}/sensitivity`,
      { isSensitive: nextValue },
    )
    const authoritativeValue =
      typeof response.data?.isSensitive === 'boolean'
        ? response.data.isSensitive
        : nextValue
    obs.isSensitive = authoritativeValue

    if (!nextValue && authoritativeValue) {
      sensitivityNotice.value = {
        tone: 'warning',
        title: 'Kept as Sensitive Record',
        message:
          'Server rules kept this Observation flagged as a Sensitive Record, so its Public Location remains masked to a ~5 km grid centroid.',
      }
    } else {
      sensitivityNotice.value = {
        tone: 'info',
        title: authoritativeValue ? 'Flagged as Sensitive Record' : 'Sensitive Record flag removed',
        message: authoritativeValue
          ? 'Approved public Explore views will publish only a deterministic ~5 km grid centroid.'
          : 'Approved public Explore views will publish the Exact Location.',
      }
    }
  } catch (error) {
    obs.isSensitive = previousValue
    const classified = classifyReviewMutationError(error, 'Could not update Sensitive Record status')
    if (classified.requiresConsent) {
      actionBanner.value = {
        tone: classified.tone,
        title: classified.title,
        message: classified.message,
        requiresConsent: true,
      }
    } else {
      sensitivityNotice.value = {
        tone: classified.tone,
        title: classified.title,
        message: classified.message,
      }
    }
    if (classified.shouldReloadDetail) {
      await loadObservationDetail({ preserveBanner: true })
    }
  } finally {
    isSavingSensitivity.value = false
  }
}

function selectTaxon(taxonId: string) {
  selectedTaxonId.value = taxonId
  decisionTaxonError.value = null
}

function selectDecisionAction(next: ReviewDecisionAction) {
  decisionAction.value = next
  decisionTaxonError.value = null
  decisionReasonError.value = null
}

async function executeDecision(action: ReviewDecisionAction, normalizedReason: string) {
  const obs = observation.value
  if (!obs || isSubmittingDecision.value) return

  isSubmittingDecision.value = true
  rejectModalError.value = null
  actionBanner.value = null

  try {
    if (action === 'approve') {
      const payload: ApproveObservationRequest = {}
      if (selectedTaxonId.value) {
        payload.taxonId = selectedTaxonId.value
      }
      await api.post<ReviewActionResponse>(
        `/v1/review/observations/${encodeURIComponent(obs.id)}/approve`,
        payload,
      )
    } else if (action === 'request_changes') {
      const payload: RequestChangesRequest = { reason: normalizedReason }
      if (selectedTaxonId.value) {
        payload.taxonId = selectedTaxonId.value
      }
      await api.post<ReviewActionResponse>(
        `/v1/review/observations/${encodeURIComponent(obs.id)}/request-changes`,
        payload,
      )
    } else {
      const payload: RejectObservationRequest = { reason: normalizedReason }
      await api.post<ReviewActionResponse>(
        `/v1/review/observations/${encodeURIComponent(obs.id)}/reject`,
        payload,
      )
      rejectModalOpen.value = false
    }

    const titleForBanner = selectedTaxon.value?.commonName || observationTitle.value
    await router.push({
      path: '/review',
      query: {
        decision: action,
        title: titleForBanner,
      },
    })
  } catch (error) {
    const classified = classifyReviewMutationError(error, 'Could not record review decision')
    if (action === 'reject' && rejectModalOpen.value && !classified.shouldReloadDetail && !classified.requiresConsent) {
      rejectModalError.value = classified.message
    } else {
      rejectModalOpen.value = false
      actionBanner.value = {
        tone: classified.tone,
        title: classified.title,
        message: classified.message,
        requiresConsent: classified.requiresConsent,
      }
      if (classified.shouldReloadDetail) {
        await loadObservationDetail({ preserveBanner: true })
      }
    }
  } finally {
    isSubmittingDecision.value = false
  }
}

async function handleDecisionSubmit() {
  if (!canDecide.value || isSubmittingDecision.value) return

  const validation = validateDecisionForm({
    action: decisionAction.value,
    selectedTaxonId: selectedTaxonId.value,
    reason: decisionReason.value,
  })

  decisionTaxonError.value = validation.taxonError
  decisionReasonError.value = validation.reasonError

  if (!validation.valid) {
    return
  }

  if (decisionAction.value === 'reject') {
    rejectModalError.value = null
    rejectModalOpen.value = true
    return
  }

  await executeDecision(decisionAction.value, validation.normalizedReason)
}

async function confirmRejectDecision() {
  const normalized = normalizeReviewReason(decisionReason.value)
  await executeDecision('reject', normalized)
}

onMounted(() => {
  void loadObservationDetail()
})
</script>

<template>
  <div class="bm-review-detail-page" data-testid="review-detail-page">
    <nav class="bm-review-breadcrumb" aria-label="Breadcrumb">
      <NuxtLink to="/review" class="bm-review-back-link" data-testid="back-to-queue-link">
        ← Back to Review Queue
      </NuxtLink>
    </nav>

    <UiCallout
      v-if="actionBanner"
      :tone="actionBanner.tone"
      :title="actionBanner.title"
      class="bm-review-detail-banner"
      data-testid="review-detail-banner"
    >
      <div class="bm-review-banner-row">
        <span>{{ actionBanner.message }}</span>
        <NuxtLink
          v-if="actionBanner.requiresConsent"
          :to="`/onboarding/consent?redirect=${encodeURIComponent(route.fullPath)}`"
          class="bm-btn bm-btn--primary bm-btn--sm"
          data-testid="consent-redirect-link"
        >
          Review Contributor Consent
        </NuxtLink>
      </div>
    </UiCallout>

    <UiCallout
      v-if="loadError"
      tone="danger"
      title="Could not load Observation"
      data-testid="review-detail-error"
    >
      <div class="bm-review-banner-row">
        <span>{{ loadError }}</span>
        <UiButton variant="secondary" @click="loadObservationDetail()">Try again</UiButton>
      </div>
    </UiCallout>

    <div v-else-if="isLoading && !observation" class="bm-review-loading" data-testid="review-detail-loading">
      <div class="bm-review-skeleton-header" aria-hidden="true" />
      <div class="bm-review-skeleton-grid" aria-hidden="true">
        <div class="bm-review-skeleton-card" />
        <div class="bm-review-skeleton-card" />
      </div>
    </div>

    <template v-else-if="observation && statusMeta">
      <header class="bm-detail-header">
        <div class="bm-detail-header__main">
          <div class="bm-detail-header__badges">
            <span
              class="bm-status-pill"
              :class="`bm-status-pill--${statusMeta.tone}`"
              data-testid="observation-status-badge"
            >
              {{ statusMeta.label }}
            </span>
            <span v-if="claimHolderLabel" class="bm-holder-pill" data-testid="claim-holder-badge">
              {{ claimHolderLabel }}
            </span>
            <span
              v-if="observation.isSensitive"
              class="bm-status-pill bm-status-pill--sensitive"
              data-testid="header-sensitive-badge"
            >
              Sensitive Record
            </span>
          </div>

          <h1 class="bm-detail-header__title" data-testid="observation-title">
            {{ observationTitle }}
          </h1>
          <p v-if="observation.taxon?.scientificName" class="bm-detail-header__scientific">
            {{ observation.taxon.scientificName }}
          </p>
          <p
            v-else-if="observation.claimedName"
            class="bm-detail-header__claimed"
            data-testid="claimed-name-subtitle"
          >
            Claimed Name: <strong>{{ observation.claimedName }}</strong>
            <span v-if="observation.claimedScientificName">
              (<em>{{ observation.claimedScientificName }}</em>)
            </span>
          </p>
        </div>

        <div class="bm-detail-header__actions">
          <UiButton
            v-if="canClaim"
            variant="bark"
            :busy="isClaiming"
            busy-label="Claiming…"
            data-testid="detail-claim-btn"
            @click="handleClaim"
          >
            Claim observation
          </UiButton>
          <UiButton
            v-if="canUnclaim"
            variant="secondary"
            data-testid="detail-unclaim-btn"
            @click="unclaimModalOpen = true"
          >
            Unclaim
          </UiButton>
        </div>
      </header>

      <UiCallout
        v-if="observation.isOwn"
        tone="warning"
        title="Submitted by you"
        class="bm-review-detail-banner"
        data-testid="own-observation-notice"
      >
        Reviewers cannot claim, change sensitivity, or decide on their own Observation. Another
        Reviewer must verify this record.
      </UiCallout>

      <div class="bm-review-workspace-grid">
        <!-- Left column: Evidence & Inspection -->
        <div class="bm-review-column">
          <section class="bm-card" aria-label="Observation photos" data-testid="review-photo-gallery">
            <h2 class="bm-card__title">Photos</h2>
            <div v-if="activePhotoUrl" class="bm-photo-viewer">
              <div class="bm-photo-stage">
                <img
                  :src="activePhotoUrl"
                  :alt="`Photo ${activePhotoIndex + 1} of ${observationTitle}`"
                  class="bm-photo-stage__img"
                  data-testid="active-photo-img"
                />
              </div>
              <div v-if="observation.photoUrls.length > 1" class="bm-photo-thumbs">
                <button
                  v-for="(url, index) in observation.photoUrls"
                  :key="url"
                  type="button"
                  class="bm-photo-thumb"
                  :class="{ 'is-active': index === activePhotoIndex }"
                  :aria-label="`Show photo ${index + 1}`"
                  :data-testid="`photo-thumb-${index}`"
                  @click="activePhotoIndex = index"
                >
                  <img :src="url" alt="" class="bm-photo-thumb__img" />
                </button>
              </div>
            </div>
            <p v-else class="bm-empty-copy" data-testid="no-photos-notice">
              No EXIF-stripped photos are attached to this Observation.
            </p>
          </section>

          <section class="bm-card" aria-label="Observation details">
            <h2 class="bm-card__title">Field details</h2>
            <dl class="bm-meta-grid">
              <div class="bm-meta-item">
                <dt class="bm-meta-item__label">Contributor</dt>
                <dd class="bm-meta-item__value" data-testid="detail-contributor-name">
                  {{ observation.contributorName }}
                </dd>
              </div>
              <div class="bm-meta-item">
                <dt class="bm-meta-item__label">Observed on</dt>
                <dd class="bm-meta-item__value">
                  {{ formatObservationDate(observation.observedOn) }}
                </dd>
              </div>
              <div class="bm-meta-item">
                <dt class="bm-meta-item__label">Submitted</dt>
                <dd class="bm-meta-item__value">
                  {{ formatSubmittedDate(observation.submittedAt) }}
                </dd>
              </div>
              <div class="bm-meta-item">
                <dt class="bm-meta-item__label">Wildlife Category</dt>
                <dd class="bm-meta-item__value">
                  {{ getCategoryLabel(observationCategory) }}
                </dd>
              </div>
              <div v-if="observation.claimedName" class="bm-meta-item">
                <dt class="bm-meta-item__label">Claimed Name</dt>
                <dd class="bm-meta-item__value" data-testid="detail-claimed-name">
                  {{ observation.claimedName }}
                  <span v-if="observation.claimedScientificName">
                    (<em>{{ observation.claimedScientificName }}</em>)
                  </span>
                </dd>
              </div>
            </dl>

            <div v-if="structuredNotes.length > 0" class="bm-notes-list" data-testid="field-notes">
              <div v-for="note in structuredNotes" :key="note.label" class="bm-note-block">
                <h3 class="bm-note-block__label">{{ note.label }}</h3>
                <p class="bm-note-block__text">{{ note.value }}</p>
              </div>
            </div>
            <p v-else class="bm-empty-copy">No field notes were provided by the Contributor.</p>

            <p class="bm-privacy-footnote">
              Contributors are shown by display name only. Email addresses, account identifiers,
              and per-person submission histories are never exposed in review workflows.
            </p>
          </section>

          <section class="bm-card" aria-label="Exact Location" data-testid="exact-location-card">
            <div class="bm-card__header">
              <h2 class="bm-card__title">Exact Location</h2>
              <span class="bm-coords-pill" data-testid="exact-coordinates">
                {{ formatExactLocation(observation.exactLocation) }}
                <template v-if="observation.locationAccuracyM">
                  · ±{{ Math.round(observation.locationAccuracyM) }} m
                </template>
              </span>
            </div>

            <ClientOnly>
              <ReviewExactLocationMap
                :exact-location="observation.exactLocation"
                :location-accuracy-m="observation.locationAccuracyM"
                :is-sensitive="observation.isSensitive"
                :category="observationCategory"
                :title="observationTitle"
              />
              <template #fallback>
                <div class="bm-map-fallback">Loading Exact Location map…</div>
              </template>
            </ClientOnly>

            <p class="bm-card__hint">
              Exact Location is visible only to the submitting Contributor, Reviewers, and
              Administrators.
              <template v-if="observation.isSensitive">
                Because this is a <strong>Sensitive Record</strong>, the dashed box previews the
                ~5 km grid cell published on Explore.
              </template>
            </p>
          </section>

          <section class="bm-card" aria-label="AI Analysis" data-testid="ai-analysis-card">
            <div class="bm-card__header">
              <h2 class="bm-card__title">AI Analysis</h2>
              <span class="bm-ai-disclaimer-badge" data-testid="ai-disclaimer-label">
                {{ AI_SUGGESTION_DISCLAIMER }}
              </span>
            </div>

            <template v-if="observation.aiAnalysis?.status === 'completed' && aiSuggestions.length > 0">
              <ul class="bm-ai-list" data-testid="ai-suggestions-list">
                <li
                  v-for="(suggestion, idx) in aiSuggestions"
                  :key="`${suggestion.commonName}-${idx}`"
                  class="bm-ai-item"
                >
                  <div class="bm-ai-item__head">
                    <div>
                      <strong class="bm-ai-item__name">{{ suggestion.commonName }}</strong>
                      <span v-if="suggestion.scientificName" class="bm-ai-item__sci">
                        {{ suggestion.scientificName }}
                      </span>
                    </div>
                    <span v-if="suggestion.confidenceLabel" class="bm-ai-item__conf">
                      {{ suggestion.confidenceLabel }}
                    </span>
                  </div>
                  <p v-if="suggestion.rationale" class="bm-ai-item__rationale">
                    {{ suggestion.rationale }}
                  </p>
                </li>
              </ul>
            </template>

            <p
              v-else-if="observation.aiAnalysis?.status === 'failed'"
              class="bm-empty-copy"
              data-testid="ai-analysis-failed"
            >
              AI Analysis was unavailable for this Observation. Verify taxonomy using photos and
              field notes.
            </p>

            <p
              v-else-if="
                observation.aiAnalysis?.status === 'pending' ||
                observation.aiAnalysis?.status === 'processing'
              "
              class="bm-empty-copy"
            >
              AI Analysis is still processing.
            </p>

            <p v-else class="bm-empty-copy" data-testid="ai-analysis-empty">
              No AI Analysis suggestions are available for this Observation.
            </p>

            <p class="bm-card__hint">
              AI Analysis is strictly informational and never public or authoritative. Select the
              verified Taxon manually in the review panel.
            </p>
          </section>

          <section class="bm-card" aria-label="Review history" data-testid="review-history-card">
            <h2 class="bm-card__title">Review history</h2>
            <ol v-if="formattedHistory.length > 0" class="bm-history-list" data-testid="review-history-list">
              <li
                v-for="(event, idx) in formattedHistory"
                :key="`${event.timestampLabel}-${idx}`"
                class="bm-history-item"
              >
                <div class="bm-history-item__row">
                  <strong class="bm-history-item__action">{{ event.actionLabel }}</strong>
                  <span class="bm-history-item__meta">
                    {{ event.actorLabel }} · {{ event.timestampLabel }}
                  </span>
                </div>
                <p v-if="event.reason" class="bm-history-item__reason">{{ event.reason }}</p>
              </li>
            </ol>
            <p v-else class="bm-empty-copy" data-testid="review-history-empty">
              No review actions have been recorded yet.
            </p>
          </section>
        </div>

        <!-- Right column: Sensitivity, Taxon & Decision -->
        <aside class="bm-review-column bm-review-column--sticky" aria-label="Review controls">
          <section class="bm-card" data-testid="sensitivity-card">
            <h2 class="bm-card__title">Location sensitivity</h2>
            <p class="bm-card__hint">
              Flagging an Observation as a <strong>Sensitive Record</strong> masks its Public
              Location to a deterministic <strong>~5 km grid centroid</strong> on Explore so exact
              coordinates are never disclosed publicly.
            </p>

            <div class="bm-sensitivity-control">
              <UiSwitch
                :model-value="observation.isSensitive"
                label="Flag as Sensitive Record"
                description="Publishes only a ~5 km grid centroid instead of the Exact Location."
                :disabled="!canToggleSensitive || isSavingSensitivity"
                test-id="sensitivity-switch"
                @update:model-value="handleSensitivityChange"
              >
                <template v-if="isSavingSensitivity" #badge>
                  <span class="bm-saving-pill">Saving…</span>
                </template>
              </UiSwitch>
            </div>

            <UiCallout
              v-if="sensitivityNotice"
              :tone="sensitivityNotice.tone"
              :title="sensitivityNotice.title"
              class="bm-inline-callout"
              data-testid="sensitivity-notice"
            >
              {{ sensitivityNotice.message }}
            </UiCallout>
          </section>

          <section class="bm-card" data-testid="taxon-picker-card">
            <div class="bm-card__header">
              <h2 class="bm-card__title">Curated Taxon</h2>
              <span v-if="selectedTaxon" class="bm-selected-pill" data-testid="selected-taxon-badge">
                {{ selectedTaxon.commonName }}
              </span>
            </div>

            <p class="bm-card__hint">
              Link or correct the curated Taxon from BioMap Leyte’s reference list (resolving any
              Contributor Claimed Name). Required before approving.
            </p>

            <UiCallout
              v-if="taxaError"
              tone="warning"
              title="Taxon list unavailable"
              class="bm-inline-callout"
            >
              {{ taxaError }}
            </UiCallout>

            <div class="bm-taxon-search-wrap">
              <label for="review-taxon-search" class="bm-field-label">Search curated Taxa</label>
              <input
                id="review-taxon-search"
                v-model="taxonSearch"
                type="search"
                class="bm-input"
                placeholder="Filter by common name, scientific name, or category…"
                :disabled="!canDecide"
                data-testid="taxon-search-input"
              />
            </div>

            <div
              class="bm-taxon-list"
              role="radiogroup"
              aria-label="Select curated Taxon"
              data-testid="taxon-options-list"
            >
              <button
                v-for="item in filteredTaxa"
                :key="item.id"
                type="button"
                role="radio"
                :aria-checked="selectedTaxonId === item.id"
                class="bm-taxon-option"
                :class="{ 'is-selected': selectedTaxonId === item.id }"
                :disabled="!canDecide"
                :data-testid="`taxon-option-${item.id}`"
                @click="selectTaxon(item.id)"
              >
                <span class="bm-taxon-option__names">
                  <span class="bm-taxon-option__common">{{ item.commonName }}</span>
                  <span v-if="item.scientificName" class="bm-taxon-option__sci">
                    {{ item.scientificName }}
                  </span>
                </span>
                <span class="bm-taxon-option__tags">
                  <span class="bm-taxon-tag">{{ getCategoryLabel(item.category) }}</span>
                  <span
                    v-if="item.sensitiveByDefault"
                    class="bm-taxon-tag bm-taxon-tag--sensitive"
                  >
                    Sensitive by default
                  </span>
                </span>
              </button>

              <p v-if="filteredTaxa.length === 0" class="bm-empty-copy bm-taxon-empty">
                No curated Taxa match “{{ taxonSearch }}”.
              </p>
            </div>

            <UiCallout
              v-if="showSensitiveDefaultWarning"
              tone="warning"
              title="This Taxon is sensitive by default"
              class="bm-inline-callout"
              data-testid="sensitive-default-warning"
            >
              <strong>{{ selectedTaxon?.commonName }}</strong> is marked sensitive by default.
              Consider turning on <strong>Flag as Sensitive Record</strong> above before approving
              so its Public Location is masked to ~5 km.
            </UiCallout>

            <p v-if="decisionTaxonError" class="bm-field-error" data-testid="decision-taxon-error">
              {{ decisionTaxonError }}
            </p>
          </section>

          <section class="bm-card" data-testid="decision-panel">
            <h2 class="bm-card__title">Review decision</h2>

            <UiCallout
              v-if="!canDecide && decisionLockCopy"
              tone="info"
              :title="decisionLockCopy.title"
              data-testid="decision-locked-notice"
            >
              {{ decisionLockCopy.message }}
            </UiCallout>

            <form v-else class="bm-decision-form" novalidate @submit.prevent="handleDecisionSubmit">
              <div class="bm-decision-choices" role="radiogroup" aria-label="Decision outcome">
                <button
                  type="button"
                  role="radio"
                  :aria-checked="decisionAction === 'approve'"
                  class="bm-decision-choice"
                  :class="{ 'is-active': decisionAction === 'approve' }"
                  data-testid="decision-choice-approve"
                  @click="selectDecisionAction('approve')"
                >
                  <span class="bm-decision-choice__title">Approve</span>
                  <span class="bm-decision-choice__desc">
                    Publishes to Explore with confirmed Taxon and Public Location.
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  :aria-checked="decisionAction === 'request_changes'"
                  class="bm-decision-choice"
                  :class="{ 'is-active': decisionAction === 'request_changes' }"
                  data-testid="decision-choice-request_changes"
                  @click="selectDecisionAction('request_changes')"
                >
                  <span class="bm-decision-choice__title">Request Changes</span>
                  <span class="bm-decision-choice__desc">
                    Marks Needs Changes so the Contributor can revise and resubmit.
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  :aria-checked="decisionAction === 'reject'"
                  class="bm-decision-choice bm-decision-choice--danger"
                  :class="{ 'is-active': decisionAction === 'reject' }"
                  data-testid="decision-choice-reject"
                  @click="selectDecisionAction('reject')"
                >
                  <span class="bm-decision-choice__title">Reject</span>
                  <span class="bm-decision-choice__desc">
                    Will not be published; scheduled for deletion after 90 days.
                  </span>
                </button>
              </div>

              <div v-if="decisionAction !== 'approve'" class="bm-reason-field">
                <div class="bm-reason-field__head">
                  <label for="decision-reason" class="bm-field-label">
                    {{
                      decisionAction === 'reject'
                        ? 'Rejection reason (required)'
                        : 'Requested changes (required)'
                    }}
                  </label>
                  <span class="bm-char-counter" data-testid="reason-char-counter">
                    {{ normalizedReasonLength }} / {{ REVIEW_REASON_MAX_LENGTH }}
                  </span>
                </div>
                <textarea
                  id="decision-reason"
                  v-model="decisionReason"
                  rows="4"
                  class="bm-textarea"
                  :placeholder="
                    decisionAction === 'reject'
                      ? 'Explain clearly why this record cannot be accepted…'
                      : 'Tell the Contributor what evidence or details to clarify…'
                  "
                  data-testid="decision-reason-input"
                  @input="decisionReasonError = null"
                />
                <p class="bm-field-hint">
                  Line breaks are normalized to spaces before saving (max 1,000 characters).
                </p>
                <p
                  v-if="decisionReasonError"
                  class="bm-field-error"
                  data-testid="decision-reason-error"
                >
                  {{ decisionReasonError }}
                </p>
              </div>

              <div class="bm-decision-submit">
                <UiButton
                  type="submit"
                  :variant="decisionAction === 'approve' ? 'primary' : 'bark'"
                  :busy="isSubmittingDecision"
                  busy-label="Saving decision…"
                  data-testid="decision-submit-btn"
                >
                  {{
                    decisionAction === 'approve'
                      ? 'Approve & publish'
                      : decisionAction === 'request_changes'
                        ? 'Send change request'
                        : 'Review rejection…'
                  }}
                </UiButton>
              </div>
            </form>
          </section>
        </aside>
      </div>

      <UnclaimConfirmModal
        :open="unclaimModalOpen"
        :observation-title="observationTitle"
        :claimed-by-label="observation.claimedByMe ? 'you' : 'another Reviewer'"
        :is-submitting="isUnclaiming"
        :error-message="unclaimError"
        @close="unclaimModalOpen = false"
        @confirm="confirmUnclaim"
      />

      <RejectConfirmModal
        :open="rejectModalOpen"
        :observation-title="observationTitle"
        :reason="normalizeReviewReason(decisionReason)"
        :is-submitting="isSubmittingDecision"
        :error-message="rejectModalError"
        @close="rejectModalOpen = false"
        @confirm="confirmRejectDecision"
      />
    </template>
  </div>
</template>

<style scoped>
.bm-review-detail-page {
  margin-inline: auto;
  max-width: var(--bm-container-max);
  padding: var(--bm-space-6) var(--bm-space-6) var(--bm-space-12);
  width: 100%;
}

.bm-review-breadcrumb {
  margin-bottom: var(--bm-space-4);
}

.bm-review-back-link {
  color: var(--bm-brand-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.bm-review-back-link:hover {
  text-decoration: underline;
}

.bm-review-detail-banner {
  margin-bottom: var(--bm-space-5);
}

.bm-review-banner-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  margin-bottom: var(--bm-space-6);
}

.bm-detail-header__main {
  min-width: 0;
}

.bm-detail-header__badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--bm-space-2);
  margin-bottom: var(--bm-space-2);
}

.bm-detail-header__title {
  margin: 0;
  font-size: var(--bm-text-2xl);
  line-height: var(--bm-leading-tight);
}

.bm-detail-header__scientific {
  margin: var(--bm-space-1) 0 0;
  font-style: italic;
  color: var(--bm-ink-secondary);
}

.bm-detail-header__claimed {
  margin: var(--bm-space-1) 0 0;
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
}

.bm-detail-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-status-pill,
.bm-holder-pill,
.bm-coords-pill,
.bm-selected-pill,
.bm-saving-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.65rem;
  border-radius: var(--bm-radius-pill);
  font-size: var(--bm-text-xs);
  font-weight: 700;
}

.bm-status-pill--neutral {
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  border: 1px solid var(--bm-border-subtle);
}

.bm-status-pill--info,
.bm-status-pill--review {
  background: #e6f0f3;
  color: #1f5c6e;
  border: 1px solid #b8d3dc;
}

.bm-status-pill--active,
.bm-status-pill--success {
  background: #e5f1e8;
  color: #215732;
  border: 1px solid #b5d6be;
}

.bm-status-pill--planned,
.bm-status-pill--warning,
.bm-status-pill--sensitive {
  background: #fdf3e1;
  color: #845410;
  border: 1px solid #e3c284;
}

.bm-status-pill--danger {
  background: #fbeae7;
  color: #8f2d1f;
  border: 1px solid #e4b5ad;
}

.bm-holder-pill {
  background: var(--bm-bg-surface);
  color: var(--bm-ink-primary);
  border: 1px solid var(--bm-border-strong);
}

.bm-coords-pill {
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  border: 1px solid var(--bm-border-subtle);
  font-family: var(--bm-font-mono, ui-monospace, monospace);
}

.bm-selected-pill {
  background: #e5f1e8;
  color: #215732;
  border: 1px solid #b5d6be;
}

.bm-saving-pill {
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-muted);
}

.bm-review-workspace-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: var(--bm-space-6);
  align-items: start;
}

.bm-review-column {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  min-width: 0;
}

.bm-review-column--sticky {
  position: sticky;
  top: var(--bm-space-5);
}

.bm-card {
  background: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  padding: var(--bm-space-5);
  box-shadow: var(--bm-shadow-xs);
}

.bm-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
  margin-bottom: var(--bm-space-3);
}

.bm-card__title {
  margin: 0 0 var(--bm-space-3);
  font-size: var(--bm-text-lg);
  line-height: var(--bm-leading-snug);
}

.bm-card__header .bm-card__title {
  margin-bottom: 0;
}

.bm-card__hint {
  margin: var(--bm-space-3) 0 0;
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-photo-viewer {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-photo-stage {
  border-radius: var(--bm-radius-md);
  overflow: hidden;
  background: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
  aspect-ratio: 16 / 10;
}

.bm-photo-stage__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bm-photo-thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-photo-thumb {
  width: 4.5rem;
  height: 3.25rem;
  padding: 0;
  border-radius: var(--bm-radius-sm);
  overflow: hidden;
  border: 2px solid transparent;
  cursor: pointer;
  background: var(--bm-bg-subtle);
}

.bm-photo-thumb.is-active {
  border-color: var(--bm-brand-primary);
}

.bm-photo-thumb__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bm-meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: var(--bm-space-3) var(--bm-space-4);
  margin: 0;
}

.bm-meta-item__label {
  font-size: var(--bm-text-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--bm-ink-muted);
}

.bm-meta-item__value {
  margin: var(--bm-space-1) 0 0;
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-primary);
}

.bm-notes-list {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-4);
  padding-top: var(--bm-space-4);
  border-top: 1px solid var(--bm-border-subtle);
}

.bm-note-block__label {
  margin: 0 0 var(--bm-space-1);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--bm-ink-muted);
}

.bm-note-block__text {
  margin: 0;
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-primary);
  line-height: var(--bm-leading-relaxed);
}

.bm-privacy-footnote {
  margin: var(--bm-space-4) 0 0;
  padding-top: var(--bm-space-3);
  border-top: 1px solid var(--bm-border-subtle);
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  line-height: var(--bm-leading-normal);
}

.bm-map-fallback {
  height: 17.5rem;
  display: grid;
  place-items: center;
  border-radius: var(--bm-radius-lg);
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-ai-disclaimer-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.2rem 0.6rem;
  border-radius: var(--bm-radius-pill);
  background: #fdf3e1;
  border: 1px solid #e3c284;
  color: #845410;
  font-size: var(--bm-text-xs);
  font-weight: 700;
}

.bm-ai-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-ai-item {
  padding: var(--bm-space-3);
  border-radius: var(--bm-radius-md);
  background: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
}

.bm-ai-item__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-ai-item__name {
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-primary);
}

.bm-ai-item__sci {
  margin-left: var(--bm-space-2);
  font-style: italic;
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-secondary);
}

.bm-ai-item__conf {
  font-size: var(--bm-text-xs);
  font-weight: 700;
  color: var(--bm-ink-secondary);
}

.bm-ai-item__rationale {
  margin: var(--bm-space-1) 0 0;
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-secondary);
  line-height: var(--bm-leading-normal);
}

.bm-history-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-history-item {
  padding-left: var(--bm-space-3);
  border-left: 2px solid var(--bm-border-strong);
}

.bm-history-item__row {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-1) var(--bm-space-3);
}

.bm-history-item__action {
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-primary);
}

.bm-history-item__meta {
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
}

.bm-history-item__reason {
  margin: var(--bm-space-1) 0 0;
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-secondary);
}

.bm-sensitivity-control {
  margin-top: var(--bm-space-3);
}

.bm-inline-callout {
  margin-top: var(--bm-space-3);
}

.bm-taxon-search-wrap {
  margin-top: var(--bm-space-3);
}

.bm-field-label {
  display: block;
  font-size: var(--bm-text-xs);
  font-weight: 700;
  color: var(--bm-ink-primary);
  margin-bottom: var(--bm-space-1);
}

.bm-input,
.bm-textarea {
  width: 100%;
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-sm);
  background: var(--bm-bg-surface);
  color: var(--bm-ink-primary);
  font: inherit;
  font-size: var(--bm-text-sm);
  padding: var(--bm-space-2) var(--bm-space-3);
}

.bm-input:disabled,
.bm-textarea:disabled {
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-muted);
  cursor: not-allowed;
}

.bm-taxon-list {
  margin-top: var(--bm-space-3);
  max-height: 14rem;
  overflow-y: auto;
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  display: flex;
  flex-direction: column;
}

.bm-taxon-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--bm-space-2);
  padding: var(--bm-space-2) var(--bm-space-3);
  border: 0;
  border-bottom: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-surface);
  text-align: left;
  cursor: pointer;
}

.bm-taxon-option:last-child {
  border-bottom: 0;
}

.bm-taxon-option:hover:not(:disabled) {
  background: var(--bm-bg-subtle);
}

.bm-taxon-option.is-selected {
  background: #edf5ef;
}

.bm-taxon-option:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.bm-taxon-option__names {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.bm-taxon-option__common {
  font-size: var(--bm-text-sm);
  font-weight: 600;
  color: var(--bm-ink-primary);
}

.bm-taxon-option__sci {
  font-size: var(--bm-text-xs);
  font-style: italic;
  color: var(--bm-ink-secondary);
}

.bm-taxon-option__tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.25rem;
}

.bm-taxon-tag {
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.45rem;
  border-radius: var(--bm-radius-pill);
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
}

.bm-taxon-tag--sensitive {
  background: #fdf3e1;
  color: #845410;
}

.bm-taxon-empty {
  padding: var(--bm-space-3);
}

.bm-decision-form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-decision-choices {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-decision-choice {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: var(--bm-space-3);
  border-radius: var(--bm-radius-md);
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-surface);
  text-align: left;
  cursor: pointer;
}

.bm-decision-choice.is-active {
  border-color: var(--bm-brand-primary);
  background: #edf5ef;
}

.bm-decision-choice--danger.is-active {
  border-color: var(--bm-status-danger);
  background: #fbeae7;
}

.bm-decision-choice__title {
  font-size: var(--bm-text-sm);
  font-weight: 700;
  color: var(--bm-ink-primary);
}

.bm-decision-choice__desc {
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-secondary);
}

.bm-reason-field__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--bm-space-2);
}

.bm-char-counter {
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
}

.bm-field-hint {
  margin: var(--bm-space-1) 0 0;
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
}

.bm-field-error {
  margin: var(--bm-space-2) 0 0;
  font-size: var(--bm-text-xs);
  font-weight: 600;
  color: var(--bm-status-danger);
}

.bm-decision-submit {
  display: flex;
  justify-content: flex-end;
}

.bm-empty-copy {
  margin: 0;
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-review-loading {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-review-skeleton-header {
  height: 4.5rem;
  border-radius: var(--bm-radius-lg);
  background: var(--bm-bg-subtle);
}

.bm-review-skeleton-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: var(--bm-space-6);
}

.bm-review-skeleton-card {
  height: 20rem;
  border-radius: var(--bm-radius-lg);
  background: var(--bm-bg-subtle);
}

@media (max-width: 960px) {
  .bm-review-workspace-grid,
  .bm-review-skeleton-grid {
    grid-template-columns: 1fr;
  }

  .bm-review-column--sticky {
    position: static;
  }
}
</style>
