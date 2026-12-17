import type { PublicLocation, PublicObservationDetail, TaxonSummary } from '~/types/api'

export const ANONYMOUS_ATTRIBUTION = 'Anonymous Contributor'
export const CC_BY_NC_LICENSE_LABEL = 'CC BY-NC 4.0' as const
export const CC_BY_NC_LICENSE_URL = 'https://creativecommons.org/licenses/by-nc/4.0/'
export const DEFAULT_GRID_PRECISION_KM = 5

export interface ObservationFieldNoteEntry {
  label: string
  value: string
}

function normalizeOptionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizePhotoUrls(photoUrls: unknown, thumbnailUrl: string | null): string[] {
  const cleaned: string[] = []
  if (Array.isArray(photoUrls)) {
    for (const item of photoUrls) {
      if (typeof item === 'string') {
        const trimmed = item.trim()
        if (trimmed.length > 0) {
          cleaned.push(trimmed)
        }
      }
    }
  }
  if (cleaned.length === 0 && thumbnailUrl) {
    cleaned.push(thumbnailUrl)
  }
  return cleaned
}

function normalizeTaxon(taxon: TaxonSummary): TaxonSummary {
  return {
    id: String(taxon.id),
    commonName: String(taxon.commonName),
    scientificName: normalizeOptionalText(taxon.scientificName),
    category: taxon.category,
    sensitiveByDefault: Boolean(taxon.sensitiveByDefault),
  }
}

function normalizePublicLocation(location: PublicLocation, isSensitive: boolean): PublicLocation {
  const isGridMasked = Boolean(location.isGridMasked || isSensitive)
  const rawPrecision = location.gridPrecisionKm
  const gridPrecisionKm =
    isGridMasked
      ? typeof rawPrecision === 'number' && Number.isFinite(rawPrecision) && rawPrecision > 0
        ? rawPrecision
        : DEFAULT_GRID_PRECISION_KM
      : null

  return {
    latitude: Number(location.latitude),
    longitude: Number(location.longitude),
    isGridMasked,
    gridPrecisionKm,
  }
}

/**
 * Defense-in-depth allow-list projector for `GET /v1/observations/{id}`.
 * Explicitly copies only approved public fields so non-public keys
 * (Exact Location, AI Analysis, contributor IDs, review notes) are never retained.
 */
export function normalizePublicObservationDetail(
  raw: PublicObservationDetail,
): PublicObservationDetail {
  const isSensitive = Boolean(raw.isSensitive || raw.publicLocation?.isGridMasked)
  const thumbnailUrl = normalizeOptionalText(raw.thumbnailUrl)
  const photoUrls = normalizePhotoUrls(raw.photoUrls, thumbnailUrl)
  const attribution = normalizeOptionalText(raw.attribution) ?? ANONYMOUS_ATTRIBUTION

  return {
    id: String(raw.id),
    taxon: normalizeTaxon(raw.taxon),
    observedOn: String(raw.observedOn),
    publicLocation: normalizePublicLocation(raw.publicLocation, isSensitive),
    isSensitive,
    attribution,
    license: CC_BY_NC_LICENSE_LABEL,
    thumbnailUrl: thumbnailUrl ?? photoUrls[0] ?? null,
    description: normalizeOptionalText(raw.description),
    habitatNotes: normalizeOptionalText(raw.habitatNotes),
    behaviorNotes: normalizeOptionalText(raw.behaviorNotes),
    photoUrls,
  }
}

function formatHemisphereCoordinate(
  value: number,
  positiveHemisphere: 'N' | 'E',
  negativeHemisphere: 'S' | 'W',
  decimals: number,
): string {
  const hemisphere = value >= 0 ? positiveHemisphere : negativeHemisphere
  return `${Math.abs(value).toFixed(decimals)}° ${hemisphere}`
}

export function formatPublicLocationText(
  location: PublicLocation,
  isSensitive: boolean,
): string {
  const masked = Boolean(isSensitive || location.isGridMasked)
  const decimals = masked ? 2 : 4
  const latText = formatHemisphereCoordinate(location.latitude, 'N', 'S', decimals)
  const lngText = formatHemisphereCoordinate(location.longitude, 'E', 'W', decimals)

  if (masked) {
    const precision = location.gridPrecisionKm ?? DEFAULT_GRID_PRECISION_KM
    return `~${precision} km grid area · ${latText}, ${lngText}`
  }

  return `${latText}, ${lngText}`
}

export function getObservationFieldNotes(
  detail: Pick<PublicObservationDetail, 'description' | 'habitatNotes' | 'behaviorNotes'>,
): ObservationFieldNoteEntry[] {
  const entries: ObservationFieldNoteEntry[] = []
  const description = normalizeOptionalText(detail.description)
  const habitatNotes = normalizeOptionalText(detail.habitatNotes)
  const behaviorNotes = normalizeOptionalText(detail.behaviorNotes)

  if (description) {
    entries.push({ label: 'Description', value: description })
  }
  if (habitatNotes) {
    entries.push({ label: 'Habitat notes', value: habitatNotes })
  }
  if (behaviorNotes) {
    entries.push({ label: 'Behavior notes', value: behaviorNotes })
  }

  return entries
}

export function resolveBackToExploreHref(backPath: unknown): string {
  if (typeof backPath !== 'string') return '/explore'
  const trimmed = backPath.trim()
  if (!trimmed.startsWith('/explore')) return '/explore'
  if (trimmed.startsWith('//') || /[\r\n]/.test(trimmed)) return '/explore'
  const nextChar = trimmed.charAt('/explore'.length)
  if (nextChar !== '' && nextChar !== '?' && nextChar !== '#') return '/explore'
  return trimmed
}
