<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiDatePicker from '~/components/ui/DatePicker.vue'
import UiField from '~/components/ui/Field.vue'
import UiSwitch from '~/components/ui/Switch.vue'
import type {
  ContributorObservation,
  ExactLocation,
  TaxonCategory,
  TaxonSummary,
  UpdateObservationRequest,
} from '~/types/api'
import { buildUpdateObservationPayload, getObservationCategory } from '~/utils/myObservations'
import {
  BAYBAY_CENTER,
  MAX_PHOTOS_PER_OBSERVATION,
  MIN_PHOTOS_PER_OBSERVATION,
  WILDLIFE_CATEGORY_OPTIONS,
  formatFileSize,
  getLocalTodayIsoDate,
  mapGeolocationError,
  parseCoordinateInput,
  resolveEffectiveSensitivity,
  revokePhotoPreviews,
  roundCoord,
  uploadObservationPhotos,
  validateCoordinates,
  validatePhotoFile,
  type PendingPhotoItem,
} from '~/utils/observationSubmission'

interface ExistingPhotoEntry {
  key: string
  mediaId: string | null
  url: string | null
  label: string
}

const props = defineProps<{
  observation: ContributorObservation
  taxa: readonly TaxonSummary[]
  isSaving: boolean
  errorMessage: string | null
}>()

const emit = defineEmits<{
  cancel: []
  submit: [payload: UpdateObservationRequest]
}>()

const api = useApiClient()

const selectedTaxonId = ref(props.observation.taxon?.id ?? '')
const claimedName = ref(props.observation.claimedName ?? '')
const wildlifeCategory = ref<TaxonCategory>(getObservationCategory(props.observation))
const observedOn = ref(props.observation.observedOn)
const latitudeInput = ref(String(roundCoord(props.observation.exactLocation.latitude)))
const longitudeInput = ref(String(roundCoord(props.observation.exactLocation.longitude)))
const locationAccuracyM = ref<number | null>(props.observation.locationAccuracyM ?? null)
const isSensitive = ref(props.observation.isSensitive)
const fieldNotes = ref(props.observation.fieldNotes)

const existingPhotos = ref<ExistingPhotoEntry[]>(
  buildInitialExistingPhotos(props.observation),
)
const addedPhotos = ref<PendingPhotoItem[]>([])
const photoError = ref<string | null>(null)
const formError = ref<string | null>(null)
const isLocating = ref(false)
const geoError = ref<string | null>(null)
const isUploadingPhotos = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

function buildInitialExistingPhotos(obs: ContributorObservation): ExistingPhotoEntry[] {
  const ids = obs.mediaIds ?? []
  const urls = obs.photoUrls ?? []
  const count = Math.max(ids.length, urls.length)
  const items: ExistingPhotoEntry[] = []
  for (let i = 0; i < count; i += 1) {
    items.push({
      key: ids[i] ?? `existing-photo-${i + 1}`,
      mediaId: ids[i] ?? null,
      url: urls[i] ?? null,
      label: `Submitted photo ${i + 1}`,
    })
  }
  return items
}

watch(
  () => props.observation.id,
  () => {
    revokePhotoPreviews(addedPhotos.value)
    selectedTaxonId.value = props.observation.taxon?.id ?? ''
    claimedName.value = props.observation.claimedName ?? ''
    wildlifeCategory.value = getObservationCategory(props.observation)
    observedOn.value = props.observation.observedOn
    latitudeInput.value = String(roundCoord(props.observation.exactLocation.latitude))
    longitudeInput.value = String(roundCoord(props.observation.exactLocation.longitude))
    locationAccuracyM.value = props.observation.locationAccuracyM ?? null
    isSensitive.value = props.observation.isSensitive
    fieldNotes.value = props.observation.fieldNotes
    existingPhotos.value = buildInitialExistingPhotos(props.observation)
    addedPhotos.value = []
    photoError.value = null
    formError.value = null
    geoError.value = null
  },
)

onBeforeUnmount(() => {
  revokePhotoPreviews(addedPhotos.value)
})

const selectedTaxon = computed<TaxonSummary | null>(() => {
  if (!selectedTaxonId.value) return null
  return props.taxa.find((t) => t.id === selectedTaxonId.value) ?? props.observation.taxon ?? null
})

watch(selectedTaxon, (taxon) => {
  if (taxon) {
    wildlifeCategory.value = taxon.category
    if (taxon.sensitiveByDefault) {
      isSensitive.value = true
    }
  }
})

const sensitivityState = computed(() =>
  resolveEffectiveSensitivity(selectedTaxon.value, isSensitive.value),
)

const totalPhotoCount = computed(() => existingPhotos.value.length + addedPhotos.value.length)

const parsedLocation = computed<ExactLocation | null>(() => {
  const lat = parseCoordinateInput(latitudeInput.value)
  const lng = parseCoordinateInput(longitudeInput.value)
  if (lat === null || lng === null) return null
  const check = validateCoordinates(lat, lng)
  return check.valid ? { latitude: lat, longitude: lng } : null
})

const todayDate = computed(() => getLocalTodayIsoDate())

function handleMapSelect(loc: ExactLocation) {
  latitudeInput.value = String(roundCoord(loc.latitude))
  longitudeInput.value = String(roundCoord(loc.longitude))
  locationAccuracyM.value = null
  geoError.value = null
}

function requestGpsFix() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    geoError.value = 'Browser location is not available on this device.'
    return
  }
  isLocating.value = true
  geoError.value = null
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      latitudeInput.value = String(roundCoord(pos.coords.latitude))
      longitudeInput.value = String(roundCoord(pos.coords.longitude))
      locationAccuracyM.value = Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : null
      isLocating.value = false
    },
    (err) => {
      geoError.value = mapGeolocationError(err.code)
      isLocating.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

function handleFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement | null
  const files = input?.files ? Array.from(input.files) : []
  if (files.length === 0) return

  photoError.value = null
  for (const file of files) {
    if (totalPhotoCount.value >= MAX_PHOTOS_PER_OBSERVATION) {
      photoError.value = `You can attach up to ${MAX_PHOTOS_PER_OBSERVATION} photos per observation.`
      break
    }
    const fileError = validatePhotoFile(file)
    if (fileError) {
      photoError.value = fileError
      continue
    }
    const previewUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file)
      : null
    addedPhotos.value.push({
      localId: `added-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl,
      uploadedMediaId: null,
      uploadStatus: 'pending',
      uploadError: null,
    })
  }
  if (input) input.value = ''
}

function removeExistingPhoto(key: string) {
  if (totalPhotoCount.value <= MIN_PHOTOS_PER_OBSERVATION) {
    photoError.value = 'At least 1 photo is required. Add another photo before removing this one.'
    return
  }
  photoError.value = null
  existingPhotos.value = existingPhotos.value.filter((item) => item.key !== key)
}

function removeAddedPhoto(localId: string) {
  const target = addedPhotos.value.find((item) => item.localId === localId)
  if (target) {
    revokePhotoPreviews([target])
  }
  photoError.value = null
  addedPhotos.value = addedPhotos.value.filter((item) => item.localId !== localId)
}

async function handleSubmit() {
  formError.value = null
  photoError.value = null

  if (!observedOn.value || !/^\d{4}-\d{2}-\d{2}$/.test(observedOn.value)) {
    formError.value = 'Select the date you observed the wildlife.'
    return
  }
  if (observedOn.value > todayDate.value) {
    formError.value = 'Observation date cannot be in the future.'
    return
  }

  const lat = parseCoordinateInput(latitudeInput.value)
  const lng = parseCoordinateInput(longitudeInput.value)
  const coordCheck = validateCoordinates(lat, lng)
  if (!coordCheck.valid || lat === null || lng === null) {
    formError.value = coordCheck.error ?? 'Enter valid coordinates inside Leyte.'
    return
  }

  if (existingPhotos.value.length + addedPhotos.value.length < MIN_PHOTOS_PER_OBSERVATION) {
    photoError.value = 'Keep or add at least 1 photo before resubmitting.'
    return
  }

  const realExistingMediaIds = existingPhotos.value
    .map((item) => item.mediaId)
    .filter((id): id is string => Boolean(id))
  const mediaIds = [...realExistingMediaIds]

  if (addedPhotos.value.length > 0) {
    isUploadingPhotos.value = true
    try {
      const uploadedIds = await uploadObservationPhotos(addedPhotos.value, api, {
        apiMode: api.mode,
      })
      mediaIds.push(...uploadedIds)
    } catch (error) {
      formError.value =
        error instanceof Error ? error.message : 'Unable to upload new photos. Try again.'
      isUploadingPhotos.value = false
      return
    }
    isUploadingPhotos.value = false
  }

  const payload = buildUpdateObservationPayload({
    selectedTaxon: selectedTaxon.value,
    claimedName: claimedName.value,
    wildlifeCategory: wildlifeCategory.value,
    observedOn: observedOn.value,
    latitude: lat,
    longitude: lng,
    locationAccuracyM: locationAccuracyM.value,
    isSensitive: sensitivityState.value.isSensitive,
    fieldNotes: fieldNotes.value,
    mediaIds: mediaIds.length > 0 ? mediaIds : undefined,
  })

  emit('submit', payload)
}
</script>

<template>
  <form
    class="bm-edit-form"
    data-testid="observation-edit-form"
    @submit.prevent="handleSubmit"
  >
    <div class="bm-edit-form__header">
      <div>
        <h2 class="bm-edit-form__title">Edit and resubmit</h2>
        <p class="bm-edit-form__subtitle">
          Address the Reviewer’s feedback below. Saving returns this observation to Submitted in the
          Review Queue.
        </p>
      </div>
      <UiButton
        variant="ghost"
        size="sm"
        :disabled="isSaving || isUploadingPhotos"
        data-testid="edit-cancel-top-btn"
        @click="emit('cancel')"
      >
        Cancel
      </UiButton>
    </div>

    <UiCallout
      v-if="observation.reviewReason"
      tone="warning"
      title="Reviewer’s reason"
      data-testid="edit-reviewer-reason"
    >
      {{ observation.reviewReason }}
    </UiCallout>

    <UiCallout
      v-if="errorMessage || formError"
      tone="danger"
      title="Could not resubmit observation"
      data-testid="edit-form-error"
    >
      {{ errorMessage || formError }}
    </UiCallout>

    <!-- Photos -->
    <section class="bm-edit-form__section">
      <div class="bm-edit-form__section-head">
        <h3 class="bm-edit-form__section-title">
          Photos ({{ totalPhotoCount }}/{{ MAX_PHOTOS_PER_OBSERVATION }})
        </h3>
        <UiButton
          variant="secondary"
          size="sm"
          :disabled="totalPhotoCount >= MAX_PHOTOS_PER_OBSERVATION || isSaving || isUploadingPhotos"
          @click="fileInputRef?.click()"
        >
          Add photos
        </UiButton>
        <input
          ref="fileInputRef"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          class="bm-sr-only"
          data-testid="edit-photo-input"
          @change="handleFileInputChange"
        >
      </div>

      <p v-if="photoError" class="bm-edit-form__inline-error" role="alert">
        {{ photoError }}
      </p>

      <ul class="bm-edit-photos">
        <li
          v-for="photo in existingPhotos"
          :key="photo.key"
          class="bm-edit-photo"
        >
          <img
            v-if="photo.url"
            :src="photo.url"
            :alt="photo.label"
            class="bm-edit-photo__img"
          >
          <div v-else class="bm-edit-photo__placeholder" aria-hidden="true">
            Saved photo
          </div>
          <div class="bm-edit-photo__meta">
            <span class="bm-edit-photo__name">{{ photo.label }}</span>
            <button
              type="button"
              class="bm-edit-photo__remove"
              :disabled="totalPhotoCount <= MIN_PHOTOS_PER_OBSERVATION || isSaving"
              @click="removeExistingPhoto(photo.key)"
            >
              Remove
            </button>
          </div>
        </li>

        <li
          v-for="photo in addedPhotos"
          :key="photo.localId"
          class="bm-edit-photo bm-edit-photo--new"
        >
          <img
            v-if="photo.previewUrl"
            :src="photo.previewUrl"
            :alt="photo.file.name"
            class="bm-edit-photo__img"
          >
          <div class="bm-edit-photo__meta">
            <span class="bm-edit-photo__name">{{ photo.file.name }} ({{ formatFileSize(photo.file.size) }})</span>
            <button
              type="button"
              class="bm-edit-photo__remove"
              :disabled="isSaving"
              @click="removeAddedPhoto(photo.localId)"
            >
              Remove
            </button>
          </div>
        </li>
      </ul>
    </section>

    <!-- Identification -->
    <section class="bm-edit-form__section">
      <h3 class="bm-edit-form__section-title">Species &amp; date</h3>

      <div class="bm-edit-form__grid">
        <UiField label="Suggested Taxon (optional)" for-id="edit-taxon-select">
          <select
            id="edit-taxon-select"
            v-model="selectedTaxonId"
            class="bm-select"
            data-testid="edit-taxon-select"
          >
            <option value="">Not in list / use Claimed Name</option>
            <option v-for="taxon in taxa" :key="taxon.id" :value="taxon.id">
              {{ taxon.commonName }} ({{ taxon.scientificName }})
            </option>
          </select>
        </UiField>

        <UiField
          v-if="!selectedTaxonId"
          label="Claimed Name (optional)"
          for-id="edit-claimed-name"
          hint="Your best guess when no curated Taxon is selected."
        >
          <input
            id="edit-claimed-name"
            v-model="claimedName"
            type="text"
            class="bm-input"
            maxlength="120"
            placeholder="e.g. Forest kingfisher"
            data-testid="edit-claimed-name-input"
          >
        </UiField>

        <UiField label="Wildlife Category" for-id="edit-category-select">
          <select
            id="edit-category-select"
            v-model="wildlifeCategory"
            class="bm-select"
            :disabled="Boolean(selectedTaxon)"
            data-testid="edit-category-select"
          >
            <option
              v-for="option in WILDLIFE_CATEGORY_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </UiField>

        <UiField label="Date observed" for-id="edit-observed-on" required>
          <UiDatePicker
            id="edit-observed-on"
            v-model="observedOn"
            label="Date observed"
            :max="todayDate"
            data-testid="edit-observed-on-input"
          />
        </UiField>
      </div>
    </section>

    <!-- Exact Location -->
    <section class="bm-edit-form__section">
      <div class="bm-edit-form__section-head">
        <h3 class="bm-edit-form__section-title">Exact Location</h3>
        <UiButton
          variant="secondary"
          size="sm"
          :loading="isLocating"
          @click="requestGpsFix"
        >
          Use my GPS
        </UiButton>
      </div>

      <p v-if="geoError" class="bm-edit-form__inline-error" role="alert">
        {{ geoError }}
      </p>

      <div class="bm-edit-form__grid">
        <UiField label="Latitude" for-id="edit-latitude" required>
          <input
            id="edit-latitude"
            v-model="latitudeInput"
            type="text"
            inputmode="decimal"
            class="bm-input bm-input--mono"
            data-testid="edit-latitude-input"
          >
        </UiField>

        <UiField label="Longitude" for-id="edit-longitude" required>
          <input
            id="edit-longitude"
            v-model="longitudeInput"
            type="text"
            inputmode="decimal"
            class="bm-input bm-input--mono"
            data-testid="edit-longitude-input"
          >
        </UiField>
      </div>

      <div class="bm-edit-form__map">
        <ClientOnly>
          <MapLocationPickerMap
            :location="parsedLocation"
            :default-center="parsedLocation ?? BAYBAY_CENTER"
            @select="handleMapSelect"
          />
          <template #fallback>
            <div class="bm-edit-form__map-fallback">Loading Leyte map…</div>
          </template>
        </ClientOnly>
      </div>
    </section>

    <!-- Sensitivity & Notes -->
    <section class="bm-edit-form__section">
      <UiSwitch
        v-model="isSensitive"
        :disabled="sensitivityState.lockedByTaxon"
        label="Mark as Sensitive Record"
        :description="
          sensitivityState.lockedByTaxon
            ? 'Locked on because this Taxon is sensitive by default. Public Explore will mask coordinates to ~5 km.'
            : 'Exact coordinates are visible only to you and Reviewers; public Explore shows an ~5 km generalized area once approved.'
        "
        data-testid="edit-sensitive-switch"
      />

      <UiField
        label="Field notes"
        for-id="edit-field-notes"
        hint="Habitat, behavior, lighting, or details requested by the Reviewer."
      >
        <textarea
          id="edit-field-notes"
          v-model="fieldNotes"
          rows="4"
          maxlength="2000"
          class="bm-textarea"
          data-testid="edit-field-notes-input"
        />
      </UiField>
    </section>

    <div class="bm-edit-form__actions">
      <UiButton
        variant="secondary"
        :disabled="isSaving || isUploadingPhotos"
        data-testid="edit-cancel-btn"
        @click="emit('cancel')"
      >
        Cancel
      </UiButton>
      <UiButton
        type="submit"
        variant="primary"
        :loading="isSaving || isUploadingPhotos"
        data-testid="edit-submit-btn"
      >
        Save and resubmit
      </UiButton>
    </div>
  </form>
</template>

<style scoped>
.bm-edit-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.bm-edit-form__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--bm-border-subtle);
}

.bm-edit-form__title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--bm-ink-primary);
}

.bm-edit-form__subtitle {
  margin: 0.3rem 0 0;
  font-size: 0.88rem;
  color: var(--bm-ink-muted);
  line-height: 1.45;
  max-width: 58ch;
}

.bm-edit-form__section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.bm-edit-form__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.bm-edit-form__section-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--bm-ink-primary);
}

.bm-edit-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
}

.bm-input--mono {
  font-variant-numeric: tabular-nums;
}

.bm-edit-form__inline-error {
  margin: 0;
  color: var(--bm-status-danger);
  font-size: 0.85rem;
}

.bm-edit-photos {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 0.7rem;
}

.bm-edit-photo {
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-sm);
  background: var(--bm-bg-canvas);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.bm-edit-photo--new {
  border-color: var(--bm-cta-gold);
}

.bm-edit-photo__img,
.bm-edit-photo__placeholder {
  width: 100%;
  height: 92px;
  object-fit: cover;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  font-size: 0.78rem;
  font-weight: 600;
}

.bm-edit-photo__meta {
  padding: 0.45rem 0.55rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}

.bm-edit-photo__name {
  font-size: 0.76rem;
  color: var(--bm-ink-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bm-edit-photo__remove {
  border: none;
  background: transparent;
  color: var(--bm-status-danger);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
}

.bm-edit-photo__remove:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
  border-radius: 2px;
}

.bm-edit-photo__remove:active:not(:disabled) {
  transform: translateY(1px);
}

.bm-edit-photo__remove:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.bm-edit-form__map {
  border-radius: var(--bm-radius-md);
  overflow: hidden;
  border: 1px solid var(--bm-border-subtle);
  min-height: 210px;
}

.bm-edit-form__map-fallback {
  height: 210px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  font-size: 0.88rem;
}

.bm-edit-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.7rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--bm-border-subtle);
}

@media (max-width: 640px) {
  .bm-edit-form__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
