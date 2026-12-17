import { describe, expect, it } from 'vitest'
import { OSM_TILE_REFERRER_POLICY, OSM_TILE_URL } from '~/utils/explore'
import { isNavLinkActive } from '~/utils/navigation'
import {
  ANONYMOUS_ATTRIBUTION,
  CC_BY_NC_LICENSE_LABEL,
  CC_BY_NC_LICENSE_URL,
  formatPublicLocationText,
  getObservationFieldNotes,
  normalizePublicObservationDetail,
  resolveBackToExploreHref,
} from '~/utils/observationDetail'

describe('observationDetail utilities', () => {
  describe('normalizePublicObservationDetail', () => {
    it('keeps only allowed public fields and strips Exact Location, AI Analysis, and contributor identifiers', () => {
      const poisonedPayload = {
        id: 'obs-sensitive-1',
        taxon: {
          id: 'tax-tarsier',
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
        attribution: '  Ana R.  ',
        license: 'CC BY-NC 4.0',
        thumbnailUrl: 'https://storage.example/signed-1.jpg',
        description: 'Observed resting in secondary forest understory.',
        habitatNotes: 'Bamboo thicket.',
        behaviorNotes: '   ',
        photoUrls: [
          'https://storage.example/signed-1.jpg',
          'https://storage.example/signed-2.jpg',
        ],
        exactLocation: { latitude: 10.746123, longitude: 124.798456 },
        locationAccuracyM: 8,
        aiAnalysis: {
          status: 'completed',
          disclaimer: 'AI-assisted suggestion — not verified',
          suggestions: [{ commonName: 'Tarsier', scientificName: null, confidence: 0.94, rationale: 'Eyes' }],
        },
        createdBy: 'user-secret-uuid-999',
        contributorId: 'contrib-secret-123',
        claimedName: 'Small primate',
        reviewReason: 'Internal reviewer note',
      }

      const normalized = normalizePublicObservationDetail(poisonedPayload as never)

      expect(normalized).toEqual({
        id: 'obs-sensitive-1',
        taxon: {
          id: 'tax-tarsier',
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
        attribution: 'Ana R.',
        license: CC_BY_NC_LICENSE_LABEL,
        thumbnailUrl: 'https://storage.example/signed-1.jpg',
        description: 'Observed resting in secondary forest understory.',
        habitatNotes: 'Bamboo thicket.',
        behaviorNotes: null,
        photoUrls: [
          'https://storage.example/signed-1.jpg',
          'https://storage.example/signed-2.jpg',
        ],
      })

      const record = normalized as unknown as Record<string, unknown>
      expect(record.exactLocation).toBeUndefined()
      expect(record.locationAccuracyM).toBeUndefined()
      expect(record.aiAnalysis).toBeUndefined()
      expect(record.createdBy).toBeUndefined()
      expect(record.contributorId).toBeUndefined()
      expect(record.claimedName).toBeUndefined()
      expect(record.reviewReason).toBeUndefined()
    })

    it('falls back to Anonymous Contributor when attribution is blank and handles null scientificName', () => {
      const normalized = normalizePublicObservationDetail({
        id: 'obs-anon-1',
        taxon: {
          id: 'tax-other',
          commonName: 'Mangrove Crab',
          scientificName: '  ',
          category: 'other',
          sensitiveByDefault: false,
        },
        observedOn: '2026-11-12',
        publicLocation: {
          latitude: 10.6782,
          longitude: 124.8018,
          isGridMasked: false,
          gridPrecisionKm: null,
        },
        isSensitive: false,
        attribution: '   ',
        license: 'CC BY-NC 4.0',
        thumbnailUrl: 'https://storage.example/fallback-thumb.jpg',
        description: null,
        habitatNotes: null,
        behaviorNotes: null,
        photoUrls: [],
      })

      expect(normalized.attribution).toBe(ANONYMOUS_ATTRIBUTION)
      expect(normalized.taxon.scientificName).toBeNull()
      expect(normalized.photoUrls).toEqual(['https://storage.example/fallback-thumb.jpg'])
      expect(CC_BY_NC_LICENSE_URL).toBe('https://creativecommons.org/licenses/by-nc/4.0/')
    })
  })

  describe('formatPublicLocationText', () => {
    it('formats Sensitive Record locations at ~5 km grid centroid precision', () => {
      expect(
        formatPublicLocationText(
          { latitude: 10.7325, longitude: 124.8075, isGridMasked: true, gridPrecisionKm: 5 },
          true,
        ),
      ).toBe('~5 km grid area · 10.73° N, 124.81° E')
    })

    it('formats non-sensitive Public Locations at 4 decimal places', () => {
      expect(
        formatPublicLocationText(
          { latitude: 10.7445, longitude: 124.7912, isGridMasked: false, gridPrecisionKm: null },
          false,
        ),
      ).toBe('10.7445° N, 124.7912° E')
    })
  })

  describe('getObservationFieldNotes', () => {
    it('returns only non-empty note entries in order', () => {
      const notes = getObservationFieldNotes({
        description: 'Perched near mangroves.',
        habitatNotes: null,
        behaviorNotes: 'Calling at dusk.',
      })

      expect(notes).toEqual([
        { label: 'Description', value: 'Perched near mangroves.' },
        { label: 'Behavior notes', value: 'Calling at dusk.' },
      ])
    })

    it('returns an empty array when no notes are present', () => {
      expect(
        getObservationFieldNotes({
          description: null,
          habitatNotes: '',
          behaviorNotes: '   ',
        }),
      ).toEqual([])
    })
  })

  describe('resolveBackToExploreHref', () => {
    it('preserves Explore query filters when coming from /explore', () => {
      expect(resolveBackToExploreHref('/explore?category=bird&date_from=2026-11-01')).toBe(
        '/explore?category=bird&date_from=2026-11-01',
      )
    })

    it('falls back to /explore for direct visits or non-explore paths', () => {
      expect(resolveBackToExploreHref(null)).toBe('/explore')
      expect(resolveBackToExploreHref('/my-observations')).toBe('/explore')
      expect(resolveBackToExploreHref('https://evil.example/explore')).toBe('/explore')
    })
  })

  describe('sidebar Explore active state and OSM tile policy', () => {
    it('marks Explore nav link active on /observations/[id] routes', () => {
      expect(
        isNavLinkActive('/observations/obs-baybay-002', { to: '/explore', label: 'Explore' }),
      ).toBe(true)
      expect(
        isNavLinkActive('/observations/obs-baybay-002', {
          to: '/my-observations',
          label: 'My Observations',
        }),
      ).toBe(false)
    })

    it('uses the canonical subdomain-free OSM tile URL with origin referrer policy', () => {
      expect(OSM_TILE_URL).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
      expect(OSM_TILE_REFERRER_POLICY).toBe('origin')
    })
  })
})
