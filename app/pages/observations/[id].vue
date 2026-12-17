<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import type { PublicObservationDetail } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import {
  formatObservationDate,
  getCategoryLabel,
  isSensitiveObservation,
} from '~/utils/explore'
import {
  CC_BY_NC_LICENSE_URL,
  DEFAULT_GRID_PRECISION_KM,
  formatPublicLocationText,
  getObservationFieldNotes,
  normalizePublicObservationDetail,
  resolveBackToExploreHref,
} from '~/utils/observationDetail'
import { getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

definePageMeta({
  layout: 'workspace',
})

const route = useRoute()
const api = useApiClient()

const observationId = computed(() => {
  const raw = route.params.id
  return Array.isArray(raw) ? (raw[0] ?? '').trim() : String(raw ?? '').trim()
})

const observation = ref<PublicObservationDetail | null>(null)
const isLoading = ref(true)
const isRefreshingPhotos = ref(false)
const notFound = ref(false)
const loadError = ref<string | null>(null)

const activePhotoIndex = ref(0)
const failedPhotoUrls = ref<string[]>([])
const hasAutoRefreshedMedia = ref(false)
const mediaRefreshNonce = ref(0)
const isLightboxOpen = ref(false)

const galleryTriggerBtn = ref<HTMLButtonElement | null>(null)
const lightboxCloseBtn = ref<HTMLButtonElement | null>(null)

const backToExploreHref = ref('/explore')

let fetchSequence = 0

useHead(() => ({
  title: observation.value
    ? `${observation.value.taxon.commonName} — Observation`
    : notFound.value
      ? 'Observation Not Found'
      : 'Observation Detail',
}))

const isSensitive = computed(() =>
  observation.value ? isSensitiveObservation(observation.value) : false,
)

const gridPrecisionKm = computed(
  () => observation.value?.publicLocation.gridPrecisionKm ?? DEFAULT_GRID_PRECISION_KM,
)

const formattedDate = computed(() =>
  observation.value ? formatObservationDate(observation.value.observedOn) : '',
)

const formattedLocation = computed(() =>
  observation.value
    ? formatPublicLocationText(observation.value.publicLocation, isSensitive.value)
    : '',
)

const fieldNotes = computed(() =>
  observation.value ? getObservationFieldNotes(observation.value) : [],
)

const photoUrls = computed(() => observation.value?.photoUrls ?? [])

const activePhotoUrl = computed(() => photoUrls.value[activePhotoIndex.value] ?? null)

const isActivePhotoUnavailable = computed(() => {
  if (!activePhotoUrl.value) return false
  return failedPhotoUrls.value.includes(activePhotoUrl.value)
})

const categoryIconSvg = computed(() =>
  observation.value ? getWildlifeCategoryIconSvg(observation.value.taxon.category) : '',
)

async function fetchObservation(options: { silentRefresh?: boolean } = {}) {
  const id = observationId.value
  const silentRefresh = options.silentRefresh === true
  const seq = ++fetchSequence

  if (!id) {
    observation.value = null
    notFound.value = true
    loadError.value = null
    isLoading.value = false
    return
  }

  if (silentRefresh) {
    isRefreshingPhotos.value = true
  } else {
    isLoading.value = true
    notFound.value = false
    loadError.value = null
  }

  try {
    const response = await api.get<PublicObservationDetail>(
      `/v1/observations/${encodeURIComponent(id)}`,
      { auth: false },
    )

    if (seq !== fetchSequence) return

    const normalized = normalizePublicObservationDetail(response.data)
    observation.value = normalized
    notFound.value = false
    loadError.value = null
    failedPhotoUrls.value = []
    mediaRefreshNonce.value += 1

    if (activePhotoIndex.value >= normalized.photoUrls.length) {
      activePhotoIndex.value = 0
    }
  } catch (error) {
    if (seq !== fetchSequence) return

    if (silentRefresh && observation.value) {
      if (activePhotoUrl.value && !failedPhotoUrls.value.includes(activePhotoUrl.value)) {
        failedPhotoUrls.value = [...failedPhotoUrls.value, activePhotoUrl.value]
      }
      return
    }

    observation.value = null
    if (error instanceof ApiClientError && (error.status === 404 || error.opCode === 'NOT_FOUND')) {
      notFound.value = true
      loadError.value = null
    } else {
      notFound.value = false
      loadError.value =
        error instanceof ApiClientError
          ? error.message
          : 'Could not load this observation right now.'
    }
  } finally {
    if (seq === fetchSequence) {
      isLoading.value = false
      isRefreshingPhotos.value = false
    }
  }
}

function selectPhoto(index: number) {
  if (index < 0 || index >= photoUrls.value.length) return
  activePhotoIndex.value = index
}

function showPreviousPhoto() {
  if (photoUrls.value.length <= 1) return
  activePhotoIndex.value =
    (activePhotoIndex.value - 1 + photoUrls.value.length) % photoUrls.value.length
}

function showNextPhoto() {
  if (photoUrls.value.length <= 1) return
  activePhotoIndex.value = (activePhotoIndex.value + 1) % photoUrls.value.length
}

function openLightbox() {
  if (!activePhotoUrl.value || isActivePhotoUnavailable.value) return
  isLightboxOpen.value = true
  void nextTick(() => {
    lightboxCloseBtn.value?.focus()
  })
}

function closeLightbox() {
  isLightboxOpen.value = false
  void nextTick(() => {
    galleryTriggerBtn.value?.focus()
  })
}

function onPhotoError(url: string) {
  if (!hasAutoRefreshedMedia.value && !isRefreshingPhotos.value) {
    hasAutoRefreshedMedia.value = true
    void fetchObservation({ silentRefresh: true })
    return
  }

  if (!failedPhotoUrls.value.includes(url)) {
    failedPhotoUrls.value = [...failedPhotoUrls.value, url]
  }
}

function onReloadPhotos() {
  void fetchObservation({ silentRefresh: true })
}

function onWindowKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  const isTyping =
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  if (isTyping) return

  if (event.key === 'Escape' && isLightboxOpen.value) {
    event.preventDefault()
    closeLightbox()
    return
  }

  if (photoUrls.value.length > 1) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      showPreviousPhoto()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      showNextPhoto()
    }
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    const historyBack = (window.history.state as { back?: unknown } | null)?.back
    backToExploreHref.value = resolveBackToExploreHref(historyBack)
    window.addEventListener('keydown', onWindowKeydown)
  }
  void fetchObservation()
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onWindowKeydown)
  }
})

watch(observationId, (nextId, prevId) => {
  if (nextId === prevId) return
  activePhotoIndex.value = 0
  failedPhotoUrls.value = []
  hasAutoRefreshedMedia.value = false
  isLightboxOpen.value = false
  void fetchObservation()
})
</script>

<template>
  <section class="bm-detail-page" aria-label="Approved Observation detail">
    <div class="bm-detail-topbar">
      <NuxtLink
        :to="backToExploreHref"
        class="bm-detail-back-link"
        data-testid="back-to-explore"
      >
        <span aria-hidden="true">←</span>
        <span>Back to Explore</span>
      </NuxtLink>
    </div>

    <div v-if="isLoading" class="bm-detail-loading" data-testid="observation-loading" role="status">
      <div class="bm-detail-skeleton bm-detail-skeleton--media" />
      <div class="bm-detail-skeleton-col">
        <div class="bm-detail-skeleton bm-detail-skeleton--title" />
        <div class="bm-detail-skeleton bm-detail-skeleton--card" />
        <div class="bm-detail-skeleton bm-detail-skeleton--map" />
      </div>
    </div>

    <div
      v-else-if="notFound"
      class="bm-card bm-detail-state"
      data-testid="observation-not-found"
      role="status"
    >
      <p class="bm-eyebrow">404 · Not found</p>
      <h1 class="bm-detail-state__title">Observation not found</h1>
      <p class="bm-detail-state__body">
        This Observation is unavailable or not publicly visible on the Explore map.
      </p>
      <div class="bm-detail-state__actions">
        <NuxtLink :to="backToExploreHref" class="bm-btn bm-btn--primary">
          Back to Explore
        </NuxtLink>
      </div>
    </div>

    <div
      v-else-if="loadError"
      class="bm-card bm-detail-state"
      data-testid="observation-error"
      role="alert"
    >
      <UiCallout tone="danger" title="Could not load Observation">
        <p>{{ loadError }}</p>
      </UiCallout>
      <div class="bm-detail-state__actions">
        <UiButton
          variant="primary"
          data-testid="observation-retry-btn"
          @click="fetchObservation()"
        >
          Try again
        </UiButton>
        <NuxtLink :to="backToExploreHref" class="bm-btn bm-btn--secondary">
          Back to Explore
        </NuxtLink>
      </div>
    </div>

    <div v-else-if="observation" class="bm-detail-grid">
      <div class="bm-detail-media-col">
        <div class="bm-gallery">
          <div
            v-if="photoUrls.length === 0"
            class="bm-gallery-stage bm-gallery-stage--empty"
            data-testid="gallery-empty"
          >
            <span class="bm-gallery-empty__icon" aria-hidden="true" v-html="categoryIconSvg" />
            <p class="bm-gallery-empty__title">No photos available</p>
            <p class="bm-gallery-empty__hint">
              This approved Observation has no publicly available photographs right now.
            </p>
          </div>

          <div
            v-else-if="isActivePhotoUnavailable"
            class="bm-gallery-stage bm-gallery-stage--empty"
            data-testid="gallery-unavailable"
          >
            <p class="bm-gallery-empty__title">Photo temporarily unavailable</p>
            <p class="bm-gallery-empty__hint">
              The short-lived photo link may have expired. Reload to request a fresh link.
            </p>
            <UiButton
              variant="secondary"
              size="sm"
              :disabled="isRefreshingPhotos"
              data-testid="gallery-reload-btn"
              @click="onReloadPhotos"
            >
              {{ isRefreshingPhotos ? 'Reloading…' : 'Reload photos' }}
            </UiButton>
          </div>

          <div v-else class="bm-gallery-stage">
            <button
              ref="galleryTriggerBtn"
              type="button"
              class="bm-gallery-stage__trigger"
              data-testid="gallery-open-lightbox"
              :aria-label="`Open photo ${activePhotoIndex + 1} of ${photoUrls.length} in full size`"
              @click="openLightbox"
            >
              <img
                :key="`${mediaRefreshNonce}-${activePhotoUrl ?? ''}`"
                :src="activePhotoUrl ?? ''"
                :alt="`${observation.taxon.commonName} observation photo ${activePhotoIndex + 1} of ${photoUrls.length}`"
                class="bm-gallery-stage__image"
                data-testid="gallery-main-image"
                @error="activePhotoUrl && onPhotoError(activePhotoUrl)"
              />
            </button>

            <span class="bm-gallery-counter" data-testid="gallery-counter">
              {{ activePhotoIndex + 1 }} / {{ photoUrls.length }}
            </span>

            <div v-if="photoUrls.length > 1" class="bm-gallery-controls">
              <button
                type="button"
                class="bm-gallery-nav-btn"
                data-testid="gallery-prev"
                aria-label="Previous photo"
                @click="showPreviousPhoto"
              >
                ‹
              </button>
              <button
                type="button"
                class="bm-gallery-nav-btn"
                data-testid="gallery-next"
                aria-label="Next photo"
                @click="showNextPhoto"
              >
                ›
              </button>
            </div>
          </div>

          <div
            v-if="photoUrls.length > 1"
            class="bm-gallery-thumbs"
            role="list"
            aria-label="Observation photos"
          >
            <button
              v-for="(url, index) in photoUrls"
              :key="`${index}-${url}`"
              type="button"
              class="bm-gallery-thumb"
              :class="{ 'bm-gallery-thumb--active': index === activePhotoIndex }"
              :data-testid="`gallery-thumb-${index}`"
              :aria-label="`View photo ${index + 1}`"
              :aria-current="index === activePhotoIndex ? 'true' : undefined"
              @click="selectPhoto(index)"
            >
              <img
                v-if="!failedPhotoUrls.includes(url)"
                :src="url"
                alt=""
                class="bm-gallery-thumb__img"
                @error="onPhotoError(url)"
              />
              <span v-else class="bm-gallery-thumb__fallback" aria-hidden="true">!</span>
            </button>
          </div>
        </div>

        <section
          v-if="fieldNotes.length > 0"
          class="bm-card bm-detail-notes"
          data-testid="detail-field-notes"
          aria-labelledby="detail-field-notes-heading"
        >
          <h2 id="detail-field-notes-heading" class="bm-detail-notes__heading">Field notes</h2>
          <dl class="bm-detail-notes__list">
            <div v-for="entry in fieldNotes" :key="entry.label" class="bm-detail-notes__item">
              <dt class="bm-detail-notes__label">{{ entry.label }}</dt>
              <dd class="bm-detail-notes__value">{{ entry.value }}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div class="bm-detail-meta-col">
        <header class="bm-detail-header">
          <div class="bm-detail-badges">
            <span class="bm-badge bm-badge--neutral">
              {{ getCategoryLabel(observation.taxon.category) }}
            </span>
            <span class="bm-badge bm-badge--active">
              <span aria-hidden="true">✓</span>
              Confirmed by Reviewer
            </span>
          </div>

          <h1 class="bm-detail-title">{{ observation.taxon.commonName }}</h1>
          <p v-if="observation.taxon.scientificName" class="bm-detail-scientific">
            {{ observation.taxon.scientificName }}
          </p>
        </header>

        <dl class="bm-card bm-detail-facts">
          <div class="bm-detail-fact">
            <dt class="bm-detail-fact__label">Observed</dt>
            <dd class="bm-detail-fact__value" data-testid="detail-observed-date">
              {{ formattedDate }}
            </dd>
          </div>

          <div class="bm-detail-fact">
            <dt class="bm-detail-fact__label">Public Location</dt>
            <dd class="bm-detail-fact__value bm-detail-fact__value--mono" data-testid="detail-public-location">
              {{ formattedLocation }}
            </dd>
          </div>

          <div class="bm-detail-fact">
            <dt class="bm-detail-fact__label">Observed by</dt>
            <dd class="bm-detail-fact__value" data-testid="detail-attribution">
              {{ observation.attribution }}
            </dd>
          </div>

          <div class="bm-detail-fact">
            <dt class="bm-detail-fact__label">License</dt>
            <dd class="bm-detail-fact__value">
              <a
                :href="CC_BY_NC_LICENSE_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="bm-detail-license-link"
                data-testid="detail-license-link"
              >
                {{ observation.license }}
              </a>
              <span class="bm-detail-license-note">· Non-commercial reuse with credit</span>
            </dd>
          </div>
        </dl>

        <UiCallout
          v-if="isSensitive"
          tone="warning"
          data-testid="sensitive-record-callout"
        >
          <p>
            <strong>Sensitive Record.</strong> We show a ~{{ gridPrecisionKm }} km grid area
            instead of the exact location to keep this wildlife safe.
          </p>
        </UiCallout>

        <div class="bm-detail-map-card">
          <ClientOnly>
            <MapObservationDetailMap
              :location="observation.publicLocation"
              :is-sensitive="isSensitive"
              :category="observation.taxon.category"
              :common-name="observation.taxon.commonName"
            />
            <template #fallback>
              <div class="bm-detail-map-fallback" role="status">
                Loading Public Location map…
              </div>
            </template>
          </ClientOnly>
        </div>
      </div>
    </div>

    <div
      v-if="isLightboxOpen && observation && activePhotoUrl && !isActivePhotoUnavailable"
      class="bm-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="`${observation.taxon.commonName} photograph ${activePhotoIndex + 1} of ${photoUrls.length}`"
      data-testid="gallery-lightbox"
      @click.self="closeLightbox"
    >
      <div class="bm-lightbox-panel">
        <div class="bm-lightbox-header">
          <span class="bm-lightbox-caption">
            {{ observation.taxon.commonName }} · {{ activePhotoIndex + 1 }} / {{ photoUrls.length }}
          </span>
          <button
            ref="lightboxCloseBtn"
            type="button"
            class="bm-btn bm-btn--secondary bm-btn--sm"
            data-testid="lightbox-close"
            @click="closeLightbox"
          >
            Close
          </button>
        </div>

        <div class="bm-lightbox-stage">
          <img
            :src="activePhotoUrl"
            :alt="`${observation.taxon.commonName} full-size photo ${activePhotoIndex + 1} of ${photoUrls.length}`"
            class="bm-lightbox-image"
          />
        </div>

        <div v-if="photoUrls.length > 1" class="bm-lightbox-footer">
          <UiButton variant="secondary" size="sm" @click="showPreviousPhoto">
            Previous
          </UiButton>
          <UiButton variant="secondary" size="sm" @click="showNextPhoto">
            Next
          </UiButton>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bm-detail-page {
  width: 100%;
  max-width: var(--bm-container-max);
  margin: 0 auto;
  padding: var(--bm-space-6) var(--bm-space-6) var(--bm-space-10);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-detail-topbar {
  display: flex;
  align-items: center;
}

.bm-detail-back-link {
  display: inline-flex;
  align-items: center;
  gap: var(--bm-space-2);
  color: var(--bm-ink-secondary);
  text-decoration: none;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  padding: var(--bm-space-1) 0;
}

.bm-detail-back-link:hover {
  color: var(--bm-brand-primary);
  text-decoration: underline;
}

.bm-detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: var(--bm-space-8);
  align-items: start;
}

.bm-detail-media-col,
.bm-detail-meta-col {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  min-width: 0;
}

.bm-gallery {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-gallery-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  border-radius: var(--bm-radius-lg);
  overflow: hidden;
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-subtle);
  box-shadow: var(--bm-shadow-sm);
}

.bm-gallery-stage--empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--bm-space-2);
  padding: var(--bm-space-6);
  text-align: center;
}

.bm-gallery-empty__icon {
  width: 2.5rem;
  height: 2.5rem;
  color: var(--bm-ink-muted);
  display: inline-flex;
}

.bm-gallery-empty__icon :deep(svg) {
  width: 100%;
  height: 100%;
}

.bm-gallery-empty__title {
  margin: 0;
  font-weight: 600;
  color: var(--bm-ink-primary);
}

.bm-gallery-empty__hint {
  margin: 0;
  max-width: 28rem;
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-muted);
}

.bm-gallery-stage__trigger {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
}

.bm-gallery-stage__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bm-gallery-counter {
  position: absolute;
  left: var(--bm-space-3);
  bottom: var(--bm-space-3);
  padding: 0.2rem 0.65rem;
  border-radius: var(--bm-radius-pill);
  background: rgba(23, 34, 29, 0.78);
  color: var(--bm-ink-inverse);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  pointer-events: none;
}

.bm-gallery-controls {
  position: absolute;
  right: var(--bm-space-3);
  bottom: var(--bm-space-3);
  display: inline-flex;
  gap: var(--bm-space-2);
}

.bm-gallery-nav-btn {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--bm-radius-pill);
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(23, 34, 29, 0.78);
  color: var(--bm-ink-inverse);
  font-size: 1.25rem;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.bm-gallery-nav-btn:hover {
  background: rgba(23, 34, 29, 0.94);
}

.bm-gallery-thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-gallery-thumb {
  width: 5.5rem;
  height: 4rem;
  padding: 0;
  border-radius: var(--bm-radius-md);
  overflow: hidden;
  border: 2px solid transparent;
  background: var(--bm-bg-subtle);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.bm-gallery-thumb--active {
  border-color: var(--bm-brand-primary);
  box-shadow: var(--bm-shadow-sm);
}

.bm-gallery-thumb__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bm-gallery-thumb__fallback {
  font-size: var(--bm-text-sm);
  font-weight: 700;
  color: var(--bm-status-planned);
}

.bm-detail-notes {
  padding: var(--bm-space-5);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-detail-notes__heading {
  margin: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-lg);
  color: var(--bm-ink-primary);
}

.bm-detail-notes__list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-detail-notes__item {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-detail-notes__label {
  font-size: var(--bm-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--bm-ink-muted);
}

.bm-detail-notes__value {
  margin: 0;
  font-size: var(--bm-text-base);
  color: var(--bm-ink-secondary);
  white-space: pre-line;
}

.bm-detail-header {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-detail-badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-detail-title {
  margin: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-2xl);
  line-height: 1.15;
  color: var(--bm-ink-primary);
}

.bm-detail-scientific {
  margin: 0;
  font-family: var(--bm-font-display);
  font-style: italic;
  font-size: var(--bm-text-lg);
  color: var(--bm-ink-muted);
}

.bm-detail-facts {
  margin: 0;
  padding: var(--bm-space-5);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-detail-fact {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.bm-detail-fact__label {
  font-size: var(--bm-text-xs);
  font-weight: 600;
  color: var(--bm-ink-muted);
}

.bm-detail-fact__value {
  margin: 0;
  font-size: var(--bm-text-base);
  font-weight: 600;
  color: var(--bm-ink-primary);
}

.bm-detail-fact__value--mono {
  font-family: var(--bm-font-mono);
  font-size: var(--bm-text-sm);
}

.bm-detail-license-link {
  color: var(--bm-brand-primary);
  text-decoration: underline;
  font-weight: 600;
}

.bm-detail-license-note {
  margin-left: var(--bm-space-1);
  font-weight: 400;
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
}

.bm-detail-map-card {
  width: 100%;
}

.bm-detail-map-fallback {
  height: 14.5rem;
  border-radius: var(--bm-radius-lg);
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-subtle);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-detail-state {
  max-width: 36rem;
  padding: var(--bm-space-6);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-detail-state__title {
  margin: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-2xl);
  color: var(--bm-ink-primary);
}

.bm-detail-state__body {
  margin: 0;
  color: var(--bm-ink-secondary);
}

.bm-detail-state__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-2);
}

.bm-detail-loading {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: var(--bm-space-8);
}

.bm-detail-skeleton-col {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-detail-skeleton {
  border-radius: var(--bm-radius-lg);
  background: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
}

.bm-detail-skeleton--media {
  aspect-ratio: 16 / 10;
}

.bm-detail-skeleton--title {
  height: 4.5rem;
}

.bm-detail-skeleton--card {
  height: 14rem;
}

.bm-detail-skeleton--map {
  height: 14.5rem;
}

.bm-lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(23, 34, 29, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--bm-space-6);
}

.bm-lightbox-panel {
  width: min(100%, 60rem);
  max-height: 90vh;
  background: var(--bm-bg-surface);
  border-radius: var(--bm-radius-lg);
  border: 1px solid var(--bm-border-subtle);
  box-shadow: var(--bm-shadow-lg);
  padding: var(--bm-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-lightbox-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--bm-space-3);
}

.bm-lightbox-caption {
  font-size: var(--bm-text-sm);
  font-weight: 600;
  color: var(--bm-ink-primary);
}

.bm-lightbox-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: var(--bm-radius-md);
  background: var(--bm-bg-subtle);
  max-height: 70vh;
}

.bm-lightbox-image {
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
  display: block;
}

.bm-lightbox-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--bm-space-2);
}

@media (max-width: 900px) {
  .bm-detail-page {
    padding: var(--bm-space-4) var(--bm-space-4) var(--bm-space-8);
  }

  .bm-detail-grid,
  .bm-detail-loading {
    grid-template-columns: 1fr;
    gap: var(--bm-space-5);
  }
}
</style>
