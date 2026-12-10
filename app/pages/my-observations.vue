<script setup lang="ts">
import ObservationEditForm from '~/components/observations/ObservationEditForm.vue'
import WithdrawConfirmModal from '~/components/observations/WithdrawConfirmModal.vue'
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import type {
  AiAnalysisSummary,
  ContributorObservation,
  TaxonSummary,
  UpdateObservationRequest,
} from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { formatObservationDate, getCategoryLabel } from '~/utils/explore'
import {
  AI_SUGGESTION_DISCLAIMER,
  MY_OBSERVATIONS_STATUS_FILTERS,
  canEditObservation,
  canRetryAiAnalysis,
  canWithdrawObservation,
  countObservationsByStatus,
  filterContributorObservations,
  formatExactLocation,
  getObservationCategory,
  getObservationStatusMeta,
  getObservationTitle,
  normalizeAiSuggestions,
  sortContributorObservations,
  type MyObservationStatusFilter,
} from '~/utils/myObservations'
import { getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

definePageMeta({
  layout: 'workspace',
})

useHead({
  title: 'My Observations',
})

const route = useRoute()
const router = useRouter()
const api = useApiClient()
const auth = useAuthSession()
const aiDisclaimer = AI_SUGGESTION_DISCLAIMER

const observations = ref<ContributorObservation[]>([])
const taxa = ref<TaxonSummary[]>([])
const isLoading = ref(false)
const loadError = ref<string | null>(null)
const actionBanner = ref<{ tone: 'info' | 'warning' | 'danger'; title: string; message: string } | null>(null)

const statusFilter = ref<MyObservationStatusFilter>('')
const selectedId = ref<string | null>(
  typeof route.query.id === 'string' && route.query.id.trim() ? route.query.id.trim() : null,
)
const isEditing = ref(false)
const isSavingEdit = ref(false)
const editError = ref<string | null>(null)

const isWithdrawModalOpen = ref(false)
const isWithdrawing = ref(false)
const withdrawError = ref<string | null>(null)

const isRetryingAi = ref(false)
const aiRetryError = ref<string | null>(null)
const aiRetryCooldowns = ref<Record<string, number>>({})
let cooldownTimer: ReturnType<typeof setInterval> | null = null

const sortedObservations = computed(() => sortContributorObservations(observations.value))
const statusCounts = computed(() => countObservationsByStatus(sortedObservations.value))
const filteredObservations = computed(() =>
  filterContributorObservations(sortedObservations.value, statusFilter.value),
)

const selectedObservation = computed<ContributorObservation | null>(() => {
  if (filteredObservations.value.length === 0) return null
  if (selectedId.value) {
    const match = filteredObservations.value.find((obs) => obs.id === selectedId.value)
    if (match) return match
  }
  return filteredObservations.value[0] ?? null
})

const selectedStatusMeta = computed(() =>
  selectedObservation.value ? getObservationStatusMeta(selectedObservation.value.status) : null,
)

const selectedAiSuggestions = computed(() =>
  selectedObservation.value ? normalizeAiSuggestions(selectedObservation.value.aiAnalysis) : [],
)

const selectedRetryCooldown = computed(() => {
  const id = selectedObservation.value?.id
  return id ? (aiRetryCooldowns.value[id] ?? 0) : 0
})

function getChipCount(value: MyObservationStatusFilter): number {
  return value === '' ? statusCounts.value.all : statusCounts.value[value]
}

function getSourceLabel(source?: 'web' | 'android'): string | null {
  if (source === 'android') return 'Android'
  if (source === 'web') return 'Web'
  return null
}

function getThumbToneClass(obs: ContributorObservation): string {
  return `bm-myobs-thumb--${getObservationCategory(obs)}`
}

function getStatusBadgeClass(status: ContributorObservation['status']): string {
  const tone = getObservationStatusMeta(status).tone
  return `bm-myobs-pill bm-myobs-pill--${tone}`
}

async function syncSelectedIdToUrl(id: string | null) {
  const current = typeof route.query.id === 'string' ? route.query.id : null
  if (current === id) return
  const nextQuery = { ...route.query }
  if (id) {
    nextQuery.id = id
  } else {
    delete nextQuery.id
  }
  await router.replace({ query: nextQuery })
}

function selectObservation(id: string) {
  selectedId.value = id
  isEditing.value = false
  editError.value = null
  aiRetryError.value = null
  actionBanner.value = null
  void syncSelectedIdToUrl(id)
}

function setStatusFilter(next: MyObservationStatusFilter) {
  statusFilter.value = next
  isEditing.value = false
  editError.value = null
  aiRetryError.value = null
}

watch(selectedObservation, (obs) => {
  if (obs && obs.id !== selectedId.value) {
    selectedId.value = obs.id
    void syncSelectedIdToUrl(obs.id)
  }
  if (!obs || !canEditObservation(obs)) {
    isEditing.value = false
  }
})

function startCooldownTimer() {
  if (cooldownTimer !== null) return
  cooldownTimer = setInterval(() => {
    const next: Record<string, number> = {}
    let hasActive = false
    for (const [id, seconds] of Object.entries(aiRetryCooldowns.value)) {
      if (seconds > 1) {
        next[id] = seconds - 1
        hasActive = true
      }
    }
    aiRetryCooldowns.value = next
    if (!hasActive && cooldownTimer !== null) {
      clearInterval(cooldownTimer)
      cooldownTimer = null
    }
  }, 1000)
}

function setCooldown(observationId: string, seconds: number) {
  aiRetryCooldowns.value = {
    ...aiRetryCooldowns.value,
    [observationId]: Math.max(1, Math.ceil(seconds)),
  }
  startCooldownTimer()
}

async function fetchMyObservations() {
  isLoading.value = true
  loadError.value = null
  try {
    const res = await api.get<ContributorObservation[]>('/v1/me/observations')
    observations.value = res.data
    if (selectedObservation.value) {
      selectedId.value = selectedObservation.value.id
    }
  } catch (error) {
    loadError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Unable to load your observations right now.'
  } finally {
    isLoading.value = false
  }
}

async function ensureTaxaLoaded() {
  if (taxa.value.length > 0) return
  try {
    const res = await api.get<TaxonSummary[]>('/v1/taxa', { auth: false })
    taxa.value = res.data
  } catch {
    // Non-fatal: Contributors can still edit with Claimed Name or keep existing Taxon.
  }
}

function openEditMode() {
  if (
    auth.needsConsent.value ||
    !selectedObservation.value ||
    !canEditObservation(selectedObservation.value)
  ) {
    return
  }
  editError.value = null
  actionBanner.value = null
  isEditing.value = true
  void ensureTaxaLoaded()
}

function cancelEditMode() {
  isEditing.value = false
  editError.value = null
}

function replaceObservationInList(updated: ContributorObservation) {
  const idx = observations.value.findIndex((obs) => obs.id === updated.id)
  if (idx === -1) {
    observations.value = [updated, ...observations.value]
  } else {
    const next = [...observations.value]
    next[idx] = updated
    observations.value = next
  }
}

async function handleEditSubmit(payload: UpdateObservationRequest) {
  const target = selectedObservation.value
  if (!target) return

  isSavingEdit.value = true
  editError.value = null
  actionBanner.value = null

  try {
    const res = await api.patch<ContributorObservation>(`/v1/observations/${target.id}`, payload)
    replaceObservationInList(res.data)
    isEditing.value = false
    actionBanner.value = {
      tone: 'info',
      title: 'Observation resubmitted',
      message: 'Your changes were saved and this observation is back in the Review Queue as Submitted.',
    }
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 409) {
      isEditing.value = false
      actionBanner.value = {
        tone: 'warning',
        title: 'Observation status changed',
        message: error.message || 'This observation can no longer be edited. Showing the latest status.',
      }
      await fetchMyObservations()
      return
    }
    editError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Unable to save your changes right now. Please try again.'
  } finally {
    isSavingEdit.value = false
  }
}

function openWithdrawModal() {
  if (
    auth.needsConsent.value ||
    !selectedObservation.value ||
    !canWithdrawObservation(selectedObservation.value)
  ) {
    return
  }
  withdrawError.value = null
  isWithdrawModalOpen.value = true
}

function closeWithdrawModal() {
  if (isWithdrawing.value) return
  isWithdrawModalOpen.value = false
  withdrawError.value = null
}

async function confirmWithdraw() {
  const target = selectedObservation.value
  if (!target) return

  isWithdrawing.value = true
  withdrawError.value = null
  actionBanner.value = null

  try {
    await api.post<{ status: string }>(`/v1/observations/${target.id}/withdraw`)
    replaceObservationInList({
      ...target,
      status: 'withdrawn',
      isClaimed: false,
      statusChangedAt: new Date().toISOString(),
    })
    isWithdrawModalOpen.value = false
    actionBanner.value = {
      tone: 'info',
      title: 'Observation withdrawn',
      message: 'Removed from the Review Queue. Withdrawn observations are deleted after 90 days.',
    }
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 409) {
      isWithdrawModalOpen.value = false
      actionBanner.value = {
        tone: 'warning',
        title: 'Observation status changed',
        message:
          error.message ||
          'A Reviewer claimed this observation before it could be withdrawn. Showing the latest status.',
      }
      await fetchMyObservations()
      return
    }
    withdrawError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Unable to withdraw this observation right now.'
  } finally {
    isWithdrawing.value = false
  }
}

async function retryAiAnalysis() {
  const target = selectedObservation.value
  if (
    auth.needsConsent.value ||
    !target ||
    !canRetryAiAnalysis(target) ||
    selectedRetryCooldown.value > 0
  ) {
    return
  }

  isRetryingAi.value = true
  aiRetryError.value = null
  actionBanner.value = null

  try {
    const res = await api.post<AiAnalysisSummary>(`/v1/me/observations/${target.id}/ai/retry`)
    replaceObservationInList({
      ...target,
      aiAnalysis: res.data,
    })
    if (res.data.status === 'failed' || res.feedback.opCode === 'AI_ANALYSIS_UNAVAILABLE') {
      aiRetryError.value =
        res.feedback.message ||
        'AI Analysis is still unavailable right now. A human Reviewer will still verify your record.'
    }
  } catch (error) {
    if (error instanceof ApiClientError) {
      if (error.status === 429) {
        const waitSeconds = error.retryAfterSeconds ?? 60
        setCooldown(target.id, waitSeconds)
        aiRetryError.value =
          error.message || `Please wait ${waitSeconds}s before retrying AI Analysis.`
      } else if (error.status === 409) {
        aiRetryError.value = error.message
        await fetchMyObservations()
      } else {
        aiRetryError.value = error.message
      }
    } else {
      aiRetryError.value = 'Unable to retry AI Analysis right now.'
    }
  } finally {
    isRetryingAi.value = false
  }
}

onMounted(() => {
  void fetchMyObservations()
})

onBeforeUnmount(() => {
  if (cooldownTimer !== null) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
})
</script>

<template>
  <section class="bm-myobs-page" data-testid="my-observations-page">
    <div class="bm-container bm-myobs-wrap">
      <header class="bm-myobs-header">
        <div class="bm-myobs-header__copy">
          <h1 class="bm-myobs-header__title">My Observations</h1>
          <p class="bm-myobs-header__subtitle">
            Everything you’ve sent from the web and the Android app. Select one to see its status.
          </p>
        </div>
        <div class="bm-myobs-header__actions">
          <UiButton
            to="/submit"
            variant="primary"
            size="sm"
            class="bm-myobs-header__mobile-cta"
          >
            New observation
          </UiButton>
        </div>
      </header>

    <UiCallout
      v-if="auth.needsConsent.value"
      tone="warning"
      title="Updated Contributor Consent required for changes"
      class="bm-myobs-banner"
      data-testid="my-observations-consent-banner"
    >
      <p class="bm-myobs-banner__text">
        You can still view your submitted observations and Exact Locations here. Accept the current
        Privacy Notice and CC BY-NC 4.0 license before editing, withdrawing, or retrying AI Analysis.
      </p>
      <div class="bm-myobs-banner__action">
        <UiButton to="/onboarding/consent?redirect=/my-observations" variant="bark" size="sm">
          Review and accept notice
        </UiButton>
      </div>
    </UiCallout>

    <UiCallout
      v-if="actionBanner"
      :tone="actionBanner.tone"
      :title="actionBanner.title"
      class="bm-myobs-banner"
      data-testid="my-observations-action-banner"
    >
      {{ actionBanner.message }}
    </UiCallout>

    <!-- Status Filter Chips -->
    <nav
      class="bm-myobs-filters"
      aria-label="Filter observations by status"
      data-testid="my-observations-status-filters"
    >
      <button
        v-for="chip in MY_OBSERVATIONS_STATUS_FILTERS"
        :key="chip.value || 'all'"
        type="button"
        class="bm-myobs-chip"
        :class="{ 'bm-myobs-chip--active': statusFilter === chip.value }"
        :aria-pressed="statusFilter === chip.value"
        :data-testid="`status-filter-${chip.value || 'all'}`"
        @click="setStatusFilter(chip.value)"
      >
        <span>{{ chip.label }}</span>
        <span class="bm-myobs-chip__count">{{ getChipCount(chip.value) }}</span>
      </button>
    </nav>

    <!-- Loading / Error States -->
    <div v-if="isLoading && observations.length === 0" class="bm-myobs-state bm-card">
      <p class="bm-myobs-state__text">Loading your observations…</p>
    </div>

    <UiCallout
      v-else-if="loadError && observations.length === 0"
      tone="danger"
      title="Could not load your observations"
      data-testid="my-observations-load-error"
    >
      <p class="bm-myobs-banner__text">{{ loadError }}</p>
      <div class="bm-myobs-banner__action">
        <UiButton variant="secondary" size="sm" @click="fetchMyObservations">
          Try again
        </UiButton>
      </div>
    </UiCallout>

    <!-- Empty (no observations submitted yet) -->
    <section
      v-else-if="observations.length === 0"
      class="bm-myobs-empty bm-card"
      data-testid="my-observations-empty"
    >
      <h2 class="bm-myobs-empty__title">No observations submitted yet</h2>
      <p class="bm-myobs-empty__body">
        Record your first wildlife observation in Leyte. Once submitted, you can track its review status,
        see your unverified AI-assisted suggestion, and respond if a Reviewer requests changes.
      </p>
      <UiButton to="/submit" variant="primary">
        Submit an observation
      </UiButton>
    </section>

    <!-- Master-Detail Workspace -->
    <div v-else class="bm-myobs-grid">
      <!-- Left List Column -->
      <section class="bm-myobs-list-card bm-card" aria-label="Your submitted observations">
        <div
          v-if="filteredObservations.length === 0"
          class="bm-myobs-list-empty"
          data-testid="my-observations-filter-empty"
        >
          <p class="bm-myobs-list-empty__text">
            No observations with status
            <strong>{{ getObservationStatusMeta(statusFilter as ContributorObservation['status']).label }}</strong>.
          </p>
          <UiButton variant="secondary" size="sm" @click="setStatusFilter('')">
            Show all observations
          </UiButton>
        </div>

        <ul v-else class="bm-myobs-list" data-testid="my-observations-list">
          <li v-for="obs in filteredObservations" :key="obs.id">
            <button
              type="button"
              class="bm-myobs-row"
              :class="{ 'bm-myobs-row--selected': selectedObservation?.id === obs.id }"
              :aria-current="selectedObservation?.id === obs.id ? 'true' : undefined"
              :data-testid="`observation-row-${obs.id}`"
              @click="selectObservation(obs.id)"
            >
              <span
                class="bm-myobs-thumb"
                :class="getThumbToneClass(obs)"
                aria-hidden="true"
              >
                <img
                  v-if="obs.thumbnailUrl || obs.photoUrls?.[0]"
                  :src="obs.thumbnailUrl || obs.photoUrls?.[0]"
                  :alt="getObservationTitle(obs)"
                  class="bm-myobs-thumb__img"
                >
                <span
                  v-else
                  class="bm-myobs-thumb__icon"
                  v-html="getWildlifeCategoryIconSvg(getObservationCategory(obs))"
                />
              </span>

              <span class="bm-myobs-row__body">
                <span class="bm-myobs-row__title">{{ getObservationTitle(obs) }}</span>
                <span class="bm-myobs-row__meta">
                  <span>{{ formatObservationDate(obs.observedOn) }}</span>
                  <span v-if="getSourceLabel(obs.source)" class="bm-myobs-row__source">
                    {{ getSourceLabel(obs.source) }}
                  </span>
                </span>
              </span>

              <span :class="getStatusBadgeClass(obs.status)">
                {{ getObservationStatusMeta(obs.status).label }}
              </span>
            </button>
          </li>
        </ul>

        <p class="bm-myobs-list-card__footer">
          Rejected and withdrawn observations are deleted 90 days after the decision.
        </p>
      </section>

      <!-- Right Detail / Edit Column -->
      <section
        v-if="selectedObservation && selectedStatusMeta"
        class="bm-myobs-detail-card bm-card"
        data-testid="observation-detail-panel"
      >
        <ObservationEditForm
          v-if="isEditing"
          :observation="selectedObservation"
          :taxa="taxa"
          :is-saving="isSavingEdit"
          :error-message="editError"
          @cancel="cancelEditMode"
          @submit="handleEditSubmit"
        />

        <template v-else>
          <div class="bm-myobs-detail__intro">
            <div class="bm-myobs-detail__head">
              <div
                class="bm-myobs-detail__thumb"
                :class="getThumbToneClass(selectedObservation)"
                aria-hidden="true"
              >
                <img
                  v-if="selectedObservation.thumbnailUrl || selectedObservation.photoUrls?.[0]"
                  :src="selectedObservation.thumbnailUrl || selectedObservation.photoUrls?.[0]"
                  :alt="getObservationTitle(selectedObservation)"
                  class="bm-myobs-thumb__img"
                >
                <span
                  v-else
                  class="bm-myobs-detail__thumb-icon"
                  v-html="getWildlifeCategoryIconSvg(getObservationCategory(selectedObservation))"
                />
              </div>

              <div class="bm-myobs-detail__title-block">
                <span
                  :class="getStatusBadgeClass(selectedObservation.status)"
                  data-testid="detail-status-badge"
                >
                  {{ selectedStatusMeta.label }}
                </span>
                <h2 class="bm-myobs-detail__title" data-testid="detail-title">
                  {{ getObservationTitle(selectedObservation) }}
                </h2>
                <p
                  v-if="selectedObservation.taxon?.scientificName"
                  class="bm-myobs-detail__scientific"
                >
                  {{ selectedObservation.taxon.scientificName }}
                </p>
                <p class="bm-myobs-detail__meta">
                  <span>{{ getCategoryLabel(getObservationCategory(selectedObservation)) }}</span>
                  <span>Seen {{ formatObservationDate(selectedObservation.observedOn) }}</span>
                  <span v-if="getSourceLabel(selectedObservation.source)">
                    {{ getSourceLabel(selectedObservation.source) }}
                  </span>
                </p>
              </div>
            </div>

            <p class="bm-myobs-detail__explanation">
              {{ selectedStatusMeta.explanation }}
            </p>
          </div>

          <!-- Reviewer's Reason (Needs Changes / Rejected) -->
          <div
            v-if="
              selectedObservation.reviewReason &&
              (selectedObservation.status === 'needs_changes' ||
                selectedObservation.status === 'rejected')
            "
            class="bm-myobs-reason"
            :class="{
              'bm-myobs-reason--rejected': selectedObservation.status === 'rejected',
            }"
            data-testid="detail-reviewer-reason"
          >
            <div class="bm-myobs-reason__label">Reviewer’s reason</div>
            <p class="bm-myobs-reason__text">{{ selectedObservation.reviewReason }}</p>
          </div>

          <!-- Exact Location & Field Notes -->
          <div class="bm-myobs-facts">
            <div class="bm-myobs-fact" data-testid="detail-exact-location">
              <span class="bm-myobs-fact__label">Exact Location</span>
              <div class="bm-myobs-fact__value-row">
                <span class="bm-myobs-fact__coords">
                  {{
                    formatExactLocation(
                      selectedObservation.exactLocation,
                      selectedObservation.locationAccuracyM,
                    )
                  }}
                </span>
                <span
                  v-if="selectedObservation.isSensitive"
                  class="bm-myobs-sensitive-tag"
                  data-testid="detail-sensitive-badge"
                >
                  Sensitive Record
                </span>
              </div>
              <p class="bm-myobs-fact__hint">
                Visible only to you and Reviewers.
                <template v-if="selectedObservation.isSensitive">
                  Public Explore shows an ~5 km generalized area once approved.
                </template>
              </p>
            </div>

            <div v-if="selectedObservation.fieldNotes" class="bm-myobs-fact">
              <span class="bm-myobs-fact__label">Field notes</span>
              <p class="bm-myobs-fact__notes">{{ selectedObservation.fieldNotes }}</p>
            </div>
          </div>

          <!-- AI-assisted suggestion (dashed box) -->
          <div class="bm-ai-box bm-myobs-ai" data-testid="detail-ai-box">
            <div class="bm-myobs-ai__head">
              <span class="bm-myobs-ai__disclaimer" data-testid="detail-ai-disclaimer">
                {{ aiDisclaimer }}
              </span>
              <span class="bm-myobs-ai__pill">Not verified</span>
            </div>

            <template v-if="selectedObservation.aiAnalysis?.status === 'completed' && selectedAiSuggestions.length > 0">
              <ul class="bm-myobs-ai__list" data-testid="detail-ai-suggestions">
                <li
                  v-for="(suggestion, idx) in selectedAiSuggestions"
                  :key="`${suggestion.commonName}-${idx}`"
                  class="bm-myobs-ai__item"
                  :class="{ 'bm-myobs-ai__item--primary': idx === 0 }"
                >
                  <div class="bm-myobs-ai__species">
                    <strong>{{ suggestion.commonName }}</strong>
                    <em v-if="suggestion.scientificName"> ({{ suggestion.scientificName }})</em>
                    <span v-if="suggestion.confidenceLabel" class="bm-myobs-ai__confidence">
                      ({{ suggestion.confidenceLabel }})
                    </span>
                  </div>
                  <p v-if="suggestion.rationale" class="bm-myobs-ai__rationale">
                    {{ suggestion.rationale }}
                  </p>
                </li>
              </ul>
              <p class="bm-myobs-ai__note">
                Only you and Reviewers see this, and it never decides anything.
              </p>
            </template>

            <template v-else-if="selectedObservation.aiAnalysis?.status === 'failed'">
              <p class="bm-myobs-ai__note" data-testid="detail-ai-failed">
                AI Analysis could not be generated for this observation. Failures never block
                submission or human review.
              </p>

              <p v-if="aiRetryError" class="bm-myobs-ai__error" role="alert" data-testid="detail-ai-error">
                {{ aiRetryError }}
              </p>

              <div v-if="canRetryAiAnalysis(selectedObservation)" class="bm-myobs-ai__actions">
                <UiButton
                  variant="secondary"
                  size="sm"
                  :loading="isRetryingAi"
                  :disabled="auth.needsConsent.value || selectedRetryCooldown > 0"
                  data-testid="retry-ai-btn"
                  @click="retryAiAnalysis"
                >
                  {{
                    selectedRetryCooldown > 0
                      ? `Retry AI Analysis (${selectedRetryCooldown}s)`
                      : 'Retry AI Analysis'
                  }}
                </UiButton>
              </div>
            </template>

            <template v-else-if="selectedObservation.aiAnalysis?.status === 'pending' || selectedObservation.aiAnalysis?.status === 'processing'">
              <p class="bm-myobs-ai__note">
                AI Analysis is running in the background. It is only visible to you and Reviewers
                and never blocks review.
              </p>
            </template>

            <template v-else>
              <p class="bm-myobs-ai__note">
                No AI-assisted suggestion is available for this observation. A human Reviewer will
                verify your record.
              </p>
            </template>
          </div>

          <!-- Action Footer -->
          <div class="bm-myobs-actions" data-testid="detail-actions">
            <UiButton
              v-if="canEditObservation(selectedObservation)"
              variant="primary"
              :disabled="auth.needsConsent.value"
              data-testid="edit-resubmit-btn"
              @click="openEditMode"
            >
              Edit and resubmit
            </UiButton>

            <UiButton
              v-if="canWithdrawObservation(selectedObservation)"
              variant="secondary"
              :disabled="auth.needsConsent.value"
              data-testid="withdraw-btn"
              @click="openWithdrawModal"
            >
              Withdraw observation
            </UiButton>

            <p
              v-else-if="selectedObservation.status === 'claimed' || selectedObservation.isClaimed"
              class="bm-myobs-actions__locked"
              data-testid="withdraw-locked-note"
            >
              Withdrawal is disabled while a Reviewer has claimed this observation.
            </p>
          </div>
        </template>
      </section>
    </div>

      <WithdrawConfirmModal
        :open="isWithdrawModalOpen"
        :observation-title="selectedObservation ? getObservationTitle(selectedObservation) : ''"
        :is-submitting="isWithdrawing"
        :error-message="withdrawError"
        @close="closeWithdrawModal"
        @confirm="confirmWithdraw"
      />
    </div>
  </section>
</template>

<style scoped>
.bm-myobs-page {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-6) var(--bm-space-12);
}

.bm-myobs-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-myobs-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
}

.bm-myobs-header__copy {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.bm-myobs-header__title {
  margin: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-3xl);
  font-weight: 500;
  letter-spacing: -0.02em;
  line-height: var(--bm-leading-tight);
  color: var(--bm-ink-primary);
  overflow-wrap: break-word;
  min-width: 0;
}

.bm-myobs-header__subtitle {
  margin: 0;
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
  color: var(--bm-ink-secondary);
  max-width: 64ch;
}

.bm-myobs-header__mobile-cta {
  display: none;
}

.bm-myobs-banner__text {
  margin: 0;
}

.bm-myobs-banner__action {
  margin-top: var(--bm-space-3);
}

/* Status Filter Chips */
.bm-myobs-filters {
  display: flex;
  gap: var(--bm-space-2);
  overflow-x: auto;
  padding-bottom: var(--bm-space-1);
  scrollbar-width: thin;
}

.bm-myobs-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--bm-space-2);
  padding: 0.45rem 0.9rem;
  border-radius: var(--bm-radius-pill);
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-surface);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast),
    color var(--bm-transition-fast);
}

.bm-myobs-chip:hover:not(.bm-myobs-chip--active):not(:disabled) {
  background: var(--bm-bg-card-hover);
  border-color: var(--bm-border-strong);
  color: var(--bm-ink-primary);
}

.bm-myobs-chip:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-myobs-chip:active {
  transform: translateY(1px);
}

.bm-myobs-chip:disabled,
.bm-myobs-row:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.bm-myobs-chip--active {
  background: var(--bm-brand-primary);
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-myobs-chip--active:hover:not(:disabled) {
  background: var(--bm-brand-primary-hover);
  border-color: var(--bm-brand-primary-hover);
  color: var(--bm-ink-inverse);
}

.bm-myobs-chip__count {
  font-variant-numeric: tabular-nums;
  font-size: var(--bm-text-xs);
  opacity: 0.85;
}

/* Master-Detail Grid */
.bm-myobs-grid {
  display: grid;
  grid-template-columns: minmax(320px, 420px) minmax(0, 1fr);
  gap: var(--bm-space-6);
  align-items: start;
}

.bm-myobs-list-card {
  padding: var(--bm-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-myobs-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-myobs-row {
  width: 100%;
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--bm-space-3);
  padding: var(--bm-space-3);
  border-radius: var(--bm-radius-md);
  border: 1.5px solid transparent;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}

.bm-myobs-row:hover {
  background: var(--bm-bg-canvas);
}

.bm-myobs-row--selected {
  background: var(--bm-bg-canvas);
  border-color: var(--bm-brand-primary);
}

.bm-myobs-row:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-myobs-row:active {
  transform: translateY(1px);
}

.bm-myobs-thumb {
  width: 44px;
  height: 44px;
  border-radius: var(--bm-radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.bm-myobs-thumb__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.bm-myobs-thumb__icon :deep(svg) {
  width: 22px;
  height: 22px;
  display: block;
}

.bm-myobs-thumb--bird {
  background: var(--bm-cat-bird-soft);
  color: var(--bm-cat-bird-ink);
}

.bm-myobs-thumb--mammal {
  background: var(--bm-cat-mammal-soft);
  color: var(--bm-cat-mammal-ink);
}

.bm-myobs-thumb--reptile {
  background: var(--bm-cat-reptile-soft);
  color: var(--bm-cat-reptile-ink);
}

.bm-myobs-thumb--amphibian {
  background: var(--bm-cat-amphibian-soft);
  color: var(--bm-cat-amphibian-ink);
}

.bm-myobs-thumb--insect {
  background: var(--bm-cat-insect-soft);
  color: var(--bm-cat-insect-ink);
}

.bm-myobs-thumb--other {
  background: var(--bm-cat-other-soft);
  color: var(--bm-cat-other-ink);
}

.bm-myobs-row__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 0.15rem;
}

.bm-myobs-row__title {
  font-size: 0.93rem;
  font-weight: 700;
  color: var(--bm-ink-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bm-myobs-row__meta {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.79rem;
  color: var(--bm-ink-secondary);
}

.bm-myobs-row__source {
  color: var(--bm-ink-muted);
}

.bm-myobs-list-card__footer {
  margin: 0.25rem 0 0;
  padding: 0.7rem 0.35rem 0.1rem;
  border-top: 1px solid var(--bm-border-subtle);
  font-size: 0.78rem;
  color: var(--bm-ink-muted);
  line-height: 1.45;
}

/* Status Pills */
.bm-myobs-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.22rem 0.62rem;
  border-radius: var(--bm-radius-pill);
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}

.bm-myobs-pill--planned {
  background: var(--bm-status-planned-soft);
  color: var(--bm-status-planned);
}

.bm-myobs-pill--neutral {
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
}

.bm-myobs-pill--review {
  background: var(--bm-status-review-soft);
  color: var(--bm-status-review);
}

.bm-myobs-pill--active {
  background: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-myobs-pill--danger {
  background: var(--bm-status-danger-soft);
  color: var(--bm-status-danger);
}

/* Detail Card */
.bm-myobs-detail-card {
  padding: var(--bm-space-6);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-myobs-detail__intro {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-myobs-detail__head {
  display: flex;
  align-items: flex-start;
  gap: var(--bm-space-4);
}

.bm-myobs-detail__thumb {
  width: 88px;
  height: 88px;
  border-radius: var(--bm-radius-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.bm-myobs-detail__thumb-icon :deep(svg) {
  width: 40px;
  height: 40px;
  display: block;
}

.bm-myobs-detail__title-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
  min-width: 0;
}

.bm-myobs-detail__title {
  margin: 0.15rem 0 0;
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--bm-ink-primary);
  line-height: 1.25;
  overflow-wrap: break-word;
  min-width: 0;
}

.bm-myobs-detail__scientific {
  margin: 0;
  font-size: 0.9rem;
  font-style: italic;
  color: var(--bm-ink-secondary);
}

.bm-myobs-detail__meta {
  margin: 0.15rem 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  font-size: 0.84rem;
  color: var(--bm-ink-secondary);
}

.bm-myobs-detail__explanation {
  margin: 0;
  font-size: 0.92rem;
  color: var(--bm-ink-primary);
  line-height: 1.5;
  max-width: 64ch;
}

/* Reviewer's Reason */
.bm-myobs-reason {
  padding: var(--bm-space-4);
  border-radius: var(--bm-radius-md);
  background: var(--bm-status-planned-soft);
  border: 1px solid var(--bm-border-subtle);
}

.bm-myobs-reason--rejected {
  background: var(--bm-status-danger-soft);
}

.bm-myobs-reason__label {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--bm-status-planned);
  margin-bottom: var(--bm-space-1);
}

.bm-myobs-reason--rejected .bm-myobs-reason__label {
  color: var(--bm-status-danger);
}

.bm-myobs-reason__text {
  margin: 0;
  font-size: 0.92rem;
  color: var(--bm-ink-primary);
  line-height: var(--bm-leading-normal);
}

/* Facts: Exact Location & Notes */
.bm-myobs-facts {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  padding-block: var(--bm-space-4);
  border-top: 1px solid var(--bm-border-subtle);
  border-bottom: 1px solid var(--bm-border-subtle);
}

.bm-myobs-fact {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.bm-myobs-fact__label {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--bm-ink-muted);
}

.bm-myobs-fact__value-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.bm-myobs-fact__coords {
  font-size: 0.92rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--bm-ink-primary);
}

.bm-myobs-sensitive-tag {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  background: var(--bm-status-planned-soft);
  color: var(--bm-status-planned);
  font-size: 0.73rem;
  font-weight: 700;
}

.bm-myobs-fact__hint {
  margin: 0;
  font-size: 0.8rem;
  color: var(--bm-ink-muted);
  line-height: 1.45;
}

.bm-myobs-fact__notes {
  margin: 0;
  font-size: 0.9rem;
  color: var(--bm-ink-primary);
  line-height: 1.55;
  max-width: 64ch;
}

/* AI Box */
.bm-myobs-ai {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.bm-myobs-ai__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.bm-myobs-ai__disclaimer {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--bm-ink-primary);
}

.bm-myobs-ai__pill {
  display: inline-flex;
  padding: 0.16rem 0.55rem;
  border-radius: var(--bm-radius-pill);
  background: var(--bm-status-planned-soft);
  color: var(--bm-status-planned);
  font-size: 0.74rem;
  font-weight: 600;
}

.bm-myobs-ai__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.bm-myobs-ai__item {
  font-size: 0.88rem;
  color: var(--bm-ink-primary);
}

.bm-myobs-ai__item:not(.bm-myobs-ai__item--primary) {
  padding-top: 0.45rem;
  border-top: 1px dashed var(--bm-border-subtle);
  color: var(--bm-ink-muted);
}

.bm-myobs-ai__confidence {
  font-size: 0.82rem;
  color: var(--bm-ink-muted);
  font-variant-numeric: tabular-nums;
}

.bm-myobs-ai__rationale {
  margin: 0.2rem 0 0;
  font-size: 0.83rem;
  color: var(--bm-ink-muted);
  line-height: 1.45;
}

.bm-myobs-ai__note {
  margin: 0;
  font-size: 0.84rem;
  color: var(--bm-ink-muted);
  line-height: 1.45;
}

.bm-myobs-ai__error {
  margin: 0;
  font-size: 0.84rem;
  color: var(--bm-status-danger);
}

.bm-myobs-ai__actions {
  margin-top: 0.2rem;
}

/* Action Footer */
.bm-myobs-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--bm-space-3);
  padding-top: var(--bm-space-4);
  border-top: 1px solid var(--bm-border-subtle);
}

.bm-myobs-actions__locked {
  margin: 0;
  font-size: 0.84rem;
  color: var(--bm-ink-muted);
}

/* Empty & Loading States */
.bm-myobs-state,
.bm-myobs-empty,
.bm-myobs-list-empty {
  padding: 2rem 1.5rem;
  text-align: left;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}

.bm-myobs-state__text,
.bm-myobs-list-empty__text {
  margin: 0;
  color: var(--bm-ink-muted);
  font-size: 0.92rem;
}

.bm-myobs-empty__title {
  margin: 0;
  font-size: 1.2rem;
  color: var(--bm-ink-primary);
}

.bm-myobs-empty__body {
  margin: 0;
  color: var(--bm-ink-muted);
  font-size: 0.92rem;
  line-height: 1.5;
  max-width: 56ch;
}

@media (max-width: 960px) {
  .bm-myobs-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .bm-myobs-header__mobile-cta {
    display: inline-flex;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-myobs-chip,
  .bm-myobs-row {
    transition: none;
  }

  .bm-myobs-chip:active,
  .bm-myobs-row:active {
    transform: none;
  }
}

@media (max-width: 560px) {
  .bm-myobs-detail-card {
    padding: var(--bm-space-4);
  }

  .bm-myobs-detail__head {
    flex-direction: column;
  }

  .bm-myobs-row {
    grid-template-columns: 38px minmax(0, 1fr);
  }

  .bm-myobs-row .bm-myobs-pill {
    grid-column: 2;
    justify-self: start;
  }
}
</style>
