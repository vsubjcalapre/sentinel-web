import { describe, expect, it, vi } from 'vitest'
import type { ApiUserProfile, ContributorObservation, TaxonSummary, UserProfile } from '~/types/api'
import { createApiClient, ApiClientError } from '~/utils/apiClient'
import { needsContributorConsent, toUserProfile } from '~/utils/contributorConsent'
import { MOCK_TAXA, mockApiTransport } from '~/utils/mockApi'
import {
  BAYBAY_CENTER,
  LEYTE_BOUNDS,
  MAX_PHOTO_SIZE_BYTES,
  clampToLeyteBounds,
  describeAiAnalysisStatus,
  mapGeolocationError,
  parseCoordinateInput,
  resolveEffectiveSensitivity,
  uploadObservationPhotos,
  validateCoordinates,
  validateObservationForm,
  validatePhotoFile,
  type ObservationFormDraft,
  type PendingPhotoItem,
} from '~/utils/observationSubmission'

function makeFile(name: string, type: string, sizeBytes: number): File {
  const bytes = new Uint8Array(Math.min(sizeBytes, 16))
  const file = new File([bytes], name, { type })
  Object.defineProperty(file, 'size', { value: sizeBytes })
  return file
}

function makePendingPhoto(file: File): PendingPhotoItem {
  return {
    localId: `local-${file.name}`,
    file,
    previewUrl: null,
    uploadedMediaId: null,
    uploadStatus: 'pending',
    uploadError: null,
  }
}

function makeValidDraft(overrides: Partial<ObservationFormDraft> = {}): ObservationFormDraft {
  return {
    observedOn: '2026-12-05',
    wildlifeCategory: 'bird',
    taxonId: null,
    claimedName: 'Forest Kingfisher',
    latitude: BAYBAY_CENTER.latitude,
    longitude: BAYBAY_CENTER.longitude,
    locationAccuracyM: 12,
    isSensitive: false,
    fieldNotes: 'Perched near coastal mangrove edge.',
    photos: [{ file: makeFile('kingfisher.jpg', 'image/jpeg', 250_000) }],
    ...overrides,
  }
}

describe('location modes, bounds, and geolocation helpers', () => {
  it('accepts coordinates inside Leyte without an outside-Leyte warning', () => {
    const result = validateCoordinates(BAYBAY_CENTER.latitude, BAYBAY_CENTER.longitude)
    expect(result).toEqual({ valid: true, error: null, outsideLeyte: false })
  })

  it('warns without hard-blocking when valid coordinates fall outside Leyte', () => {
    const result = validateCoordinates(14.5995, 120.9842)
    expect(result.valid).toBe(true)
    expect(result.error).toBeNull()
    expect(result.outsideLeyte).toBe(true)
  })

  it('clamps coordinates to Leyte bounds while leaving in-bounds coordinates unchanged', () => {
    expect(clampToLeyteBounds(BAYBAY_CENTER.latitude, BAYBAY_CENTER.longitude)).toEqual(
      BAYBAY_CENTER,
    )
    expect(clampToLeyteBounds(14.5995, 120.9842)).toEqual({
      latitude: LEYTE_BOUNDS.maxLat,
      longitude: LEYTE_BOUNDS.minLng,
    })
    expect(clampToLeyteBounds(8.0, 126.5)).toEqual({
      latitude: LEYTE_BOUNDS.minLat,
      longitude: LEYTE_BOUNDS.maxLng,
    })
  })

  it('rejects missing or out-of-range global coordinates', () => {
    expect(validateCoordinates(null, 124.8).valid).toBe(false)
    expect(validateCoordinates(91, 124.8).valid).toBe(false)
    expect(validateCoordinates(-91, 124.8).valid).toBe(false)
    expect(validateCoordinates(10.7, 181).valid).toBe(false)
    expect(validateCoordinates(10.7, -181).valid).toBe(false)
  })

  it('parses manual coordinate strings safely', () => {
    expect(parseCoordinateInput(' 10.6765 ')).toBe(10.6765)
    expect(parseCoordinateInput('')).toBeNull()
    expect(parseCoordinateInput('abc')).toBeNull()
  })

  it('maps browser geolocation error codes to clear messages', () => {
    expect(mapGeolocationError(1)).toContain('permission was denied')
    expect(mapGeolocationError(2)).toContain('GPS fix')
    expect(mapGeolocationError(3)).toContain('timed out')
    expect(mapGeolocationError(99)).toContain('map pin or manual coordinates')
  })
})

describe('photo and observation form validation', () => {
  it('validates allowed image types and 10 MB size ceiling', () => {
    expect(validatePhotoFile(makeFile('a.jpg', 'image/jpeg', 1024))).toBeNull()
    expect(validatePhotoFile(makeFile('b.png', 'image/png', 1024))).toBeNull()
    expect(validatePhotoFile(makeFile('c.webp', 'image/webp', 1024))).toBeNull()

    expect(validatePhotoFile(makeFile('bad.gif', 'image/gif', 1024))).toContain('not a supported')
    expect(validatePhotoFile(makeFile('empty.jpg', 'image/jpeg', 0))).toContain('empty')
    expect(
      validatePhotoFile(makeFile('huge.jpg', 'image/jpeg', MAX_PHOTO_SIZE_BYTES + 1)),
    ).toContain('10 MB')
  })

  it('validates a complete submission draft', () => {
    const result = validateObservationForm(makeValidDraft(), '2026-12-06')
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual({})
    expect(result.outsideLeyte).toBe(false)
  })

  it('rejects future observation dates, missing category, mutually exclusive species fields, and photo count bounds', () => {
    const futureResult = validateObservationForm(
      makeValidDraft({ observedOn: '2026-12-07' }),
      '2026-12-06',
    )
    expect(futureResult.valid).toBe(false)
    expect(futureResult.errors.observedOn).toContain('future')

    const noCategory = validateObservationForm(
      makeValidDraft({ wildlifeCategory: '' }),
      '2026-12-06',
    )
    expect(noCategory.errors.wildlifeCategory).toBeDefined()

    const bothSpecies = validateObservationForm(
      makeValidDraft({ taxonId: 'taxon-kingfisher', claimedName: 'Blue bird' }),
      '2026-12-06',
    )
    expect(bothSpecies.errors.identification).toContain('not both')

    const noPhotos = validateObservationForm(makeValidDraft({ photos: [] }), '2026-12-06')
    expect(noPhotos.errors.photos).toContain('at least 1 photo')

    const tooManyPhotos = validateObservationForm(
      makeValidDraft({
        photos: Array.from({ length: 6 }, (_, i) => ({
          file: makeFile(`p${i}.jpg`, 'image/jpeg', 1024),
        })),
      }),
      '2026-12-06',
    )
    expect(tooManyPhotos.errors.photos).toContain('up to 5 photos')
  })
})

describe('Sensitive Record flag and sensitiveByDefault taxon lock', () => {
  it('locks Sensitive Record ON when a sensitiveByDefault Taxon is selected', () => {
    const tarsier = MOCK_TAXA.find((t) => t.sensitiveByDefault)!
    expect(resolveEffectiveSensitivity(tarsier, false)).toEqual({
      isSensitive: true,
      lockedByTaxon: true,
    })
  })

  it('allows Contributor toggle when Taxon is not sensitive by default or no Taxon is selected', () => {
    const kingfisher = MOCK_TAXA.find((t) => !t.sensitiveByDefault)!
    expect(resolveEffectiveSensitivity(kingfisher, false)).toEqual({
      isSensitive: false,
      lockedByTaxon: false,
    })
    expect(resolveEffectiveSensitivity(kingfisher, true)).toEqual({
      isSensitive: true,
      lockedByTaxon: false,
    })
    expect(resolveEffectiveSensitivity(null, true)).toEqual({
      isSensitive: true,
      lockedByTaxon: false,
    })
  })
})

describe('two-step signed-URL photo upload and retry caching', () => {
  it('requests signed URL from POST /v1/uploads, PUTs raw file to Supabase Storage, and caches mediaIds on retry', async () => {
    const postSpy = vi.fn().mockResolvedValue({
      data: {
        mediaId: 'media-uuid-1',
        uploadUrl: 'https://storage.supabase.co/signed/observations/media-uuid-1?token=abc',
        storagePath: 'observations/media-uuid-1',
        expiresAt: '2026-12-06T07:00:00Z',
      },
      feedback: { opCode: 'UPLOAD_URL_ISSUED', message: 'Signed upload URL issued.' },
    })

    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    const photo = makePendingPhoto(makeFile('bird.webp', 'image/webp', 45_000))

    const firstIds = await uploadObservationPhotos([photo], { post: postSpy }, {
      apiMode: 'live',
      fetchImpl: fetchSpy as unknown as typeof fetch,
    })

    expect(firstIds).toEqual(['media-uuid-1'])
    expect(photo.uploadedMediaId).toBe('media-uuid-1')
    expect(photo.uploadStatus).toBe('uploaded')
    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(postSpy).toHaveBeenCalledWith('/v1/uploads', {
      fileType: 'image/webp',
      fileSize: 45_000,
    })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://storage.supabase.co/signed/observations/media-uuid-1?token=abc',
      expect.objectContaining({
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
        body: photo.file,
      }),
    )

    // Simulate retrying submission after POST /v1/observations failed: no duplicate uploads
    const secondIds = await uploadObservationPhotos([photo], { post: postSpy }, {
      apiMode: 'live',
      fetchImpl: fetchSpy as unknown as typeof fetch,
    })
    expect(secondIds).toEqual(['media-uuid-1'])
    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('surfaces storage PUT failure and marks photo uploadStatus as error', async () => {
    const postSpy = vi.fn().mockResolvedValue({
      data: {
        mediaId: 'media-uuid-2',
        uploadUrl: 'https://storage.supabase.co/signed/observations/media-uuid-2',
        storagePath: 'observations/media-uuid-2',
        expiresAt: '2026-12-06T07:00:00Z',
      },
      feedback: { opCode: 'UPLOAD_URL_ISSUED', message: 'Signed upload URL issued.' },
    })
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 403 }))
    const photo = makePendingPhoto(makeFile('bird.jpg', 'image/jpeg', 20_000))

    await expect(
      uploadObservationPhotos([photo], { post: postSpy }, {
        apiMode: 'live',
        fetchImpl: fetchSpy as unknown as typeof fetch,
      }),
    ).rejects.toThrow('HTTP 403')

    expect(photo.uploadStatus).toBe('error')
    expect(photo.uploadedMediaId).toBeNull()
  })

  it('works end-to-end against mockApiTransport for taxa, uploads, observations, and Contributor Consent', async () => {
    const client = createApiClient({
      baseUrl: 'https://api.example.test',
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-contributor',
    })

    const taxaRes = await client.get<TaxonSummary[]>('/v1/taxa')
    expect(taxaRes.data.length).toBeGreaterThan(0)

    const photo = makePendingPhoto(makeFile('tarsier.png', 'image/png', 150_000))
    const mediaIds = await uploadObservationPhotos([photo], client, { apiMode: 'mock' })
    expect(mediaIds).toHaveLength(1)

    const tarsier = taxaRes.data.find((t) => t.sensitiveByDefault)!
    const createRes = await client.post<ContributorObservation>('/v1/observations', {
      clientUuid: 'client-uuid-123',
      taxonId: tarsier.id,
      claimedName: null,
      wildlifeCategory: tarsier.category,
      observedOn: '2026-12-05',
      exactLocation: BAYBAY_CENTER,
      locationAccuracyM: 10,
      isSensitive: false,
      fieldNotes: 'Resting on low branch.',
      mediaIds,
    })

    expect(createRes.data.id).toBe('client-uuid-123')
    expect(createRes.data.isSensitive).toBe(true)
    expect(createRes.feedback.opCode).toBe('OBSERVATION_CREATED')

    // Unauthenticated upload is rejected
    const anonClient = createApiClient({
      baseUrl: 'https://api.example.test',
      mode: 'mock',
      mockTransport: mockApiTransport,
    })
    await expect(
      anonClient.post('/v1/uploads', { fileType: 'image/jpeg', fileSize: 1000 }),
    ).rejects.toThrow(ApiClientError)
  })
})

describe('Contributor Consent gating and non-blocking AI Analysis', () => {
  it('requires Contributor Consent when consentRequired is true and unlocks once recorded', async () => {
    const unconsentedUser: UserProfile = {
      displayName: 'New Contributor',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: true,
      consentNoticeVersion: null,
      consentGivenAt: null,
      licenseAcceptedAt: null,
    }
    expect(needsContributorConsent(unconsentedUser)).toBe(true)

    const client = createApiClient({
      baseUrl: 'https://api.example.test',
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-newcomer',
    })

    const noticeRes = await client.get<{ uuid: string }>('/v1/privacy-notice/current', {
      auth: false,
    })
    const consentRes = await client.post<ApiUserProfile>('/v1/me/consent', {
      privacyNoticeUuid: noticeRes.data.uuid,
      displayName: 'New Contributor',
      attributionPreference: 'anonymous',
      acceptPrivacyNotice: true,
      acceptLicense: true,
    })

    const domainProfile = toUserProfile(consentRes.data)
    expect(needsContributorConsent(domainProfile)).toBe(false)
    expect(domainProfile.attributionPreference).toBe('anonymous')
  })

  it('always labels AI Analysis as unverified and treats failures as non-blocking', () => {
    const failed = describeAiAnalysisStatus({
      status: 'failed',
      suggestedTaxonName: null,
      confidenceLabel: null,
      disclaimer: 'AI-assisted suggestion — not verified',
    })
    expect(failed.disclaimer).toBe('AI-assisted suggestion — not verified')
    expect(failed.detail).toContain('submitted successfully')

    const completed = describeAiAnalysisStatus({
      status: 'completed',
      suggestedTaxonName: 'Todiramphus chloris',
      confidenceLabel: 'High',
      disclaimer: 'AI-assisted suggestion — not verified',
    })
    expect(completed.disclaimer).toBe('AI-assisted suggestion — not verified')
    expect(completed.detail).toContain('Todiramphus chloris')

    const missing = describeAiAnalysisStatus(null)
    expect(missing.disclaimer).toBe('AI-assisted suggestion — not verified')
    expect(missing.detail).toContain('never blocks submission')
  })
})
