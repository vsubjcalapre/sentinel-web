<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiDatePicker from '~/components/ui/DatePicker.vue'
import type { PublicObservation, TaxonCategory } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import {
  EXPLORE_CATEGORY_CHIPS,
  EXPLORE_PAGE_SIZE,
  buildExploreApiQuery,
  formatObservationDate,
  getCategoryLabel,
  isObservationInViewport,
  isSensitiveObservation,
  parseExploreFiltersFromQuery,
  serializeExploreFiltersToQuery,
  validateExploreDateRange,
  type ExploreFilters,
  type ViewportBounds,
} from '~/utils/explore'
import { EXPLORE_CLUSTER_ICON_SVG, getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

definePageMeta({
  layout: 'workspace',
})

useHead({
  title: 'Explore Observations',
})

const route = useRoute()
const router = useRouter()
const api = useApiClient()

const isMockMode = computed(() => api.mode === 'mock')

const initialParsed = parseExploreFiltersFromQuery(route.query as Record<string, unknown>)

const category = ref<TaxonCategory | ''>(initialParsed.filters.category)
const dateFrom = ref(initialParsed.filters.dateFrom)
const dateTo = ref(initialParsed.filters.dateTo)

const observations = ref<PublicObservation[]>([])
const isLoading = ref(false)
const isLoadingMore = ref(false)
const hasMore = ref(false)
const loadError = ref<string | null>(null)

const viewportBounds = ref<ViewportBounds | null>(null)
const selectedId = ref<string | null>(null)
const hoveredId = ref<string | null>(null)
const resetSignal = ref(0)

let fetchSequence = 0

const legendCategories = EXPLORE_CATEGORY_CHIPS.filter(
  (chip): chip is { value: TaxonCategory; label: string } => chip.value !== '',
)

const activeFilters = computed<ExploreFilters>(() => ({
  category: category.value,
  dateFrom: dateFrom.value,
  dateTo: dateTo.value,
}))

const dateRangeError = computed(() => validateExploreDateRange(dateFrom.value, dateTo.value))

const hasActiveFilters = computed(
  () => Boolean(category.value || dateFrom.value || dateTo.value),
)

const visibleObservations = computed(() =>
  observations.value.filter((obs) => isObservationInViewport(obs, viewportBounds.value)),
)

const selectedObservation = computed<PublicObservation | null>(() => {
  if (!selectedId.value) return null
  return observations.value.find((obs) => obs.id === selectedId.value) ?? null
})

const visibleCountLabel = computed(() => {
  const count = visibleObservations.value.length
  return count === 1 ? '1 observation' : `${count} observations`
})

function getThumbToneClass(obs: PublicObservation): string {
  return `bm-explore-thumb--${obs.taxon.category}`
}

async function syncUrlQuery(filters: ExploreFilters) {
  const nextQuery = serializeExploreFiltersToQuery(filters)
  const current = route.query as Record<string, unknown>
  const sameCategory = (current.category ?? undefined) === (nextQuery.category ?? undefined)
  const sameFrom = (current.date_from ?? undefined) === (nextQuery.date_from ?? undefined)
  const sameTo = (current.date_to ?? undefined) === (nextQuery.date_to ?? undefined)

  if (!sameCategory || !sameFrom || !sameTo) {
    await router.replace({ query: nextQuery })
  }
}

async function fetchObservations(options: { append?: boolean } = {}) {
  if (dateRangeError.value) return

  const append = options.append === true
  const offset = append ? observations.value.length : 0
  const seq = ++fetchSequence

  if (append) {
    isLoadingMore.value = true
  } else {
    isLoading.value = true
  }
  loadError.value = null

  try {
    const response = await api.get<PublicObservation[]>('/v1/observations', {
      auth: false,
      query: buildExploreApiQuery(activeFilters.value, {
        limit: EXPLORE_PAGE_SIZE,
        offset,
      }),
    })

    if (seq !== fetchSequence) return

    const page = response.data
    observations.value = append ? [...observations.value, ...page] : page
    hasMore.value = page.length === EXPLORE_PAGE_SIZE

    if (selectedId.value && !observations.value.some((o) => o.id === selectedId.value)) {
      selectedId.value = null
    }
  } catch (error) {
    if (seq !== fetchSequence) return
    loadError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Could not load approved observations right now.'
  } finally {
    if (seq === fetchSequence) {
      isLoading.value = false
      isLoadingMore.value = false
    }
  }
}

async function applyFilterChange() {
  if (dateRangeError.value) return
  await syncUrlQuery(activeFilters.value)
  await fetchObservations({ append: false })
}

function onSelectCategory(next: TaxonCategory | '') {
  if (category.value === next) return
  category.value = next
  void applyFilterChange()
}

function onDateChange() {
  void applyFilterChange()
}

function onClearFilters() {
  category.value = ''
  dateFrom.value = ''
  dateTo.value = ''
  void applyFilterChange()
}

function onSelectObservation(id: string) {
  selectedId.value = id
}

function onHoverObservation(id: string | null) {
  hoveredId.value = id
}

function onViewportChange(bounds: ViewportBounds) {
  viewportBounds.value = bounds
}

function onResetMapView() {
  viewportBounds.value = null
  resetSignal.value += 1
}

function onLoadMore() {
  if (isLoading.value || isLoadingMore.value || !hasMore.value) return
  void fetchObservations({ append: true })
}

onMounted(async () => {
  if (initialParsed.hadInvalidParams) {
    await router.replace({ query: serializeExploreFiltersToQuery(activeFilters.value) })
  }
  await fetchObservations({ append: false })
})
</script>

<template>
  <section class="bm-explore-page" aria-labelledby="explore-heading">
    <div class="bm-container bm-explore-wrap">
      <header class="bm-explore-header">
        <div class="bm-explore-header__copy">
          <h1 id="explore-heading" class="bm-explore-title">Explore</h1>
          <p class="bm-explore-lead">
            Approved wildlife observations across Leyte. Open to everyone, no sign-in needed.
          </p>
        </div>
        <span
          v-if="isMockMode"
          class="bm-badge bm-badge--planned bm-explore-sample-badge"
          data-testid="explore-sample-badge"
        >
          Sample data
        </span>
      </header>

      <div class="bm-explore-filters" role="region" aria-label="Filter approved observations">
        <div class="bm-explore-chips" role="group" aria-label="Wildlife category">
          <button
            v-for="chip in EXPLORE_CATEGORY_CHIPS"
            :key="chip.value || 'all'"
            type="button"
            class="bm-explore-chip"
            :class="{ 'bm-explore-chip--active': category === chip.value }"
            :aria-pressed="category === chip.value"
            :data-testid="`filter-category-${chip.value || 'all'}`"
            @click="onSelectCategory(chip.value)"
          >
            <span
              v-if="chip.value"
              class="bm-explore-chip__icon"
              aria-hidden="true"
              v-html="getWildlifeCategoryIconSvg(chip.value)"
            />
            <span>{{ chip.label }}</span>
          </button>
        </div>

        <div class="bm-explore-dates">
          <UiDatePicker
            v-model="dateFrom"
            label="From"
            placeholder="Start date"
            :invalid="Boolean(dateRangeError)"
            :range-start="dateFrom"
            :range-end="dateTo"
            test-id="filter-date-from"
            @change="onDateChange"
          />
          <UiDatePicker
            v-model="dateTo"
            label="To"
            placeholder="End date"
            :invalid="Boolean(dateRangeError)"
            :range-start="dateFrom"
            :range-end="dateTo"
            test-id="filter-date-to"
            @change="onDateChange"
          />
          <button
            v-if="hasActiveFilters"
            type="button"
            class="bm-explore-clear-btn"
            data-testid="filter-clear-btn"
            @click="onClearFilters"
          >
            Clear
          </button>
        </div>
      </div>

      <p
        v-if="dateRangeError"
        class="bm-explore-date-error"
        role="alert"
        data-testid="explore-date-error"
      >
        {{ dateRangeError }}
      </p>

      <UiCallout
        v-if="loadError"
        tone="danger"
        title="Could not load observations"
        data-testid="explore-load-error"
      >
        <p>{{ loadError }}</p>
        <div class="bm-explore-error-actions">
          <UiButton variant="secondary" @click="fetchObservations({ append: false })">
            Try again
          </UiButton>
        </div>
      </UiCallout>

      <div class="bm-explore-workspace">
        <div class="bm-explore-map-col">
          <div class="bm-explore-map-plate">
            <ClientOnly>
              <MapExploreMap
                :observations="observations"
                :selected-id="selectedId"
                :hovered-id="hoveredId"
                :reset-signal="resetSignal"
                @select="onSelectObservation"
                @hover="onHoverObservation"
                @viewport-change="onViewportChange"
              />
              <template #fallback>
                <div class="bm-explore-map-fallback" data-testid="explore-map-fallback">
                  Loading interactive Leyte wildlife map…
                </div>
              </template>
            </ClientOnly>

            <div class="bm-explore-legend" aria-label="Map legend" data-testid="explore-map-legend">
              <div class="bm-explore-legend__row">
                <span class="bm-explore-legend__item">
                  <span class="bm-explore-legend__pin" aria-hidden="true" />
                  <span>Public location</span>
                </span>
                <span class="bm-explore-legend__item">
                  <span class="bm-explore-legend__grid" aria-hidden="true" />
                  <span>Sensitive Record (~5 km grid)</span>
                </span>
                <span class="bm-explore-legend__item">
                  <span class="bm-explore-legend__cluster" aria-hidden="true">
                    <span
                      class="bm-explore-legend__cluster-icon"
                      v-html="EXPLORE_CLUSTER_ICON_SVG"
                    />
                    <span class="bm-explore-legend__cluster-count">7</span>
                  </span>
                  <span>Combined observations</span>
                </span>
              </div>

              <div class="bm-explore-legend__row bm-explore-legend__row--categories">
                <span
                  v-for="cat in legendCategories"
                  :key="cat.value"
                  class="bm-explore-legend__cat"
                >
                  <span
                    class="bm-explore-legend__cat-swatch"
                    :class="`bm-explore-legend__cat-swatch--${cat.value}`"
                    aria-hidden="true"
                    v-html="getWildlifeCategoryIconSvg(cat.value)"
                  />
                  <span>{{ cat.label }}</span>
                </span>
              </div>
            </div>
          </div>

          <article
            v-if="selectedObservation"
            class="bm-explore-selected"
            aria-live="polite"
            data-testid="explore-selected-summary"
          >
            <button
              type="button"
              class="bm-explore-selected__close"
              aria-label="Close selected observation summary"
              data-testid="explore-selected-close-btn"
              @click="selectedId = null"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>

            <div class="bm-explore-selected__body">
              <div class="bm-explore-selected__head">
                <div class="bm-explore-selected__titles">
                  <h2 class="bm-explore-selected__name">
                    {{ selectedObservation.taxon.commonName }}
                  </h2>
                  <p class="bm-explore-selected__sci">
                    <em>{{ selectedObservation.taxon.scientificName }}</em>
                  </p>
                </div>
                <span
                  v-if="isSensitiveObservation(selectedObservation)"
                  class="bm-badge bm-badge--planned"
                >
                  Sensitive Record (~5 km grid)
                </span>
                <span v-else class="bm-badge bm-badge--active">
                  {{ getCategoryLabel(selectedObservation.taxon.category) }}
                </span>
              </div>

              <dl class="bm-explore-selected__facts">
                <div class="bm-explore-selected__fact">
                  <dt>Observed</dt>
                  <dd>{{ formatObservationDate(selectedObservation.observedOn) }}</dd>
                </div>
                <div class="bm-explore-selected__fact">
                  <dt>Contributor</dt>
                  <dd>{{ selectedObservation.attribution }}</dd>
                </div>
                <div class="bm-explore-selected__fact">
                  <dt>License</dt>
                  <dd>{{ selectedObservation.license }}</dd>
                </div>
              </dl>

              <p
                v-if="isSensitiveObservation(selectedObservation)"
                class="bm-explore-selected__privacy"
              >
                Sensitive Record: exact location is withheld and shown only as a ~5 km grid area.
              </p>
            </div>

            <div class="bm-explore-selected__actions">
              <NuxtLink
                :to="`/observations/${selectedObservation.id}`"
                class="bm-btn bm-btn--primary bm-explore-selected__link"
              >
                View details
              </NuxtLink>
            </div>
          </article>
        </div>

        <aside
          class="bm-explore-list-panel"
          aria-labelledby="explore-list-heading"
          data-testid="explore-list"
        >
          <div class="bm-explore-list-head">
            <h2 id="explore-list-heading" class="bm-explore-list-title">In this view</h2>
            <span class="bm-explore-list-count" data-testid="explore-list-count">
              {{ visibleCountLabel }}
            </span>
          </div>

          <div
            v-if="dateRangeError"
            class="bm-explore-empty"
            data-testid="explore-invalid-range-state"
          >
            <p class="bm-explore-empty__title">Adjust the date range to load observations.</p>
            <p class="bm-explore-empty__hint">{{ dateRangeError }}</p>
          </div>

          <div
            v-else-if="isLoading && observations.length === 0"
            class="bm-explore-empty"
            data-testid="explore-loading"
          >
            <p>Loading approved observations…</p>
          </div>

          <div
            v-else-if="observations.length === 0"
            class="bm-explore-empty"
            data-testid="explore-empty-filters"
          >
            <p class="bm-explore-empty__title">No approved observations match these filters.</p>
            <p class="bm-explore-empty__hint">
              Widen the date range or switch back to all wildlife categories.
            </p>
            <UiButton
              v-if="hasActiveFilters"
              variant="secondary"
              @click="onClearFilters"
            >
              Clear filters
            </UiButton>
          </div>

          <div
            v-else-if="visibleObservations.length === 0"
            class="bm-explore-empty"
            data-testid="explore-empty-viewport"
          >
            <p class="bm-explore-empty__title">No approved observations in this map area.</p>
            <p class="bm-explore-empty__hint">
              Zoom out or return to Leyte to see matching observations.
            </p>
            <UiButton
              variant="secondary"
              data-testid="explore-reset-view-btn"
              @click="onResetMapView"
            >
              Reset map view
            </UiButton>
          </div>

          <ul v-else class="bm-explore-list" role="list">
            <li
              v-for="obs in visibleObservations"
              :key="obs.id"
              class="bm-explore-item"
              :class="{
                'bm-explore-item--highlighted': hoveredId === obs.id || selectedId === obs.id,
                'bm-explore-item--selected': selectedId === obs.id,
                'bm-explore-item--sensitive': isSensitiveObservation(obs),
              }"
              :data-observation-id="obs.id"
              :data-sensitive="isSensitiveObservation(obs) ? 'true' : 'false'"
              :data-highlighted="hoveredId === obs.id || selectedId === obs.id ? 'true' : 'false'"
              data-testid="explore-list-item"
              @mouseenter="onHoverObservation(obs.id)"
              @mouseleave="hoveredId === obs.id ? onHoverObservation(null) : undefined"
            >
              <button
                type="button"
                class="bm-explore-item__btn"
                :aria-pressed="selectedId === obs.id"
                @click="onSelectObservation(obs.id)"
                @focus="onHoverObservation(obs.id)"
                @blur="hoveredId === obs.id ? onHoverObservation(null) : undefined"
              >
                <span class="bm-explore-thumb" :class="getThumbToneClass(obs)" aria-hidden="true">
                  <img
                    v-if="obs.thumbnailUrl"
                    :src="obs.thumbnailUrl"
                    alt=""
                    class="bm-explore-thumb__img"
                    loading="lazy"
                  />
                  <span
                    v-else
                    class="bm-explore-thumb__icon"
                    aria-hidden="true"
                    v-html="getWildlifeCategoryIconSvg(obs.taxon.category)"
                  />
                </span>

                <span class="bm-explore-item__content">
                  <span class="bm-explore-item__top">
                    <span class="bm-explore-item__name">{{ obs.taxon.commonName }}</span>
                    <span
                      v-if="isSensitiveObservation(obs)"
                      class="bm-badge bm-badge--planned bm-explore-item__badge"
                    >
                      ~5 km
                    </span>
                    <span v-else class="bm-badge bm-badge--active bm-explore-item__badge">
                      {{ getCategoryLabel(obs.taxon.category) }}
                    </span>
                  </span>

                  <span class="bm-explore-item__sci">{{ obs.taxon.scientificName }}</span>

                  <span class="bm-explore-item__meta">
                    <span class="bm-explore-item__date">{{ formatObservationDate(obs.observedOn) }}</span>
                    <span class="bm-explore-item__attr">{{ obs.attribution }}</span>
                  </span>
                </span>
              </button>
            </li>
          </ul>

          <div v-if="hasMore" class="bm-explore-list-footer">
            <UiButton
              variant="secondary"
              :busy="isLoadingMore"
              busy-label="Loading…"
              data-testid="explore-load-more-btn"
              @click="onLoadMore"
            >
              Load more observations
            </UiButton>
          </div>
        </aside>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bm-explore-page {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-6) var(--bm-space-12);
}

.bm-explore-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-explore-header {
  align-items: flex-start;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  justify-content: space-between;
}

.bm-explore-header__copy {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-explore-title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-3xl);
  font-weight: 500;
  letter-spacing: -0.02em;
  line-height: var(--bm-leading-tight);
}

.bm-explore-lead {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-explore-sample-badge {
  align-self: center;
}

.bm-explore-filters {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3) var(--bm-space-5);
  justify-content: space-between;
}

.bm-explore-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-explore-chip {
  align-items: center;
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  flex-shrink: 0;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  gap: 0.4rem;
  padding: 0.45rem 0.95rem;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast),
    color var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-explore-chip__icon {
  display: inline-flex;
  height: 0.95rem;
  width: 0.95rem;
}

.bm-explore-chip__icon :deep(svg) {
  display: block;
  height: 100%;
  width: 100%;
}

.bm-explore-chip:hover {
  background-color: var(--bm-bg-subtle);
  border-color: var(--bm-border-strong);
}

.bm-explore-chip--active,
.bm-explore-chip--active:hover {
  background-color: var(--bm-brand-primary);
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-explore-dates {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-explore-clear-btn {
  background: transparent;
  border: none;
  color: var(--bm-ink-secondary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  padding: var(--bm-space-1) var(--bm-space-2);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.bm-explore-clear-btn:hover {
  color: var(--bm-ink-primary);
}

.bm-explore-date-error {
  color: var(--bm-status-danger);
  font-size: var(--bm-text-sm);
  font-weight: 500;
}

.bm-explore-error-actions {
  margin-top: var(--bm-space-3);
}

.bm-explore-workspace {
  align-items: start;
  display: grid;
  gap: var(--bm-space-5);
  grid-template-columns: minmax(0, 1.55fr) minmax(20rem, 0.95fr);
}

.bm-explore-map-col {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  min-height: 36rem;
}

.bm-explore-map-plate {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.bm-explore-map-fallback {
  align-items: center;
  background-color: var(--bm-bg-inset);
  color: var(--bm-ink-secondary);
  display: flex;
  font-size: var(--bm-text-sm);
  justify-content: center;
  min-height: 32rem;
}

.bm-explore-legend {
  background-color: var(--bm-bg-surface);
  border-top: 1px solid var(--bm-border-hairline);
  color: var(--bm-ink-secondary);
  display: flex;
  flex-direction: column;
  font-size: var(--bm-text-xs);
  gap: var(--bm-space-2);
  padding: var(--bm-space-3) var(--bm-space-4);
}

.bm-explore-legend__row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2) var(--bm-space-5);
}

.bm-explore-legend__row--categories {
  border-top: 1px solid var(--bm-border-hairline);
  gap: var(--bm-space-2) var(--bm-space-4);
  padding-top: var(--bm-space-2);
}

.bm-explore-legend__item,
.bm-explore-legend__cat {
  align-items: center;
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-weight: 500;
  gap: 0.45rem;
}

.bm-explore-legend__cat {
  color: var(--bm-ink-secondary);
}

.bm-explore-legend__pin {
  background-color: var(--bm-brand-primary);
  border: 2px solid var(--bm-bg-surface);
  border-radius: 50% 50% 50% 0;
  box-shadow: var(--bm-shadow-pin-sm);
  display: inline-block;
  height: 0.8rem;
  transform: rotate(-45deg);
  width: 0.8rem;
}

.bm-explore-legend__grid {
  background-color: var(--bm-status-planned-soft);
  border: 1.5px dashed var(--bm-status-planned);
  border-radius: 3px;
  display: inline-block;
  height: 0.9rem;
  width: 0.9rem;
}

.bm-explore-legend__cluster {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border: 1.5px solid var(--bm-bg-surface);
  border-radius: var(--bm-radius-pill);
  box-shadow: var(--bm-shadow-pin-sm);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  height: 1.35rem;
  justify-content: center;
  margin-right: 0.2rem;
  position: relative;
  width: 1.35rem;
}

.bm-explore-legend__cluster-icon {
  display: inline-flex;
  height: 0.85rem;
  width: 0.85rem;
}

.bm-explore-legend__cluster-icon :deep(svg) {
  display: block;
  height: 100%;
  width: 100%;
}

.bm-explore-legend__cluster-count {
  align-items: center;
  background-color: var(--bm-cta-gold);
  border: 1.5px solid var(--bm-bg-surface);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-size: 0.5625rem;
  font-weight: 800;
  height: 0.85rem;
  justify-content: center;
  min-width: 0.85rem;
  padding: 0 0.15rem;
  position: absolute;
  right: -0.35rem;
  top: -0.3rem;
}

.bm-explore-legend__cat-swatch {
  align-items: center;
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  height: 1.25rem;
  justify-content: center;
  padding: 0.2rem;
  width: 1.25rem;
}

.bm-explore-legend__cat-swatch :deep(svg) {
  display: block;
  height: 100%;
  width: 100%;
}

.bm-explore-legend__cat-swatch--bird {
  background-color: var(--bm-cat-bird);
}

.bm-explore-legend__cat-swatch--mammal {
  background-color: var(--bm-cat-mammal);
}

.bm-explore-legend__cat-swatch--reptile {
  background-color: var(--bm-cat-reptile);
}

.bm-explore-legend__cat-swatch--amphibian {
  background-color: var(--bm-cat-amphibian);
}

.bm-explore-legend__cat-swatch--insect {
  background-color: var(--bm-cat-insect);
}

.bm-explore-legend__cat-swatch--other {
  background-color: var(--bm-cat-other);
}

.bm-explore-selected {
  align-items: flex-end;
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  justify-content: space-between;
  padding: var(--bm-space-4) var(--bm-space-5);
  padding-right: 3.25rem;
  position: relative;
}

.bm-explore-selected__close {
  align-items: center;
  background-color: transparent;
  border: 1px solid transparent;
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-muted);
  cursor: pointer;
  display: inline-flex;
  height: 2rem;
  justify-content: center;
  position: absolute;
  right: var(--bm-space-3);
  top: var(--bm-space-3);
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast),
    color var(--bm-transition-fast);
  width: 2rem;
}

.bm-explore-selected__close:hover {
  background-color: var(--bm-bg-subtle);
  border-color: var(--bm-border-subtle);
  color: var(--bm-ink-primary);
}

.bm-explore-selected__close:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-explore-selected__close svg {
  height: 1rem;
  width: 1rem;
}

.bm-explore-selected__body {
  display: flex;
  flex: 1 1 18rem;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-explore-selected__head {
  align-items: flex-start;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2) var(--bm-space-3);
  justify-content: space-between;
}

.bm-explore-selected__titles {
  min-width: 0;
}

.bm-explore-selected__name {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xl);
  font-weight: 500;
  line-height: var(--bm-leading-snug);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-explore-selected__sci {
  color: var(--bm-ink-secondary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-sm);
}

.bm-explore-selected__facts {
  border-top: 1px solid var(--bm-border-hairline);
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2) var(--bm-space-6);
  margin: var(--bm-space-2) 0 0;
  padding-top: var(--bm-space-2);
}

.bm-explore-selected__fact {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.bm-explore-selected__fact dt {
  color: var(--bm-ink-muted);
  font-size: 0.6875rem;
  font-weight: 600;
}

.bm-explore-selected__fact dd {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-xs);
  font-weight: 500;
  margin: 0;
}

.bm-explore-selected__privacy {
  color: var(--bm-status-planned);
  font-size: var(--bm-text-xs);
  font-weight: 500;
  margin-top: var(--bm-space-1);
}

.bm-explore-selected__actions {
  align-items: center;
  display: flex;
  gap: var(--bm-space-2);
}

.bm-explore-selected__link {
  text-decoration: none;
}

.bm-explore-list-panel {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  display: flex;
  flex-direction: column;
  max-height: 40rem;
  overflow: hidden;
}

.bm-explore-list-head {
  align-items: baseline;
  border-bottom: 1px solid var(--bm-border-hairline);
  display: flex;
  justify-content: space-between;
  padding: var(--bm-space-4) var(--bm-space-5);
}

.bm-explore-list-title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xl);
  font-weight: 500;
  line-height: var(--bm-leading-snug);
}

.bm-explore-list-count {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  font-weight: 500;
}

.bm-explore-list {
  display: flex;
  flex-direction: column;
  list-style: none;
  margin: 0;
  overflow-y: auto;
  padding: 0;
}

.bm-explore-item {
  border-bottom: 1px solid var(--bm-border-hairline);
  transition: background-color var(--bm-transition-fast), box-shadow var(--bm-transition-fast);
}

.bm-explore-item:last-child {
  border-bottom: none;
}

.bm-explore-item--highlighted {
  background-color: var(--bm-bg-card-hover);
}

.bm-explore-item--selected {
  background-color: var(--bm-bg-subtle);
  box-shadow: inset 0 0 0 1px var(--bm-border-strong);
}

.bm-explore-item--selected.bm-explore-item--sensitive {
  box-shadow: inset 0 0 0 1px var(--bm-status-planned);
}

.bm-explore-item__btn {
  align-items: flex-start;
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
  display: flex;
  gap: var(--bm-space-3);
  padding: var(--bm-space-3) var(--bm-space-4);
  text-align: left;
  width: 100%;
}

.bm-explore-item__btn:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: -2px;
}

.bm-explore-thumb {
  align-items: center;
  background-color: var(--bm-bg-subtle);
  border-radius: var(--bm-radius-sm);
  color: var(--bm-ink-secondary);
  display: inline-flex;
  flex-shrink: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-lg);
  font-weight: 600;
  height: 3.25rem;
  justify-content: center;
  overflow: hidden;
  width: 3.25rem;
}

.bm-explore-thumb--bird {
  background-color: var(--bm-cat-bird-soft);
  color: var(--bm-cat-bird-ink);
}

.bm-explore-thumb--mammal {
  background-color: var(--bm-cat-mammal-soft);
  color: var(--bm-cat-mammal-ink);
}

.bm-explore-thumb--reptile {
  background-color: var(--bm-cat-reptile-soft);
  color: var(--bm-cat-reptile-ink);
}

.bm-explore-thumb--amphibian {
  background-color: var(--bm-cat-amphibian-soft);
  color: var(--bm-cat-amphibian-ink);
}

.bm-explore-thumb--insect {
  background-color: var(--bm-cat-insect-soft);
  color: var(--bm-cat-insect-ink);
}

.bm-explore-thumb--other {
  background-color: var(--bm-cat-other-soft);
  color: var(--bm-cat-other-ink);
}

.bm-explore-thumb__img {
  height: 100%;
  object-fit: cover;
  width: 100%;
}

.bm-explore-thumb__icon {
  display: inline-flex;
  height: 1.5rem;
  width: 1.5rem;
}

.bm-explore-thumb__icon :deep(svg) {
  display: block;
  height: 100%;
  width: 100%;
}

.bm-explore-item__content {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.bm-explore-item__top {
  align-items: flex-start;
  display: flex;
  gap: var(--bm-space-2);
  justify-content: space-between;
}

.bm-explore-item__name {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-base);
  font-weight: 600;
  line-height: var(--bm-leading-snug);
}

.bm-explore-item__badge {
  flex-shrink: 0;
}

.bm-explore-item__sci {
  color: var(--bm-ink-secondary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xs);
  font-style: italic;
}

.bm-explore-item__meta {
  align-items: baseline;
  color: var(--bm-ink-muted);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-xs);
  gap: 0.15rem var(--bm-space-3);
  justify-content: space-between;
  line-height: var(--bm-leading-normal);
  margin-top: var(--bm-space-1);
}

.bm-explore-item__date {
  color: var(--bm-ink-secondary);
  font-variant-numeric: tabular-nums;
  font-weight: 500;
}

.bm-explore-item__attr {
  color: var(--bm-ink-muted);
}

.bm-explore-empty {
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  padding: var(--bm-space-6) var(--bm-space-5);
}

.bm-explore-empty__title {
  color: var(--bm-ink-primary);
  font-weight: 600;
}

.bm-explore-empty__hint {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  margin-bottom: var(--bm-space-2);
}

.bm-explore-list-footer {
  border-top: 1px solid var(--bm-border-hairline);
  display: flex;
  justify-content: center;
  padding: var(--bm-space-3) var(--bm-space-4);
}

@media (max-width: 960px) {
  .bm-explore-workspace {
    grid-template-columns: minmax(0, 1fr);
  }

  .bm-explore-map-col {
    min-height: auto;
  }

  .bm-explore-list-panel {
    max-height: none;
  }
}

@media (max-width: 768px) {
  .bm-explore-filters {
    align-items: stretch;
    flex-direction: column;
    gap: var(--bm-space-3);
  }

  .bm-explore-chips {
    flex-wrap: nowrap;
    max-width: 100%;
    overflow-x: auto;
    padding: 0.15rem 0.1rem;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .bm-explore-chips::-webkit-scrollbar {
    display: none;
  }

  .bm-explore-chip {
    scroll-snap-align: start;
  }
}
</style>
