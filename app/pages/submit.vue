<script setup lang="ts">
import type {
  ContributorObservation,
  CreateObservationRequest,
  ExactLocation,
  TaxonCategory,
  TaxonSummary,
  UserProfile,
} from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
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

const policyVersion = computed(() => String(config.public.policyVersion ?? '1.0'))
const todayIso = ref(getLocalTodayIsoDate())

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

function onIdentificationModeChange(mode: 'none' | 'taxon' | 'claimed') {
  identificationMode.value = mode
  if (mode !== 'taxon') {
    selectedTaxonId.value = ''
  }
  if (mode !== 'claimed') {
    claimedName.value = ''
  }
  validationErrors.value = { ...validationErrors.value, identification: undefined }
}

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

function onConsented(profile: UserProfile) {
  if (auth.accessToken.value) {
    auth.setSession(profile, auth.accessToken.value, auth.authProvider.value ?? 'supabase')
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

      <SubmitContributorConsentGate
        v-else-if="auth.needsConsent.value"
        :policy-version="policyVersion"
        :initial-display-name="auth.user.value?.displayName"
        :initial-attribution="auth.user.value?.attributionPreference"
        @consented="onConsented"
      />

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
          class="bm-callout"
          data-testid="submit-ai-analysis-panel"
        >
          <p class="bm-callout__title">{{ aiDisplay.statusLabel }}</p>
          <p>{{ aiDisplay.detail }}</p>
          <p class="bm-ai-disclaimer">
            <code class="bm-code">{{ aiDisplay.disclaimer }}</code>
          </p>
        </div>

        <div class="bm-submit-confirmation__actions">
          <button
            type="button"
            class="bm-btn bm-btn--primary"
            data-testid="submit-another-btn"
            @click="resetForAnotherObservation"
          >
            Submit another
          </button>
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
        <div
          v-if="submitError"
          class="bm-callout bm-callout--danger"
          role="alert"
          data-testid="submit-api-error"
        >
          <p class="bm-callout__title">Could not submit Observation</p>
          <p>{{ submitError }}</p>
        </div>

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

          <div v-if="locationMode === 'gps'" class="bm-location-panel" data-testid="location-panel-gps">
            <button
              type="button"
              class="bm-btn bm-btn--secondary"
              :disabled="isLocatingGps || isBusy"
              data-testid="gps-locate-btn"
              @click="onRequestBrowserGps"
            >
              {{ isLocatingGps ? 'Locating…' : 'Use browser GPS' }}
            </button>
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
            <label class="bm-field">
              <span class="bm-field__label">Latitude (-90 to 90)</span>
              <input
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
            </label>
            <label class="bm-field">
              <span class="bm-field__label">Longitude (-180 to 180)</span>
              <input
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
            </label>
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

          <div
            v-if="coordinateState.valid && coordinateState.outsideLeyte"
            class="bm-callout bm-callout--planned"
            role="status"
            data-testid="outside-leyte-warning"
          >
            <p>
              <strong>Outside Leyte bounds:</strong> These coordinates appear to be outside Leyte
              (9.8&deg;&ndash;11.6&deg; N, 124.2&deg;&ndash;125.4&deg; E). Double-check the pin or
              coordinates before submitting.
            </p>
          </div>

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
            <label class="bm-field">
              <span class="bm-field__label">Observation date *</span>
              <input
                v-model="observedOn"
                type="date"
                :max="todayIso"
                required
                :disabled="isBusy"
                data-testid="observed-on-input"
              />
              <span class="bm-field__hint">Published at date-only precision to protect privacy.</span>
              <span v-if="validationErrors.observedOn" class="bm-field-error" role="alert">
                {{ validationErrors.observedOn }}
              </span>
            </label>

            <label class="bm-field">
              <span class="bm-field__label">Wildlife category *</span>
              <select
                v-model="wildlifeCategory"
                required
                :disabled="isBusy"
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
              <span v-if="validationErrors.wildlifeCategory" class="bm-field-error" role="alert">
                {{ validationErrors.wildlifeCategory }}
              </span>
            </label>
          </div>

          <fieldset class="bm-fieldset">
            <legend class="bm-field__label">Species identification (optional)</legend>
            <div class="bm-id-mode-row">
              <label class="bm-radio-row">
                <input
                  type="radio"
                  name="identificationMode"
                  value="none"
                  :checked="identificationMode === 'none'"
                  :disabled="isBusy"
                  @change="onIdentificationModeChange('none')"
                />
                <span>Not sure yet</span>
              </label>
              <label class="bm-radio-row">
                <input
                  type="radio"
                  name="identificationMode"
                  value="taxon"
                  :checked="identificationMode === 'taxon'"
                  :disabled="isBusy"
                  data-testid="id-mode-taxon"
                  @change="onIdentificationModeChange('taxon')"
                />
                <span>Select curated Taxon</span>
              </label>
              <label class="bm-radio-row">
                <input
                  type="radio"
                  name="identificationMode"
                  value="claimed"
                  :checked="identificationMode === 'claimed'"
                  :disabled="isBusy"
                  data-testid="id-mode-claimed"
                  @change="onIdentificationModeChange('claimed')"
                />
                <span>Enter Claimed Name</span>
              </label>
            </div>
          </fieldset>

          <div v-if="identificationMode === 'taxon'" class="bm-field">
            <label class="bm-field">
              <span class="bm-field__label">Curated Taxon</span>
              <select
                v-model="selectedTaxonId"
                :disabled="isBusy || isLoadingTaxa"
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
              <span class="bm-field__hint">
                A human Reviewer confirms the final Taxon before publication.
              </span>
            </label>
            <p v-if="taxaLoadError" class="bm-field-error">{{ taxaLoadError }}</p>
          </div>

          <div v-if="identificationMode === 'claimed'" class="bm-field">
            <label class="bm-field">
              <span class="bm-field__label">Claimed Name</span>
              <input
                v-model="claimedName"
                type="text"
                maxlength="120"
                placeholder="e.g., Forest Kingfisher or local Visayan name"
                :disabled="isBusy"
                data-testid="claimed-name-input"
              />
              <span class="bm-field__hint">
                Your free-text species guess helps Reviewers verify the record; it is never
                published as authoritative without review.
              </span>
            </label>
          </div>

          <p v-if="validationErrors.identification" class="bm-field-error" role="alert">
            {{ validationErrors.identification }}
          </p>
        </section>

        <!-- 4. Sensitive Record & Field Notes -->
        <section class="bm-card bm-form-section" aria-labelledby="privacy-notes-heading">
          <div class="bm-form-section__head">
            <h2 id="privacy-notes-heading" class="bm-form-section__title">
              4. Location Sensitivity &amp; Field Notes
            </h2>
          </div>

          <div class="bm-sensitive-box">
            <label class="bm-checkbox-row bm-sensitive-toggle">
              <input
                type="checkbox"
                :checked="effectiveSensitivity.isSensitive"
                :disabled="isBusy || effectiveSensitivity.lockedByTaxon"
                data-testid="sensitive-record-checkbox"
                @change="userSensitiveToggle = ($event.target as HTMLInputElement).checked"
              />
              <span>
                <strong>Mark as Sensitive Record</strong>
                <span
                  v-if="effectiveSensitivity.lockedByTaxon"
                  class="bm-badge bm-badge--active bm-sensitive-badge"
                  data-testid="sensitive-locked-badge"
                >
                  Protected by Taxon default
                </span>
              </span>
            </label>
            <p class="bm-sensitive-box__desc">
              When enabled, Public Visitors never see the Exact Location: only a deterministic
              <strong>~5 km grid</strong> centroid (<code class="bm-code">0.045&deg;</code>) is
              published to protect vulnerable species from poaching or disturbance. Exact
              coordinates remain visible only to you, Reviewers, and Administrators.
            </p>
            <p
              v-if="effectiveSensitivity.lockedByTaxon && selectedTaxon"
              class="bm-field__hint"
              data-testid="sensitive-locked-note"
            >
              <strong>{{ selectedTaxon.commonName }}</strong> is protected as a Sensitive Record by
              default. Switch to another Taxon or Claimed Name if this selection was unintentional.
            </p>
          </div>

          <label class="bm-field">
            <span class="bm-field__label">Field notes (optional)</span>
            <textarea
              v-model="fieldNotes"
              rows="4"
              maxlength="2000"
              placeholder="Describe habitat, behavior, plumage/markings, count, or weather conditions to help Reviewers verify this Observation."
              :disabled="isBusy"
              data-testid="field-notes-textarea"
            />
          </label>
        </section>

        <div class="bm-submit-actions">
          <button
            type="submit"
            class="bm-btn bm-btn--primary"
            :disabled="isBusy"
            data-testid="submit-observation-btn"
          >
            <template v-if="submitPhase === 'uploading'">Uploading…</template>
            <template v-else-if="submitPhase === 'submitting'">Submitting…</template>
            <template v-else>Submit Observation</template>
          </button>
          <p class="bm-submit-actions__note">
            Approved Observations are published under CC BY-NC 4.0. AI Analysis runs as an optional,
            unverified aid and never blocks submission.
          </p>
        </div>
      </form>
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
  max-width: 52rem;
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
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-mode-tab {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-secondary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  padding: var(--bm-space-2) var(--bm-space-4);
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast),
    border-color var(--bm-transition-fast), transform var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-mode-tab:hover:not(:disabled):not(.bm-mode-tab--active) {
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-primary);
}

.bm-mode-tab:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-mode-tab:active:not(:disabled) {
  transform: translateY(1px);
}

.bm-mode-tab:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-mode-tab--active {
  background-color: var(--bm-brand-primary);
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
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

.bm-field {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-field__label {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
}

.bm-field__hint {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-field input[type='text'],
.bm-field input[type='number'],
.bm-field input[type='date'],
.bm-field select,
.bm-field textarea {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-base);
  min-height: 2.75rem;
  padding: var(--bm-space-2) var(--bm-space-3);
  transition: border-color var(--bm-transition-fast), background-color var(--bm-transition-fast);
  width: 100%;
}

.bm-field input[type='text']:hover:not(:disabled),
.bm-field input[type='number']:hover:not(:disabled),
.bm-field input[type='date']:hover:not(:disabled),
.bm-field select:hover:not(:disabled),
.bm-field textarea:hover:not(:disabled) {
  border-color: var(--bm-brand-primary);
}

.bm-field input[type='text']:focus-visible,
.bm-field input[type='number']:focus-visible,
.bm-field input[type='date']:focus-visible,
.bm-field select:focus-visible,
.bm-field textarea:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-field input[type='text']:disabled,
.bm-field input[type='number']:disabled,
.bm-field input[type='date']:disabled,
.bm-field select:disabled,
.bm-field textarea:disabled {
  background-color: var(--bm-bg-canvas);
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-field textarea {
  min-height: 6.5rem;
  resize: vertical;
}

.bm-fieldset {
  border: none;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  margin: 0;
  padding: 0;
}

.bm-id-mode-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
}

.bm-radio-row,
.bm-checkbox-row {
  align-items: flex-start;
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: flex;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2);
}

.bm-radio-row input,
.bm-checkbox-row input {
  margin-top: 0.2rem;
}

.bm-sensitive-box {
  background-color: var(--bm-bg-canvas);
  border-top: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  padding: var(--bm-space-4);
}

.bm-sensitive-badge {
  margin-left: var(--bm-space-2);
}

.bm-sensitive-box__desc {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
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

@media (prefers-reduced-motion: reduce) {
  .bm-mode-tab,
  .bm-field input,
  .bm-field select,
  .bm-field textarea {
    transition-duration: 0.01ms;
  }
}
</style>
