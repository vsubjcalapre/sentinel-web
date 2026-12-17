import type { PublicLocation, PublicObservation, TaxonCategory } from '~/types/api'
import { LEYTE_BOUNDS } from '~/utils/observationSubmission'

export interface ExploreFilters {
  category: TaxonCategory | ''
  dateFrom: string
  dateTo: string
}

export interface ExploreCategoryChip {
  value: TaxonCategory | ''
  label: string
}

export interface ViewportBounds {
  south: number
  west: number
  north: number
  east: number
}

export type LatLngBoundsTuple = [[number, number], [number, number]]

export const EXPLORE_DEFAULT_CENTER = {
  latitude: 10.74,
  longitude: 124.8,
} as const

export const EXPLORE_DEFAULT_ZOOM = 10

export const EXPLORE_MIN_ZOOM = 9

export const EXPLORE_LEYTE_MAX_BOUNDS: LatLngBoundsTuple = [
  [LEYTE_BOUNDS.minLat, LEYTE_BOUNDS.minLng],
  [LEYTE_BOUNDS.maxLat, LEYTE_BOUNDS.maxLng],
]

export const EXPLORE_PAGE_SIZE = 100

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const OSM_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
export const OSM_TILE_REFERRER_POLICY = 'origin' as const

/** Deterministic ~5 km grid cell size from v1.0.0.sql (`snap_to_grid_5km`). */
export const SENSITIVE_GRID_STEP_DEG = 0.045

export const EXPLORE_CATEGORY_CHIPS: readonly ExploreCategoryChip[] = [
  { value: '', label: 'All' },
  { value: 'bird', label: 'Birds' },
  { value: 'mammal', label: 'Mammals' },
  { value: 'reptile', label: 'Reptiles' },
  { value: 'amphibian', label: 'Amphibians' },
  { value: 'insect', label: 'Insects' },
  { value: 'other', label: 'Other' },
] as const

const CATEGORY_ENTRIES = EXPLORE_CATEGORY_CHIPS.filter(
  (chip): chip is { value: TaxonCategory; label: string } => chip.value !== '',
)

const VALID_CATEGORIES = new Set<TaxonCategory>(CATEGORY_ENTRIES.map((chip) => chip.value))

const CATEGORY_LABELS: Record<TaxonCategory, string> = Object.fromEntries(
  CATEGORY_ENTRIES.map((chip) => [chip.value, chip.label]),
) as Record<TaxonCategory, string>

const ALLOWED_QUERY_KEYS = new Set(['category', 'date_from', 'date_to'])

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function getCategoryLabel(category: TaxonCategory): string {
  return CATEGORY_LABELS[category] ?? 'Other'
}

export function isValidWildlifeCategory(value: string): value is TaxonCategory {
  return VALID_CATEGORIES.has(value as TaxonCategory)
}

export function isSensitiveObservation(observation: PublicObservation): boolean {
  return observation.isSensitive || observation.publicLocation.isGridMasked
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value)
  if (!match) return false
  const year = Number.parseInt(match[1]!, 10)
  const month = Number.parseInt(match[2]!, 10)
  const day = Number.parseInt(match[3]!, 10)
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const candidate = new Date(Date.UTC(year, month - 1, day))
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  )
}

function readSingleQueryParam(
  query: Record<string, unknown>,
  key: string,
): string | null {
  const raw = query[key]
  if (typeof raw === 'string') return raw.trim()
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim()
  return null
}

export function parseExploreFiltersFromQuery(
  query: Record<string, unknown>,
): { filters: ExploreFilters; hadInvalidParams: boolean } {
  let hadInvalidParams = Object.keys(query).some((key) => !ALLOWED_QUERY_KEYS.has(key))

  let category: TaxonCategory | '' = ''
  const rawCategory = readSingleQueryParam(query, 'category')
  if (rawCategory) {
    if (isValidWildlifeCategory(rawCategory)) {
      category = rawCategory
    } else {
      hadInvalidParams = true
    }
  }

  let dateFrom = ''
  const rawDateFrom = readSingleQueryParam(query, 'date_from')
  if (rawDateFrom) {
    if (isValidIsoDate(rawDateFrom)) {
      dateFrom = rawDateFrom
    } else {
      hadInvalidParams = true
    }
  }

  let dateTo = ''
  const rawDateTo = readSingleQueryParam(query, 'date_to')
  if (rawDateTo) {
    if (isValidIsoDate(rawDateTo)) {
      dateTo = rawDateTo
    } else {
      hadInvalidParams = true
    }
  }

  return {
    filters: { category, dateFrom, dateTo },
    hadInvalidParams,
  }
}

export function serializeExploreFiltersToQuery(
  filters: ExploreFilters,
): Record<string, string> {
  const query: Record<string, string> = {}
  if (filters.category && isValidWildlifeCategory(filters.category)) {
    query.category = filters.category
  }
  if (filters.dateFrom && isValidIsoDate(filters.dateFrom)) {
    query.date_from = filters.dateFrom
  }
  if (filters.dateTo && isValidIsoDate(filters.dateTo)) {
    query.date_to = filters.dateTo
  }
  return query
}

export function validateExploreDateRange(dateFrom: string, dateTo: string): string | null {
  if (!dateFrom || !dateTo) return null
  if (!isValidIsoDate(dateFrom) || !isValidIsoDate(dateTo)) {
    return 'Enter valid dates in YYYY-MM-DD format.'
  }
  if (dateFrom > dateTo) {
    return 'Start date must be on or before end date.'
  }
  return null
}

export function buildExploreApiQuery(
  filters: ExploreFilters,
  options: { limit?: number; offset?: number } = {},
): Record<string, string | number> {
  return {
    ...serializeExploreFiltersToQuery(filters),
    limit: options.limit ?? EXPLORE_PAGE_SIZE,
    offset: options.offset ?? 0,
  }
}

/**
 * Formats an Observation date at date-only precision (never timestamps) without
 * local-timezone day shifting.
 */
export function formatObservationDate(isoDate: string): string {
  const datePart = isoDate.trim().slice(0, 10)
  const match = ISO_DATE_RE.exec(datePart)
  if (!match) return datePart
  const year = Number.parseInt(match[1]!, 10)
  const monthIndex = Number.parseInt(match[2]!, 10) - 1
  const day = Number.parseInt(match[3]!, 10)
  const monthLabel = SHORT_MONTHS[monthIndex]
  if (!monthLabel) return datePart
  return `${day} ${monthLabel} ${year}`
}

export function getSensitiveGridBounds(location: PublicLocation): LatLngBoundsTuple {
  const half = SENSITIVE_GRID_STEP_DEG / 2
  return [
    [location.latitude - half, location.longitude - half],
    [location.latitude + half, location.longitude + half],
  ]
}

export function isObservationInViewport(
  observation: PublicObservation,
  viewport: ViewportBounds | null,
): boolean {
  if (!viewport) return true

  const { publicLocation } = observation
  if (isSensitiveObservation(observation)) {
    const [[cellSouth, cellWest], [cellNorth, cellEast]] = getSensitiveGridBounds(publicLocation)
    return (
      cellNorth >= viewport.south &&
      cellSouth <= viewport.north &&
      cellEast >= viewport.west &&
      cellWest <= viewport.east
    )
  }

  return (
    publicLocation.latitude >= viewport.south &&
    publicLocation.latitude <= viewport.north &&
    publicLocation.longitude >= viewport.west &&
    publicLocation.longitude <= viewport.east
  )
}
