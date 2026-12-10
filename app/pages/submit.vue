<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiField from '~/components/ui/Field.vue'
import UiRadioGroup from '~/components/ui/RadioGroup.vue'
import UiSwitch from '~/components/ui/Switch.vue'
import type {
  ContributorObservation,
  CreateObservationRequest,
  ExactLocation,
  TaxonCategory,
  TaxonSummary,
} from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { buildConsentOnboardingUrl } from '~/utils/authGuard'
import {
  BAYBAY_CENTER,
  MAX_PHOTOS_PER_OBSERVATION,
  WILDLIFE_CATEGORY_OPTIONS,
  createClientObservationUuid,
  describeAiAnalysisStatus,
  formatFileSize,
  getLocalTodayIsoDate,
  mapGeolocationError,
  parseCoordinateInput,
  resolveEffectiveSensitivity,
  revokePhotoPreviews,
  roundCoord,
  uploadObservationPhotos,
  validateCoordinates,
  validateObservationForm,
  validatePhotoFile,
  type LocationEntryMode,
  type ObservationValidationErrors,
  type PendingPhotoItem,
} from '~/utils/observationSubmission'

useHead({
  title: 'Submit Observation',
})

const config = useRuntimeConfig()
const auth = useAuthSession()
const api = useApiClient()

const consentOnboardingUrl = buildConsentOnboardingUrl('/submit')
const todayIso = ref(getLocalTodayIsoDate())

const identificationOptions = [
  { value: 'none' as const, label: 'Not sure yet' },
  { value: 'taxon' as const, label: 'Select curated Taxon', testId: 'id-mode-taxon' },
  { value: 'claimed' as const, label: 'Enter Claimed Name', testId: 'id-mode-claimed' },
]

// Taxa reference list
const taxa = ref<TaxonSummary[]>([])
const isLoadingTaxa = ref(false)
const taxaLoadError = ref<string | null>(null)

// Form session state
const clientUuid = ref(createClientObservationUuid())
const locationMode = ref<LocationEntryMode>('map')
const latitude = ref<number | null>(null)
const longitude = ref<number | null>(null)
const locationAccuracyM = ref<number | null>(null)
const manualLatInput = ref('')
const manualLngInput = ref('')
const isLocatingGps = ref(false)
const gpsError = ref<string | null>(null)

const observedOn = ref(todayIso.value)
const wildlifeCategory = ref<TaxonCategory | ''>('')
const identificationMode = ref<'none' | 'taxon' | 'claimed'>('none')
const selectedTaxonId = ref<string>('')
const claimedName = ref('')
const userSensitiveToggle = ref(false)
const fieldNotes = ref('')

const photos = ref<PendingPhotoItem[]>([])
const photoSelectionError = ref<string | null>(null)

const validationErrors = ref<ObservationValidationErrors>({})
const submitPhase = ref<'idle' | 'uploading' | 'submitting'>('idle')
const submitError = ref<string | null>(null)

const submittedObservation = ref<ContributorObservation | null>(null)
const submittedFeedbackMessage = ref<string | null>(null)

const selectedTaxon = computed<TaxonSummary | null>(() => {
  if (identificationMode.value !== 'taxon' || !selectedTaxonId.value) return null
  return taxa.value.find((item) => item.id === selectedTaxonId.value) ?? null
})

const effectiveSensitivity = computed(() =>
  resolveEffectiveSensitivity(selectedTaxon.value, userSensitiveToggle.value),
)

const coordinateState = computed(() => validateCoordinates(latitude.value, longitude.value))

const validMapLocation = computed<ExactLocation | null>(() => {
  if (!coordinateState.value.valid || latitude.value === null || longitude.value === null) {
    return null
  }
  return { latitude: latitude.value, longitude: longitude.value }
})

const aiDisplay = computed(() =>
  submittedObservation.value
    ? describeAiAnalysisStatus(submittedObservation.value.aiAnalysis)
    : null,
)

const isBusy = computed(() => submitPhase.value !== 'idle')

watch(selectedTaxon, (taxon) => {
  if (taxon) {
    wildlifeCategory.value = taxon.category
  }
})

function syncManualInputsFromCoords(lat: number | null, lng: number | null) {
  manualLatInput.value = lat === null ? '' : String(lat)
  manualLngInput.value = lng === null ? '' : String(lng)
}

function applyLocation(location: ExactLocation, accuracyM: number | null = null) {
  latitude.value = location.latitude
  longitude.value = location.longitude
  locationAccuracyM.value = accuracyM
  syncManualInputsFromCoords(location.latitude, location.longitude)
  validationErrors.value = { ...validationErrors.value, location: undefined }
}

function onMapSelect(location: ExactLocation) {
  gpsError.value = null
  applyLocation(location, null)
}

function onManualCoordsInput() {
  gpsError.value = null
  const parsedLat = parseCoordinateInput(manualLatInput.value)
  const parsedLng = parseCoordinateInput(manualLngInput.value)
  latitude.value = parsedLat
  longitude.value = parsedLng
  locationAccuracyM.value = null
  validationErrors.value = { ...validationErrors.value, location: undefined }
}

function onRequestBrowserGps() {
  gpsError.value = null
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    gpsError.value = 'Browser GPS is not available on this device. Use the map pin or manual coordinates.'
    return
  }

  isLocatingGps.value = true
  navigator.geolocation.getCurrentPosition(
    (position) => {
      isLocatingGps.value = false
      const lat = roundCoord(position.coords.latitude)
      const lng = roundCoord(position.coords.longitude)
      const accuracy = Number.isFinite(position.coords.accuracy)
        ? Math.round(position.coords.accuracy)
        : null
      applyLocation({ latitude: lat, longitude: lng }, accuracy)
    },
    (error) => {
      isLocatingGps.value = false
      gpsError.value = mapGeolocationError(error.code)
    },
    {
      enableHighAccuracy: true,
      timeout: 12_000,
      maximumAge: 0,
    },
  )
}

watch(identificationMode, (mode) => {
  if (mode !== 'taxon') {
    selectedTaxonId.value = ''
  }
  if (mode !== 'claimed') {
    claimedName.value = ''
  }
  validationErrors.value = { ...validationErrors.value, identification: undefined }
})

const effectiveSensitiveModel = computed({
  get: () => effectiveSensitivity.value.isSensitive,
  set: (value: boolean) => {
    userSensitiveToggle.value = value
  },
})

function onPhotosSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  photoSelectionError.value = null

  if (files.length === 0) return

  const rejectedMessages: string[] = []

  for (const file of files) {
    if (photos.value.length >= MAX_PHOTOS_PER_OBSERVATION) {
      rejectedMessages.push(`Maximum of ${MAX_PHOTOS_PER_OBSERVATION} photos per Observation reached.`)
      break
    }

    const fileError = validatePhotoFile(file)
    if (fileError) {
      rejectedMessages.push(fileError)
      continue
    }

    const previewUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : null

    photos.value.push({
      localId: createClientObservationUuid(),
      file,
      previewUrl,
      uploadedMediaId: null,
      uploadStatus: 'pending',
      uploadError: null,
    })
  }

  if (rejectedMessages.length > 0) {
    photoSelectionError.value = rejectedMessages[0] ?? null
  }

  validationErrors.value = { ...validationErrors.value, photos: undefined }
  input.value = ''
}

function removePhoto(localId: string) {
  const index = photos.value.findIndex((item) => item.localId === localId)
  if (index === -1) return
  const [removed] = photos.value.splice(index, 1)
  if (removed) {
    revokePhotoPreviews([removed])
  }
}

async function loadTaxa() {
  isLoadingTaxa.value = true
  taxaLoadError.value = null
  try {
    const response = await api.get<TaxonSummary[]>('/v1/taxa')
    taxa.value = response.data
  } catch (error) {
    taxaLoadError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Curated Taxon list could not be loaded. You can still submit using a Claimed Name.'
  } finally {
    isLoadingTaxa.value = false
  }
}

async function onSubmitObservation() {
  submitError.value = null
  photoSelectionError.value = null
  todayIso.value = getLocalTodayIsoDate()

  const activeTaxonId = identificationMode.value === 'taxon' && selectedTaxonId.value
    ? selectedTaxonId.value
    : null
  const activeClaimedName = identificationMode.value === 'claimed' ? claimedName.value.trim() : ''

  const validation = validateObservationForm(
    {
      observedOn: observedOn.value,
      wildlifeCategory: wildlifeCategory.value,
      taxonId: activeTaxonId,
      claimedName: activeClaimedName,
      latitude: latitude.value,
      longitude: longitude.value,
      locationAccuracyM: locationAccuracyM.value,
      isSensitive: effectiveSensitivity.value.isSensitive,
      fieldNotes: fieldNotes.value,
      photos: photos.value,
    },
    todayIso.value,
  )

  validationErrors.value = validation.errors
  if (!validation.valid || latitude.value === null || longitude.value === null || !wildlifeCategory.value) {
    return
  }

  try {
    submitPhase.value = 'uploading'
    const mediaIds = await uploadObservationPhotos(photos.value, api, {
      apiMode: String(config.public.apiMode ?? 'live'),
    })

    submitPhase.value = 'submitting'
    const payload: CreateObservationRequest = {
      clientUuid: clientUuid.value,
      taxonId: activeTaxonId,
      claimedName: activeClaimedName || null,
      wildlifeCategory: wildlifeCategory.value,
      observedOn: observedOn.value,
      exactLocation: {
        latitude: latitude.value,
        longitude: longitude.value,
      },
      locationAccuracyM: locationAccuracyM.value,
      isSensitive: effectiveSensitivity.value.isSensitive,
      fieldNotes: fieldNotes.value.trim(),
      mediaIds,
    }

    const response = await api.post<ContributorObservation>('/v1/observations', payload)
    submittedObservation.value = response.data
    submittedFeedbackMessage.value = response.feedback.message
  } catch (error) {
    submitError.value =
      error instanceof ApiClientError
        ? error.message
        : error instanceof Error
          ? error.message
          : 'Unable to submit your Observation right now. Please try again.'
  } finally {
    submitPhase.value = 'idle'
  }
}

function resetForAnotherObservation() {
  revokePhotoPreviews(photos.value)
  clientUuid.value = createClientObservationUuid()
  latitude.value = null
  longitude.value = null
  locationAccuracyM.value = null
  manualLatInput.value = ''
  manualLngInput.value = ''
  gpsError.value = null
  todayIso.value = getLocalTodayIsoDate()
  observedOn.value = todayIso.value
  wildlifeCategory.value = ''
  identificationMode.value = 'none'
  selectedTaxonId.value = ''
  claimedName.value = ''
  userSensitiveToggle.value = false
  fieldNotes.value = ''
  photos.value = []
  photoSelectionError.value = null
  validationErrors.value = {}
  submitError.value = null
  submittedObservation.value = null
  submittedFeedbackMessage.value = null
}

onMounted(() => {
  void loadTaxa()
})

onBeforeUnmount(() => {
  revokePhotoPreviews(photos.value)
})
</script>

<template>
  <section class="bm-submit-page" aria-labelledby="submit-page-heading">
    <div class="bm-container bm-submit-wrap">
      <header class="bm-submit-header">
        <h1 id="submit-page-heading" class="bm-submit-title">Submit an Observation</h1>
        <p class="bm-submit-lead">
          Record a Leyte wildlife Observation for human Reviewer verification. Photos have EXIF and
          GPS metadata stripped on the server, and Sensitive Records publish only a ~5 km grid
          location.
        </p>
      </header>

      <div class="bm-submit-layout">
        <div class="bm-submit-main">
          <div v-if="!auth.isHydrated.value" class="bm-card" data-testid="submit-hydrating">
            <p>Checking your Contributor session…</p>
          </div>

      <section
        v-else-if="!auth.isAuthenticated.value"
        class="bm-card bm-submit-auth-required"
        data-testid="submit-auth-required"
      >
        <h2 class="bm-form-section__title">Sign in required</h2>
        <p>
          You must be signed in as a Contributor to submit an Observation.
        </p>
        <div>
          <NuxtLink to="/sign-in?redirect=/submit" class="bm-btn bm-btn--primary">
            Sign in to continue
          </NuxtLink>
        </div>
      </section>

      <section
        v-else-if="auth.needsConsent.value"
        class="bm-card bm-submit-auth-required"
        data-testid="submit-consent-required"
      >
        <h2 class="bm-form-section__title">Contributor Consent required</h2>
        <p>
          Review and accept the current Privacy Notice and CC BY-NC 4.0 license before submitting
          an Observation.
        </p>
        <div>
          <NuxtLink :to="consentOnboardingUrl" class="bm-btn bm-btn--primary">
            Complete Contributor Consent
          </NuxtLink>
        </div>
      </section>

      <section
        v-else-if="submittedObservation"
        class="bm-card bm-submit-confirmation"
        aria-live="polite"
        data-testid="submit-confirmation-panel"
      >
        <h2 class="bm-submit-confirmation__title">Observation received</h2>
        <p class="bm-submit-confirmation__feedback" data-testid="submit-feedback-message">
          {{ submittedFeedbackMessage || 'Your Observation has been submitted to the Review Queue.' }}
        </p>

        <dl class="bm-submit-summary">
          <div>
            <dt>Status</dt>
            <dd><span class="bm-badge bm-badge--active">Submitted for Review</span></dd>
          </div>
          <div>
            <dt>Observation ID</dt>
            <dd><code class="bm-code">{{ submittedObservation.id }}</code></dd>
          </div>
          <div>
            <dt>Observation date</dt>
            <dd>{{ submittedObservation.observedOn }}</dd>
          </div>
          <div>
            <dt>Species identification</dt>
            <dd>
              <template v-if="submittedObservation.taxon">
                {{ submittedObservation.taxon.commonName }}
                <em>({{ submittedObservation.taxon.scientificName }})</em>
              </template>
              <template v-else-if="submittedObservation.claimedName">
                {{ submittedObservation.claimedName }} (Claimed Name)
              </template>
              <template v-else>Unidentified (a Reviewer will classify)</template>
            </dd>
          </div>
          <div>
            <dt>Location privacy</dt>
            <dd>
              <template v-if="submittedObservation.isSensitive">
                <strong>Sensitive Record:</strong> exact coordinates are restricted to you,
                Reviewers, and Administrators; Public Visitors will see only a ~5 km grid centroid.
              </template>
              <template v-else>
                Standard record (exact coordinates kept private until a Reviewer approves).
              </template>
            </dd>
          </div>
        </dl>

        <div
          v-if="aiDisplay"
          class="bm-ai-box"
          data-testid="submit-ai-analysis-panel"
        >
          <p class="bm-ai-box__head">
            <span>{{ aiDisplay.statusLabel }}</span>
            <span class="bm-badge bm-badge--planned">Not verified</span>
          </p>
          <p>{{ aiDisplay.detail }}</p>
          <p class="bm-ai-disclaimer">
            <code class="bm-code">{{ aiDisplay.disclaimer }}</code>
          </p>
        </div>

        <div class="bm-submit-confirmation__actions">
          <UiButton
            data-testid="submit-another-btn"
            @click="resetForAnotherObservation"
          >
            Submit another
          </UiButton>
          <NuxtLink to="/" class="bm-btn bm-btn--secondary">
            Return home
          </NuxtLink>
        </div>
      </section>

      <form
        v-else
        class="bm-submit-form"
        novalidate
        data-testid="submit-observation-form"
        @submit.prevent="onSubmitObservation"
      >
        <UiCallout
          v-if="submitError"
          tone="danger"
          title="Could not submit Observation"
          data-testid="submit-api-error"
        >
          <p>{{ submitError }}</p>
        </UiCallout>

        <!-- 1. Photos -->
        <section class="bm-card bm-form-section" aria-labelledby="photos-heading">
          <div class="bm-form-section__head">
            <h2 id="photos-heading" class="bm-form-section__title">1. Observation Photos</h2>
            <p class="bm-form-section__desc">
              Upload 1 to {{ MAX_PHOTOS_PER_OBSERVATION }} photos (JPEG, PNG, or WebP, up to 10 MB
              each). EXIF and GPS metadata are stripped server-side and files are stored in a
              private bucket (<code class="bm-code">observations/&lt;media uuid&gt;</code>).
            </p>
          </div>

          <label class="bm-photo-dropzone">
            <span class="bm-btn bm-btn--secondary">Choose photos</span>
            <span class="bm-photo-dropzone__hint">
              {{ photos.length }} / {{ MAX_PHOTOS_PER_OBSERVATION }} selected
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              :disabled="isBusy || photos.length >= MAX_PHOTOS_PER_OBSERVATION"
              class="bm-sr-only"
              data-testid="photo-file-input"
              @change="onPhotosSelected"
            />
          </label>

          <p
            v-if="photoSelectionError || validationErrors.photos"
            class="bm-field-error"
            role="alert"
            data-testid="photo-error"
          >
            {{ photoSelectionError || validationErrors.photos }}
          </p>

          <ul v-if="photos.length > 0" class="bm-photo-list" data-testid="photo-preview-list">
            <li v-for="item in photos" :key="item.localId" class="bm-photo-item">
              <img
                v-if="item.previewUrl"
                :src="item.previewUrl"
                :alt="`Preview of ${item.file.name}`"
                class="bm-photo-item__thumb"
              />
              <div class="bm-photo-item__meta">
                <p class="bm-photo-item__name">{{ item.file.name }}</p>
                <p class="bm-photo-item__size">
                  {{ formatFileSize(item.file.size) }}
                  <span
                    v-if="item.uploadStatus === 'uploaded'"
                    class="bm-badge bm-badge--active"
                  >
                    Uploaded
                  </span>
                  <span
                    v-else-if="item.uploadStatus === 'uploading'"
                    class="bm-badge bm-badge--planned"
                  >
                    Uploading…
                  </span>
                  <span
                    v-else-if="item.uploadStatus === 'error'"
                    class="bm-badge bm-badge--danger"
                  >
                    Upload failed
                  </span>
                </p>
                <p v-if="item.uploadError" class="bm-field-error">{{ item.uploadError }}</p>
              </div>
              <button
                type="button"
                class="bm-btn bm-btn--ghost bm-photo-item__remove"
                :disabled="isBusy"
                :aria-label="`Remove ${item.file.name}`"
                @click="removePhoto(item.localId)"
              >
                Remove
              </button>
            </li>
          </ul>
        </section>

        <!-- 2. Location -->
        <section class="bm-card bm-form-section" aria-labelledby="location-heading">
          <div class="bm-form-section__head">
            <h2 id="location-heading" class="bm-form-section__title">2. Exact Location</h2>
            <p class="bm-form-section__desc">
              Provide the Observation location using browser GPS, an interactive map pin, or manual
              latitude/longitude coordinates. All three methods stay in sync.
            </p>
          </div>

          <div class="bm-mode-tabs" role="tablist" aria-label="Location entry methods">
            <button
              type="button"
              role="tab"
              :aria-selected="locationMode === 'gps'"
              class="bm-mode-tab"
              :class="{ 'bm-mode-tab--active': locationMode === 'gps' }"
              data-testid="location-mode-gps"
              @click="locationMode = 'gps'"
            >
              Browser GPS
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="locationMode === 'map'"
              class="bm-mode-tab"
              :class="{ 'bm-mode-tab--active': locationMode === 'map' }"
              data-testid="location-mode-map"
              @click="locationMode = 'map'"
            >
              Map Pin
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="locationMode === 'manual'"
              class="bm-mode-tab"
              :class="{ 'bm-mode-tab--active': locationMode === 'manual' }"
              data-testid="location-mode-manual"
              @click="locationMode = 'manual'"
            >
              Manual Lat / Lng
            </button>
          </div>

          <div v-if="locationMode === 'gps'" class="bm-location-panel bm-gps-strip" data-testid="location-panel-gps">
            <UiButton
              variant="bark"
              :disabled="isLocatingGps || isBusy"
              :busy="isLocatingGps"
              busy-label="Locating…"
              data-testid="gps-locate-btn"
              @click="onRequestBrowserGps"
            >
              Use browser GPS
            </UiButton>
            <p class="bm-field__hint">
              Location is read once in the foreground when you click this button, never tracked in
              the background.
            </p>
            <p v-if="gpsError" class="bm-field-error" role="alert" data-testid="gps-error">
              {{ gpsError }}
            </p>
          </div>

          <div v-else-if="locationMode === 'map'" class="bm-location-panel" data-testid="location-panel-map">
            <ClientOnly>
              <MapLocationPickerMap
                :location="validMapLocation"
                :default-center="BAYBAY_CENTER"
                @select="onMapSelect"
              />
              <template #fallback>
                <div class="bm-map-fallback">
                  Loading interactive OpenStreetMap location picker…
                </div>
              </template>
            </ClientOnly>
          </div>

          <div v-else class="bm-location-panel bm-coord-grid" data-testid="location-panel-manual">
            <UiField v-slot="{ id }" label="Latitude (-90 to 90)">
              <input
                :id="id"
                v-model="manualLatInput"
                type="number"
                step="any"
                min="-90"
                max="90"
                placeholder="10.6765"
                :disabled="isBusy"
                data-testid="manual-lat-input"
                @input="onManualCoordsInput"
              />
            </UiField>
            <UiField v-slot="{ id }" label="Longitude (-180 to 180)">
              <input
                :id="id"
                v-model="manualLngInput"
                type="number"
                step="any"
                min="-180"
                max="180"
                placeholder="124.8006"
                :disabled="isBusy"
                data-testid="manual-lng-input"
                @input="onManualCoordsInput"
              />
            </UiField>
          </div>

          <div
            v-if="latitude !== null && longitude !== null && coordinateState.valid"
            class="bm-coord-summary"
            data-testid="selected-coordinates"
          >
            <span>
              Selected Exact Location:
              <code class="bm-code">{{ latitude.toFixed(6) }}, {{ longitude.toFixed(6) }}</code>
            </span>
            <span v-if="locationAccuracyM !== null" class="bm-badge bm-badge--neutral">
              GPS &plusmn;{{ locationAccuracyM }} m
            </span>
          </div>

          <UiCallout
            v-if="coordinateState.valid && coordinateState.outsideLeyte"
            tone="warning"
            live
            data-testid="outside-leyte-warning"
          >
            <p>
              <strong>Outside Leyte bounds:</strong> These coordinates appear to be outside Leyte
              (9.8&deg;&ndash;11.6&deg; N, 124.2&deg;&ndash;125.4&deg; E). Double-check the pin or
              coordinates before submitting.
            </p>
          </UiCallout>

          <p
            v-if="validationErrors.location"
            class="bm-field-error"
            role="alert"
            data-testid="location-error"
          >
            {{ validationErrors.location }}
          </p>
        </section>

        <!-- 3. Observation Details & Species -->
        <section class="bm-card bm-form-section" aria-labelledby="details-heading">
          <div class="bm-form-section__head">
            <h2 id="details-heading" class="bm-form-section__title">
              3. Observation Date, Category &amp; Species
            </h2>
          </div>

          <div class="bm-details-grid">
            <UiField
              v-slot="{ id, describedBy, invalid }"
              label="Observation date"
              hint="Published at date-only precision to protect privacy."
              :error="validationErrors.observedOn"
              required
            >
              <input
                :id="id"
                v-model="observedOn"
                type="date"
                :max="todayIso"
                required
                :disabled="isBusy"
                :aria-describedby="describedBy"
                :aria-invalid="invalid || undefined"
                data-testid="observed-on-input"
              />
            </UiField>

            <UiField
              v-slot="{ id, describedBy, invalid }"
              label="Wildlife category"
              :error="validationErrors.wildlifeCategory"
              required
            >
              <select
                :id="id"
                v-model="wildlifeCategory"
                required
                :disabled="isBusy"
                :aria-describedby="describedBy"
                :aria-invalid="invalid || undefined"
                data-testid="wildlife-category-select"
              >
                <option value="" disabled>Select a category</option>
                <option
                  v-for="opt in WILDLIFE_CATEGORY_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </option>
              </select>
            </UiField>
          </div>

          <UiRadioGroup
            v-model="identificationMode"
            legend="Species identification (optional)"
            name="identificationMode"
            layout="inline"
            :options="identificationOptions"
            :disabled="isBusy"
            :error="validationErrors.identification"
          />

          <UiField
            v-if="identificationMode === 'taxon'"
            v-slot="{ id, describedBy }"
            label="Curated Taxon"
            hint="A human Reviewer confirms the final Taxon before publication."
            :error="taxaLoadError"
          >
            <select
              :id="id"
              v-model="selectedTaxonId"
              :disabled="isBusy || isLoadingTaxa"
              :aria-describedby="describedBy"
              data-testid="taxon-select"
            >
              <option value="">
                {{ isLoadingTaxa ? 'Loading curated Taxa…' : 'Choose a curated Taxon' }}
              </option>
              <option v-for="taxon in taxa" :key="taxon.id" :value="taxon.id">
                {{ taxon.commonName }} ({{ taxon.scientificName }}){{
                  taxon.sensitiveByDefault ? ' (Sensitive by default)' : ''
                }}
              </option>
            </select>
          </UiField>

          <UiField
            v-if="identificationMode === 'claimed'"
            v-slot="{ id, describedBy }"
            label="Claimed Name"
            hint="Your free-text species guess helps Reviewers verify the record; it is never published as authoritative without review."
          >
            <input
              :id="id"
              v-model="claimedName"
              type="text"
              maxlength="120"
              placeholder="e.g., Forest Kingfisher or local Visayan name"
              :disabled="isBusy"
              :aria-describedby="describedBy"
              data-testid="claimed-name-input"
            />
          </UiField>
        </section>

        <!-- 4. Sensitive Record & Field Notes -->
        <section class="bm-card bm-form-section" aria-labelledby="privacy-notes-heading">
          <div class="bm-form-section__head">
            <h2 id="privacy-notes-heading" class="bm-form-section__title">
              4. Location Sensitivity &amp; Field Notes
            </h2>
          </div>

          <div class="bm-sensitive-box">
            <UiSwitch
              v-model="effectiveSensitiveModel"
              label="Mark as Sensitive Record"
              :disabled="isBusy || effectiveSensitivity.lockedByTaxon"
              test-id="sensitive-record-checkbox"
            >
              <template #badge>
                <span
                  v-if="effectiveSensitivity.lockedByTaxon"
                  class="bm-badge bm-badge--active"
                  data-testid="sensitive-locked-badge"
                >
                  Protected by Taxon default
                </span>
              </template>
              When enabled, Public Visitors never see the Exact Location: only a deterministic
              <strong>~5 km grid</strong> centroid (<code class="bm-code">0.045&deg;</code>) is
              published to protect vulnerable species from poaching or disturbance. Exact
              coordinates remain visible only to you, Reviewers, and Administrators.
            </UiSwitch>
            <p
              v-if="effectiveSensitivity.lockedByTaxon && selectedTaxon"
              class="bm-sensitive-box__note"
              data-testid="sensitive-locked-note"
            >
              <strong>{{ selectedTaxon.commonName }}</strong> is protected as a Sensitive Record by
              default. Switch to another Taxon or Claimed Name if this selection was unintentional.
            </p>
          </div>

          <UiField v-slot="{ id }" label="Field notes (optional)">
            <textarea
              :id="id"
              v-model="fieldNotes"
              rows="4"
              maxlength="2000"
              placeholder="Describe habitat, behavior, plumage/markings, count, or weather conditions to help Reviewers verify this Observation."
              :disabled="isBusy"
              data-testid="field-notes-textarea"
            />
          </UiField>
        </section>

        <div class="bm-submit-actions">
          <UiButton
            type="submit"
            :busy="isBusy"
            :busy-label="submitPhase === 'uploading' ? 'Uploading…' : 'Submitting…'"
            data-testid="submit-observation-btn"
          >
            Submit Observation
          </UiButton>
          <p class="bm-submit-actions__note">
            Approved Observations are published under CC BY-NC 4.0. AI Analysis runs as an optional,
            unverified aid and never blocks submission.
          </p>
        </div>
      </form>
        </div>

        <aside class="bm-submit-aside" aria-labelledby="what-next-heading">
          <div class="bm-card bm-card--dark bm-what-next">
            <h2 id="what-next-heading" class="bm-what-next__title">What happens next</h2>
            <ol class="bm-what-next__list">
              <li>It’s saved as <strong>Submitted</strong>. You can still withdraw it.</li>
              <li>An AI species suggestion appears in My Observations. It’s only a hint.</li>
              <li>A Reviewer checks it and confirms the species.</li>
              <li>Once approved, it shows on the public map.</li>
            </ol>
          </div>
          <p class="bm-submit-aside__note">
            In the field with no signal? The Android app saves Drafts offline and syncs later.
          </p>
        </aside>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bm-submit-page {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-10) var(--bm-space-12);
}

.bm-submit-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
  max-width: 68rem;
}

.bm-submit-layout {
  align-items: start;
  display: grid;
  gap: var(--bm-space-6);
  grid-template-columns: minmax(0, 1fr) 19rem;
}

.bm-submit-main {
  min-width: 0;
}

.bm-submit-aside {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  position: sticky;
  top: calc(var(--bm-nav-height) + var(--bm-space-4));
}

.bm-what-next {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-what-next__title {
  font-size: var(--bm-text-lg);
}

.bm-what-next__list {
  display: flex;
  flex-direction: column;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2);
  margin: 0;
  padding-left: var(--bm-space-5);
}

.bm-submit-aside__note {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  padding-inline: var(--bm-space-1);
}

.bm-ai-box__head {
  align-items: center;
  color: var(--bm-ink-primary);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-sm);
  font-weight: 700;
  gap: var(--bm-space-2);
}

.bm-gps-strip {
  align-items: flex-start;
  background-color: var(--bm-bg-inset);
  border-radius: var(--bm-radius-md);
  padding: var(--bm-space-4);
}

.bm-submit-header {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-submit-title {
  font-size: clamp(1.875rem, 3.2vw, 2.5rem);
  line-height: 1.15;
}

.bm-submit-lead {
  color: var(--bm-ink-secondary);
  max-width: 44rem;
}

.bm-submit-form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
}

.bm-form-section {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-form-section__head {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-form-section__title {
  font-size: clamp(1.25rem, 2vw, 1.5rem);
  line-height: 1.25;
}

.bm-form-section__desc {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
}

.bm-photo-dropzone {
  align-items: center;
  background-color: var(--bm-bg-canvas);
  border: 1px dashed var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  cursor: pointer;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  padding: var(--bm-space-4);
}

.bm-photo-dropzone__hint {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-photo-list {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  list-style: none;
  margin: 0;
  padding: 0;
}

.bm-photo-item {
  align-items: center;
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  display: flex;
  gap: var(--bm-space-3);
  padding: var(--bm-space-3);
}

.bm-photo-item__thumb {
  border-radius: var(--bm-radius-sm);
  flex-shrink: 0;
  height: 3.75rem;
  object-fit: cover;
  width: 3.75rem;
}

.bm-photo-item__meta {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.bm-photo-item__name {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bm-photo-item__size {
  align-items: center;
  color: var(--bm-ink-muted);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-xs);
  gap: var(--bm-space-2);
}

.bm-photo-item__remove {
  flex-shrink: 0;
}

.bm-mode-tabs {
  align-self: flex-start;
  background-color: var(--bm-bg-subtle);
  border-radius: var(--bm-radius-sm);
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: var(--bm-space-1);
}

.bm-mode-tab {
  background-color: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--bm-ink-secondary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  padding: var(--bm-space-2) var(--bm-space-4);
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-mode-tab:hover:not(:disabled):not(.bm-mode-tab--active) {
  color: var(--bm-ink-primary);
}

.bm-mode-tab:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-mode-tab:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-mode-tab--active {
  background-color: var(--bm-bg-surface);
  box-shadow: var(--bm-shadow-tab);
  color: var(--bm-ink-primary);
}

.bm-location-panel {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-map-fallback {
  align-items: center;
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-muted);
  display: flex;
  height: 20rem;
  justify-content: center;
  padding: var(--bm-space-4);
}

.bm-coord-grid,
.bm-details-grid {
  display: grid;
  gap: var(--bm-space-4);
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
}

.bm-coord-summary {
  align-items: center;
  color: var(--bm-ink-primary);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2);
}

.bm-field__hint,
.bm-sensitive-box__note {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-sensitive-box {
  background-color: var(--bm-bg-canvas);
  border-top: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  padding: var(--bm-space-4);
}

.bm-field-error {
  color: var(--bm-status-danger);
  font-size: var(--bm-text-sm);
  font-weight: 500;
}

.bm-submit-actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
}

.bm-submit-actions__note {
  color: var(--bm-ink-muted);
  flex: 1;
  font-size: var(--bm-text-xs);
  min-width: 14rem;
}

.bm-submit-auth-required {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  align-items: flex-start;
}

.bm-submit-confirmation {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  align-items: flex-start;
}

.bm-submit-confirmation__title {
  font-size: clamp(1.5rem, 2.5vw, 1.875rem);
}

.bm-submit-confirmation__feedback {
  color: var(--bm-ink-primary);
  font-weight: 500;
}

.bm-submit-summary {
  display: grid;
  gap: var(--bm-space-3);
  margin: 0;
  width: 100%;
}

.bm-submit-summary dt {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  font-weight: 600;
}

.bm-submit-summary dd {
  color: var(--bm-ink-primary);
  margin: 0.15rem 0 0;
}

.bm-ai-disclaimer {
  margin-top: var(--bm-space-2);
}

.bm-submit-confirmation__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  padding-top: var(--bm-space-2);
}

@media (max-width: 900px) {
  .bm-submit-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .bm-submit-aside {
    position: static;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-mode-tab {
    transition-duration: 0.01ms;
  }
}
</style>
