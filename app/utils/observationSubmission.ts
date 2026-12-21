import type {
  AiAnalysisSummary,
  AllowedPhotoMimeType,
  ExactLocation,
  TaxonCategory,
  TaxonSummary,
  UploadSignedUrlRequest,
  UploadSignedUrlResponse,
} from '~/types/api'
import type { ApiClient } from '~/utils/apiClient'

export const BAYBAY_CENTER: Readonly<ExactLocation> = {
  latitude: 10.6765,
  longitude: 124.8006,
}

export const LEYTE_BOUNDS = {
  minLat: 9.8,
  maxLat: 11.6,
  minLng: 124.2,
  maxLng: 125.4,
} as const

export const MIN_PHOTOS_PER_OBSERVATION = 1
export const MAX_PHOTOS_PER_OBSERVATION = 5
export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024

export const ALLOWED_PHOTO_MIME_TYPES: readonly AllowedPhotoMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const WILDLIFE_CATEGORY_OPTIONS: readonly { value: TaxonCategory; label: string }[] = [
  { value: 'bird', label: 'Bird' },
  { value: 'mammal', label: 'Mammal' },
  { value: 'reptile', label: 'Reptile' },
  { value: 'amphibian', label: 'Amphibian' },
  { value: 'insect', label: 'Insect' },
  { value: 'other', label: 'Other' },
] as const

export type LocationEntryMode = 'gps' | 'map' | 'manual'

export interface PendingPhotoItem {
  localId: string
  file: File
  previewUrl: string | null
  uploadedMediaId: string | null
  uploadStatus: 'pending' | 'uploading' | 'uploaded' | 'error'
  uploadError: string | null
}

export interface ObservationFormDraft {
  observedOn: string
  wildlifeCategory: TaxonCategory | ''
  taxonId: string | null
  claimedName: string
  latitude: number | null
  longitude: number | null
  locationAccuracyM: number | null
  isSensitive: boolean
  fieldNotes: string
  photos: readonly Pick<PendingPhotoItem, 'file'>[]
}

export interface ObservationValidationErrors {
  observedOn?: string
  wildlifeCategory?: string
  identification?: string
  location?: string
  photos?: string
}

export interface CoordinateValidationResult {
  valid: boolean
  error: string | null
  outsideLeyte: boolean
}

export function getLocalTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function createClientObservationUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const rand = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1)
  return `${rand()}${rand()}-${rand()}-4${rand().slice(1)}-8${rand().slice(1)}-${rand()}${rand()}${rand()}`
}

export function isAllowedPhotoMimeType(mimeType: string): mimeType is AllowedPhotoMimeType {
  return (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(mimeType)
}

export function validatePhotoFile(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (!isAllowedPhotoMimeType(file.type)) {
    return `"${file.name}" is not a supported image type. Use JPEG, PNG, or WebP.`
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB limit.`
  }
  return null
}

export function roundCoord(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

export function revokePhotoPreviews(
  items: readonly Pick<PendingPhotoItem, 'previewUrl'>[],
): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return
  for (const item of items) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl)
    }
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function parseCoordinateInput(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null
  }
  const trimmed = raw.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) return null
  return parsed
}

export function isWithinLeyteBounds(latitude: number, longitude: number): boolean {
  return (
    latitude >= LEYTE_BOUNDS.minLat &&
    latitude <= LEYTE_BOUNDS.maxLat &&
    longitude >= LEYTE_BOUNDS.minLng &&
    longitude <= LEYTE_BOUNDS.maxLng
  )
}

export function clampToLeyteBounds(latitude: number, longitude: number): ExactLocation {
  return {
    latitude: roundCoord(Math.min(LEYTE_BOUNDS.maxLat, Math.max(LEYTE_BOUNDS.minLat, latitude))),
    longitude: roundCoord(Math.min(LEYTE_BOUNDS.maxLng, Math.max(LEYTE_BOUNDS.minLng, longitude))),
  }
}

export function validateCoordinates(
  latitude: number | null,
  longitude: number | null,
): CoordinateValidationResult {
  if (latitude === null || longitude === null) {
    return {
      valid: false,
      error: 'Select a location using browser GPS, the map pin, or manual coordinates.',
      outsideLeyte: false,
    }
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      valid: false,
      error: 'Latitude must be between -90 and 90 degrees.',
      outsideLeyte: false,
    }
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      valid: false,
      error: 'Longitude must be between -180 and 180 degrees.',
      outsideLeyte: false,
    }
  }
  return {
    valid: true,
    error: null,
    outsideLeyte: !isWithinLeyteBounds(latitude, longitude),
  }
}

export function resolveEffectiveSensitivity(
  selectedTaxon: TaxonSummary | null,
  userSensitivity: boolean,
): { isSensitive: boolean; lockedByTaxon: boolean } {
  if (selectedTaxon?.sensitiveByDefault) {
    return { isSensitive: true, lockedByTaxon: true }
  }
  return { isSensitive: userSensitivity, lockedByTaxon: false }
}

export function validateObservationForm(
  draft: ObservationFormDraft,
  todayIso: string = getLocalTodayIsoDate(),
): { valid: boolean; errors: ObservationValidationErrors; outsideLeyte: boolean } {
  const errors: ObservationValidationErrors = {}

  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.observedOn)) {
    errors.observedOn = 'Enter a valid observation date (YYYY-MM-DD).'
  } else if (draft.observedOn > todayIso) {
    errors.observedOn = 'Observation date cannot be in the future.'
  }

  if (!draft.wildlifeCategory) {
    errors.wildlifeCategory = 'Select a wildlife category.'
  }

  if (draft.taxonId && draft.claimedName.trim()) {
    errors.identification = 'Choose either a curated Taxon or a free-text Claimed Name, not both.'
  }

  const coordResult = validateCoordinates(draft.latitude, draft.longitude)
  if (!coordResult.valid && coordResult.error) {
    errors.location = coordResult.error
  }

  if (draft.photos.length < MIN_PHOTOS_PER_OBSERVATION) {
    errors.photos = 'Add at least 1 photo of the wildlife Observation.'
  } else if (draft.photos.length > MAX_PHOTOS_PER_OBSERVATION) {
    errors.photos = `You can attach up to ${MAX_PHOTOS_PER_OBSERVATION} photos per Observation.`
  } else {
    for (const photo of draft.photos) {
      const fileError = validatePhotoFile(photo.file)
      if (fileError) {
        errors.photos = fileError
        break
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    outsideLeyte: coordResult.outsideLeyte,
  }
}

export function mapGeolocationError(code?: number): string {
  switch (code) {
    case 1:
      return 'Location permission was denied. Enable browser location access or place a pin on the map.'
    case 2:
      return 'Your device could not determine a GPS fix. Try again or place a pin on the map.'
    case 3:
      return 'GPS lookup timed out. Try again or enter coordinates manually.'
    default:
      return 'Unable to read browser GPS location. Use the map pin or manual coordinates instead.'
  }
}

export interface UploadPhotosOptions {
  apiMode?: string
  fetchImpl?: typeof fetch
}

export async function uploadObservationPhotos(
  photos: PendingPhotoItem[],
  api: Pick<ApiClient, 'post'>,
  options: UploadPhotosOptions = {},
): Promise<string[]> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const mediaIds: string[] = []

  for (const photo of photos) {
    if (photo.uploadedMediaId) {
      photo.uploadStatus = 'uploaded'
      photo.uploadError = null
      mediaIds.push(photo.uploadedMediaId)
      continue
    }

    const fileError = validatePhotoFile(photo.file)
    if (fileError) {
      photo.uploadStatus = 'error'
      photo.uploadError = fileError
      throw new Error(fileError)
    }

    photo.uploadStatus = 'uploading'
    photo.uploadError = null

    try {
      const requestBody: UploadSignedUrlRequest = {
        fileType: photo.file.type as AllowedPhotoMimeType,
        fileSize: photo.file.size,
      }
      const signed = await api.post<UploadSignedUrlResponse>('/v1/uploads', requestBody)
      const { mediaId, uploadUrl } = signed.data

      const shouldPutToStorage =
        options.apiMode !== 'mock' && !uploadUrl.startsWith('mock://')

      if (shouldPutToStorage) {
        if (!fetchImpl) {
          throw new Error('Browser fetch is unavailable for photo upload.')
        }
        const putResponse = await fetchImpl(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': photo.file.type,
          },
          body: photo.file,
        })
        if (!putResponse.ok) {
          throw new Error(`Storage upload failed for "${photo.file.name}" (HTTP ${putResponse.status}).`)
        }
      }

      photo.uploadedMediaId = mediaId
      photo.uploadStatus = 'uploaded'
      photo.uploadError = null
      mediaIds.push(mediaId)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : `Failed to upload "${photo.file.name}".`
      photo.uploadStatus = 'error'
      photo.uploadError = message
      throw new Error(message)
    }
  }

  return mediaIds
}

export interface AiAnalysisDisplay {
  statusLabel: string
  detail: string
  disclaimer: 'AI-assisted suggestion — not verified'
  suggestedTaxonName: string | null
  confidenceLabel: string | null
}

export function describeAiAnalysisStatus(
  ai: AiAnalysisSummary | null | undefined,
): AiAnalysisDisplay {
  const disclaimer = 'AI-assisted suggestion — not verified' as const

  if (!ai) {
    return {
      statusLabel: 'AI Analysis unavailable',
      detail:
        'Your Observation was submitted successfully. AI Analysis is currently unavailable and never blocks submission or Reviewer validation.',
      disclaimer,
      suggestedTaxonName: null,
      confidenceLabel: null,
    }
  }

  const firstSuggestion = ai.suggestions?.[0]
  const suggestedName =
    ai.suggestedTaxonName ??
    (firstSuggestion
      ? firstSuggestion.scientificName
        ? `${firstSuggestion.commonName} (${firstSuggestion.scientificName})`
        : firstSuggestion.commonName
      : null)
  const confidenceLabel =
    ai.confidenceLabel ??
    (firstSuggestion ? `${Math.round(firstSuggestion.confidence * 100)}%` : null)

  if (ai.status === 'completed' && suggestedName) {
    return {
      statusLabel: 'AI Analysis ready',
      detail: confidenceLabel
        ? `Suggested species: ${suggestedName} (${confidenceLabel} confidence). Only visible to you and Reviewers.`
        : `Suggested species: ${suggestedName}. Only visible to you and Reviewers.`,
      disclaimer,
      suggestedTaxonName: suggestedName,
      confidenceLabel,
    }
  }

  if (ai.status === 'failed') {
    return {
      statusLabel: 'AI Analysis unavailable',
      detail:
        'Your Observation was submitted successfully. AI Analysis could not be generated right now — a human Reviewer will still verify your record.',
      disclaimer,
      suggestedTaxonName: null,
      confidenceLabel: null,
    }
  }

  return {
    statusLabel: 'AI Analysis queued',
    detail:
      'Your Observation is in the Review Queue. An unverified AI suggestion will appear for you and Reviewers if available, and never blocks review.',
    disclaimer,
    suggestedTaxonName: null,
    confidenceLabel: null,
  }
}
