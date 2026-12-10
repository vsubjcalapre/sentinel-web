import { describe, expect, it } from 'vitest'
import type { PublicObservation } from '~/types/api'
import {
  EXPLORE_CATEGORY_CHIPS,
  EXPLORE_DEFAULT_CENTER,
  EXPLORE_DEFAULT_ZOOM,
  EXPLORE_LEYTE_MAX_BOUNDS,
  EXPLORE_MIN_ZOOM,
  EXPLORE_PAGE_SIZE,
  SENSITIVE_GRID_STEP_DEG,
  buildExploreApiQuery,
  formatObservationDate,
  getSensitiveGridBounds,
  isObservationInViewport,
  parseExploreFiltersFromQuery,
  serializeExploreFiltersToQuery,
  validateExploreDateRange,
} from '~/utils/explore'
import { EXPLORE_CLUSTER_ICON_SVG, getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

const standardObs: PublicObservation = {
  id: 'obs-standard-1',
  taxon: {
    id: 'taxon-kingfisher',
    commonName: 'Collared Kingfisher',
    scientificName: 'Todiramphus chloris',
    category: 'bird',
    sensitiveByDefault: false,
  },
  observedOn: '2026-11-18',
  publicLocation: {
    latitude: 10.7445,
    longitude: 124.7912,
    isGridMasked: false,
    gridPrecisionKm: null,
  },
  isSensitive: false,
  attribution: 'Elena Santos',
  license: 'CC BY-NC 4.0',
  thumbnailUrl: null,
}

const sensitiveObs: PublicObservation = {
  id: 'obs-sensitive-1',
  taxon: {
    id: 'taxon-tarsier',
    commonName: 'Philippine Tarsier',
    scientificName: 'Carlito syrichta',
    category: 'mammal',
    sensitiveByDefault: true,
  },
  observedOn: '2026-11-28',
  publicLocation: {
    latitude: 10.7325,
    longitude: 124.8075,
    isGridMasked: true,
    gridPrecisionKm: 5,
  },
  isSensitive: true,
  attribution: 'Anonymous Contributor',
  license: 'CC BY-NC 4.0',
  thumbnailUrl: null,
}

describe('explore filter query parsing & serialization', () => {
  it('exposes All plus all six Wildlife Categories matching v1.0.0.sql', () => {
    expect(EXPLORE_CATEGORY_CHIPS.map((c) => c.value)).toEqual([
      '',
      'bird',
      'mammal',
      'reptile',
      'amphibian',
      'insect',
      'other',
    ])
  })

  it('parses valid category and ISO date params from URL query', () => {
    const result = parseExploreFiltersFromQuery({
      category: 'insect',
      date_from: '2026-11-01',
      date_to: '2026-11-30',
    })

    expect(result.hadInvalidParams).toBe(false)
    expect(result.filters).toEqual({
      category: 'insect',
      dateFrom: '2026-11-01',
      dateTo: '2026-11-30',
    })
  })

  it('sanitizes invalid category, malformed dates, and disallowed query keys', () => {
    const result = parseExploreFiltersFromQuery({
      category: 'plant',
      date_from: '2026-02-31',
      date_to: 'not-a-date',
      contributor: 'user-123',
      q: 'hornbill',
    })

    expect(result.hadInvalidParams).toBe(true)
    expect(result.filters).toEqual({
      category: '',
      dateFrom: '',
      dateTo: '',
    })
  })

  it('serializes active filters to clean URL query params omitting empty values', () => {
    expect(
      serializeExploreFiltersToQuery({
        category: '',
        dateFrom: '',
        dateTo: '',
      }),
    ).toEqual({})

    expect(
      serializeExploreFiltersToQuery({
        category: 'bird',
        dateFrom: '2026-11-01',
        dateTo: '',
      }),
    ).toEqual({
      category: 'bird',
      date_from: '2026-11-01',
    })
  })

  it('validates inverted date ranges client-side', () => {
    expect(validateExploreDateRange('2026-11-01', '2026-11-30')).toBeNull()
    expect(validateExploreDateRange('2026-11-15', '2026-11-15')).toBeNull()
    expect(validateExploreDateRange('', '2026-11-15')).toBeNull()
    expect(validateExploreDateRange('2026-12-01', '2026-11-01')).toMatch(/start date|before|after/i)
  })

  it('builds GET /v1/observations query with limit and offset', () => {
    expect(
      buildExploreApiQuery(
        { category: 'mammal', dateFrom: '2026-11-01', dateTo: '2026-11-30' },
        { offset: 100 },
      ),
    ).toEqual({
      category: 'mammal',
      date_from: '2026-11-01',
      date_to: '2026-11-30',
      limit: EXPLORE_PAGE_SIZE,
      offset: 100,
    })
  })
})

describe('date-only formatting', () => {
  it('formats YYYY-MM-DD at date-only precision without timezone shift', () => {
    expect(formatObservationDate('2026-11-29')).toBe('29 Nov 2026')
    expect(formatObservationDate('2026-01-01')).toBe('1 Jan 2026')
  })

  it('never displays time components even if an ISO timestamp string is passed', () => {
    const formatted = formatObservationDate('2026-11-29T23:59:59Z')
    expect(formatted).toBe('29 Nov 2026')
    expect(formatted).not.toMatch(/\d{2}:\d{2}/)
  })
})

describe('Sensitive Record ~5 km grid bounds & viewport filtering', () => {
  it('computes the exact 0.045-degree grid cell bounds centered on the centroid', () => {
    const bounds = getSensitiveGridBounds(sensitiveObs.publicLocation)
    const half = SENSITIVE_GRID_STEP_DEG / 2

    expect(bounds[0][0]).toBeCloseTo(10.7325 - half, 6)
    expect(bounds[0][1]).toBeCloseTo(124.8075 - half, 6)
    expect(bounds[1][0]).toBeCloseTo(10.7325 + half, 6)
    expect(bounds[1][1]).toBeCloseTo(124.8075 + half, 6)
  })

  it('filters standard observations by point containment and sensitive records by grid intersection', () => {
    const baybayViewport = {
      south: 10.7,
      west: 124.75,
      north: 10.76,
      east: 124.82,
    }
    const ormocViewport = {
      south: 10.95,
      west: 124.55,
      north: 11.05,
      east: 124.68,
    }

    expect(isObservationInViewport(standardObs, baybayViewport)).toBe(true)
    expect(isObservationInViewport(sensitiveObs, baybayViewport)).toBe(true)
    expect(isObservationInViewport(standardObs, ormocViewport)).toBe(false)
    expect(isObservationInViewport(sensitiveObs, ormocViewport)).toBe(false)

    // Viewport touches the southern edge of the ~5 km grid cell even though the centroid is slightly north
    const edgeViewport = {
      south: 10.69,
      west: 124.78,
      north: 10.72,
      east: 124.82,
    }
    expect(isObservationInViewport(sensitiveObs, edgeViewport)).toBe(true)
  })

  it('constrains the Explore map to Leyte bounds and prevents zooming out past Leyte', () => {
    const [[south, west], [north, east]] = EXPLORE_LEYTE_MAX_BOUNDS
    expect(south).toBe(9.8)
    expect(west).toBe(124.2)
    expect(north).toBe(11.6)
    expect(east).toBe(125.4)
    expect(EXPLORE_MIN_ZOOM).toBeGreaterThanOrEqual(9)
    expect(EXPLORE_DEFAULT_ZOOM).toBeGreaterThanOrEqual(EXPLORE_MIN_ZOOM)
    expect(EXPLORE_DEFAULT_CENTER.latitude).toBeGreaterThanOrEqual(south)
    expect(EXPLORE_DEFAULT_CENTER.latitude).toBeLessThanOrEqual(north)
    expect(EXPLORE_DEFAULT_CENTER.longitude).toBeGreaterThanOrEqual(west)
    expect(EXPLORE_DEFAULT_CENTER.longitude).toBeLessThanOrEqual(east)
  })

  it('provides a distinct self-hosted SVG icon asset for every Wildlife Category', () => {
    const categories = ['bird', 'mammal', 'reptile', 'amphibian', 'insect', 'other'] as const
    const svgs = categories.map((category) => getWildlifeCategoryIconSvg(category))

    for (const svg of svgs) {
      expect(svg).toContain('<svg')
      expect(svg).toContain('</svg>')
      expect(svg).not.toContain('http://')
      expect(svg).not.toContain('https://')
    }
    expect(new Set(svgs).size).toBe(categories.length)
    expect(EXPLORE_CLUSTER_ICON_SVG).toContain('<svg')
    expect(EXPLORE_CLUSTER_ICON_SVG).toContain('</svg>')
    expect(EXPLORE_CLUSTER_ICON_SVG).not.toContain('http://')
    expect(EXPLORE_CLUSTER_ICON_SVG).not.toContain('https://')
  })
})
