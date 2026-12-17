import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ObservationDetailPage from '~/pages/observations/[id].vue'
import { createApiClient } from '~/utils/apiClient'
import { mockApiTransport } from '~/utils/mockApi'

const mockRoute = reactive<{
  params: Record<string, string>
  query: Record<string, string>
}>({
  params: { id: 'obs-baybay-002' },
  query: {},
})

let activeApiClient = createApiClient({
  mode: 'mock',
  mockTransport: mockApiTransport,
})

Object.assign(globalThis, {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  useRoute: () => mockRoute,
  useApiClient: () => activeApiClient,
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

const ClientOnlyStub = {
  template: '<div><slot /></div>',
}

const MapObservationDetailMapStub = {
  props: ['location', 'isSensitive', 'category', 'commonName'],
  template: `
    <div
      data-testid="detail-map-stub"
      :data-sensitive="String(isSensitive)"
      :data-lat="location.latitude"
      :data-lng="location.longitude"
      :data-category="category"
    />
  `,
}

function mountDetailPage() {
  return mount(ObservationDetailPage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
        ClientOnly: ClientOnlyStub,
        MapObservationDetailMap: MapObservationDetailMapStub,
      },
    },
  })
}

describe('Observation detail page (/observations/[id])', () => {
  beforeEach(() => {
    mockRoute.params = { id: 'obs-baybay-002' }
    mockRoute.query = {}
    window.history.replaceState({}, '', '/observations/obs-baybay-002')
    activeApiClient = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
    })
  })

  it('renders an approved Sensitive Record with Reviewer-confirmed Taxon, date-only date, ~5 km Public Location, Anonymous Contributor, CC BY-NC 4.0, gallery, and field notes', async () => {
    const wrapper = mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Philippine Tarsier')
    expect(wrapper.text()).toContain('Carlito syrichta')
    expect(wrapper.text()).toContain('Mammals')
    expect(wrapper.text()).toContain('Confirmed by Reviewer')

    const dateValue = wrapper.get('[data-testid="detail-observed-date"]').text()
    expect(dateValue).toBe('28 Nov 2026')
    expect(dateValue).not.toMatch(/\d{2}:\d{2}/)

    expect(wrapper.get('[data-testid="detail-public-location"]').text()).toBe(
      '~5 km grid area · 10.73° N, 124.81° E',
    )
    const sensitiveCallout = wrapper.get('[data-testid="sensitive-record-callout"]')
    expect(sensitiveCallout.text()).toContain('Sensitive Record')
    expect(sensitiveCallout.text()).toContain('~5 km')

    const mapStub = wrapper.get('[data-testid="detail-map-stub"]')
    expect(mapStub.attributes('data-sensitive')).toBe('true')

    const attributionEl = wrapper.get('[data-testid="detail-attribution"]')
    expect(attributionEl.text()).toBe('Anonymous Contributor')
    expect(attributionEl.find('a').exists()).toBe(false)

    const licenseLink = wrapper.get('[data-testid="detail-license-link"]')
    expect(licenseLink.text()).toBe('CC BY-NC 4.0')
    expect(licenseLink.attributes('href')).toBe('https://creativecommons.org/licenses/by-nc/4.0/')
    expect(licenseLink.attributes('target')).toBe('_blank')
    expect(licenseLink.attributes('rel')).toContain('noopener')

    expect(wrapper.get('[data-testid="gallery-counter"]').text()).toBe('1 / 3')
    await wrapper.get('[data-testid="gallery-next"]').trigger('click')
    expect(wrapper.get('[data-testid="gallery-counter"]').text()).toBe('2 / 3')
    await wrapper.get('[data-testid="gallery-thumb-2"]').trigger('click')
    expect(wrapper.get('[data-testid="gallery-counter"]').text()).toBe('3 / 3')

    await wrapper.get('[data-testid="gallery-open-lightbox"]').trigger('click')
    expect(wrapper.find('[data-testid="gallery-lightbox"]').exists()).toBe(true)

    // Keyboard navigation and Escape close
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
    await flushPromises()
    expect(wrapper.get('[data-testid="gallery-counter"]').text()).toBe('2 / 3')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await flushPromises()
    expect(wrapper.get('[data-testid="gallery-counter"]').text()).toBe('3 / 3')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.find('[data-testid="gallery-lightbox"]').exists()).toBe(false)

    const notes = wrapper.get('[data-testid="detail-field-notes"]').text()
    expect(notes).toContain('Observed resting in secondary forest understory at dusk.')
    expect(notes).toContain('Habitat notes')
    expect(notes).toContain('Behavior notes')
  })

  it('renders a non-sensitive Observation with named attribution and no Sensitive Record callout', async () => {
    mockRoute.params = { id: 'obs-baybay-001' }

    const wrapper = mountDetailPage()
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Collared Kingfisher')
    expect(wrapper.get('[data-testid="detail-attribution"]').text()).toBe('Elena Santos')
    expect(wrapper.get('[data-testid="detail-attribution"]').find('a').exists()).toBe(false)
    expect(wrapper.get('[data-testid="detail-public-location"]').text()).toBe(
      '10.7445° N, 124.7912° E',
    )
    expect(wrapper.find('[data-testid="sensitive-record-callout"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="detail-map-stub"]').attributes('data-sensitive')).toBe(
      'false',
    )
  })

  it('renders graceful empty-media state and omits field notes when none are present', async () => {
    mockRoute.params = { id: 'obs-baybay-009' }

    const wrapper = mountDetailPage()
    await flushPromises()

    expect(wrapper.get('[data-testid="gallery-empty"]').text()).toContain('No photos available')
    expect(wrapper.find('[data-testid="detail-field-notes"]').exists()).toBe(false)
  })

  it('silently re-fetches once on expired signed photo error, then offers manual Reload photos', async () => {
    let callCount = 0
    const fetchMock = vi.fn(async () => {
      callCount += 1
      return new Response(
        JSON.stringify({
          data: {
            id: 'obs-signed-1',
            taxon: {
              id: 'tax-bird',
              commonName: 'Rufous Hornbill',
              scientificName: 'Buceros hydrocorax',
              category: 'bird',
              sensitiveByDefault: true,
            },
            observedOn: '2026-11-29',
            publicLocation: {
              latitude: 10.9125,
              longitude: 124.8975,
              isGridMasked: true,
              gridPrecisionKm: 5,
            },
            isSensitive: true,
            attribution: 'Elena Santos',
            license: 'CC BY-NC 4.0',
            thumbnailUrl: `https://signed.example/photo-v${callCount}.jpg`,
            description: 'Spotted in canopy.',
            habitatNotes: null,
            behaviorNotes: null,
            photoUrls: [`https://signed.example/photo-v${callCount}.jpg`],
          },
          feedback: { opCode: 'OBSERVATION_LOADED', message: 'Observation loaded.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    mockRoute.params = { id: 'obs-signed-1' }
    activeApiClient = createApiClient({
      mode: 'live',
      baseUrl: 'https://api.example.test',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const wrapper = mountDetailPage()
    await flushPromises()

    expect(callCount).toBe(1)
    expect(wrapper.get('[data-testid="gallery-main-image"]').attributes('src')).toBe(
      'https://signed.example/photo-v1.jpg',
    )

    await wrapper.get('[data-testid="gallery-main-image"]').trigger('error')
    await flushPromises()

    expect(callCount).toBe(2)
    expect(wrapper.get('[data-testid="gallery-main-image"]').attributes('src')).toBe(
      'https://signed.example/photo-v2.jpg',
    )

    await wrapper.get('[data-testid="gallery-main-image"]').trigger('error')
    await flushPromises()

    expect(wrapper.get('[data-testid="gallery-unavailable"]').text()).toContain(
      'Photo temporarily unavailable',
    )

    await wrapper.get('[data-testid="gallery-reload-btn"]').trigger('click')
    await flushPromises()

    expect(callCount).toBe(3)
    expect(wrapper.get('[data-testid="gallery-main-image"]').attributes('src')).toBe(
      'https://signed.example/photo-v3.jpg',
    )
  })

  it('never renders Exact Location, AI Analysis, or contributor ID even if present in a raw API response', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          data: {
            id: 'obs-privacy-1',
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
            attribution: 'Anonymous Contributor',
            license: 'CC BY-NC 4.0',
            thumbnailUrl: null,
            description: 'Quietly perched on bamboo.',
            habitatNotes: null,
            behaviorNotes: null,
            photoUrls: [],
            exactLocation: { latitude: 10.746912, longitude: 124.798311 },
            aiAnalysis: {
              status: 'completed',
              disclaimer: 'AI-assisted suggestion — not verified',
              suggestions: [
                {
                  commonName: 'Secret AI Guess',
                  scientificName: null,
                  confidence: 0.91,
                  rationale: 'Private AI rationale text',
                },
              ],
            },
            createdBy: 'secret-contributor-uuid-777',
            contributorId: 'secret-contrib-id-888',
          },
          feedback: { opCode: 'OBSERVATION_LOADED', message: 'Observation loaded.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    mockRoute.params = { id: 'obs-privacy-1' }
    activeApiClient = createApiClient({
      mode: 'live',
      baseUrl: 'https://api.example.test',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const wrapper = mountDetailPage()
    await flushPromises()

    const html = wrapper.html()
    expect(html).not.toContain('10.746912')
    expect(html).not.toContain('124.798311')
    expect(html).not.toContain('AI-assisted suggestion')
    expect(html).not.toContain('Secret AI Guess')
    expect(html).not.toContain('Private AI rationale text')
    expect(html).not.toContain('secret-contributor-uuid-777')
    expect(html).not.toContain('secret-contrib-id-888')
  })

  it('shows a neutral 404/not-found state for missing or unapproved Observation IDs', async () => {
    mockRoute.params = { id: 'obs-unapproved-or-missing' }

    const wrapper = mountDetailPage()
    await flushPromises()

    const notFound = wrapper.get('[data-testid="observation-not-found"]')
    expect(notFound.text()).toContain('Observation not found')
    expect(notFound.text().toLowerCase()).not.toContain('pending')
    expect(notFound.text().toLowerCase()).not.toContain('rejected')
    expect(notFound.get('a').attributes('href')).toBe('/explore')
  })

  it('shows a retryable error state on transient server errors and recovers on retry', async () => {
    let attempt = 0
    const fetchMock = vi.fn(async () => {
      attempt += 1
      if (attempt === 1) {
        return new Response(
          JSON.stringify({
            data: null,
            feedback: { opCode: 'SERVICE_UNAVAILABLE', message: 'Service temporarily unavailable.' },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify({
          data: {
            id: 'obs-retry-1',
            taxon: {
              id: 'tax-bird',
              commonName: 'Little Heron',
              scientificName: 'Butorides striata',
              category: 'bird',
              sensitiveByDefault: false,
            },
            observedOn: '2026-11-15',
            publicLocation: {
              latitude: 10.7418,
              longitude: 124.7896,
              isGridMasked: false,
              gridPrecisionKm: null,
            },
            isSensitive: false,
            attribution: 'Marco Reyes',
            license: 'CC BY-NC 4.0',
            thumbnailUrl: null,
            description: null,
            habitatNotes: null,
            behaviorNotes: null,
            photoUrls: [],
          },
          feedback: { opCode: 'OBSERVATION_LOADED', message: 'Observation loaded.' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    mockRoute.params = { id: 'obs-retry-1' }
    activeApiClient = createApiClient({
      mode: 'live',
      baseUrl: 'https://api.example.test',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const wrapper = mountDetailPage()
    await flushPromises()

    expect(wrapper.get('[data-testid="observation-error"]').text()).toContain(
      'Service temporarily unavailable.',
    )

    await wrapper.get('[data-testid="observation-retry-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Little Heron')
  })

  it('preserves Explore filter query in Back to Explore link when navigated from /explore', async () => {
    window.history.replaceState(
      { back: '/explore?category=mammal&date_from=2026-11-01' },
      '',
      '/observations/obs-baybay-002',
    )

    const wrapper = mountDetailPage()
    await flushPromises()

    expect(wrapper.get('[data-testid="back-to-explore"]').attributes('href')).toBe(
      '/explore?category=mammal&date_from=2026-11-01',
    )
  })
})
