import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ExplorePage from '~/pages/explore.vue'
import { createApiClient } from '~/utils/apiClient'
import { mockApiTransport } from '~/utils/mockApi'

const mockRoute = reactive<{ query: Record<string, string> }>({
  query: {},
})

const mockRouterReplace = vi.fn(async (target: { query?: Record<string, string> }) => {
  mockRoute.query = { ...(target.query ?? {}) }
})

let activeApiClient = createApiClient({
  mode: 'mock',
  mockTransport: mockApiTransport,
})

Object.assign(globalThis, {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  definePageMeta: vi.fn(),
  useHead: vi.fn(),
  useRoute: () => mockRoute,
  useRouter: () => ({
    replace: mockRouterReplace,
  }),
  useApiClient: () => activeApiClient,
})

const NuxtLinkStub = {
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

const ClientOnlyStub = {
  template: '<div><slot /></div>',
}

const MapExploreMapStub = {
  props: ['observations', 'selectedId', 'hoveredId', 'resetSignal'],
  emits: ['select', 'hover', 'viewport-change'],
  template: `
    <div
      data-testid="explore-map-stub"
      :data-count="observations.length"
      :data-selected="selectedId ?? ''"
      :data-hovered="hoveredId ?? ''"
      :data-reset-signal="resetSignal"
    >
      <button
        type="button"
        data-testid="map-select-sensitive-btn"
        @click="$emit('select', 'obs-baybay-002')"
      >
        Select Sensitive
      </button>
      <button
        type="button"
        data-testid="map-hover-standard-btn"
        @click="$emit('hover', 'obs-baybay-001')"
      >
        Hover Standard
      </button>
      <button
        type="button"
        data-testid="map-pan-away-btn"
        @click="$emit('viewport-change', { south: 14.0, west: 120.5, north: 14.5, east: 121.5 })"
      >
        Pan Away
      </button>
      <button
        type="button"
        data-testid="map-pan-baybay-btn"
        @click="$emit('viewport-change', { south: 10.65, west: 124.75, north: 10.8, east: 124.85 })"
      >
        Pan Baybay
      </button>
    </div>
  `,
}

function mountExplorePage() {
  return mount(ExplorePage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
        ClientOnly: ClientOnlyStub,
        MapExploreMap: MapExploreMapStub,
      },
    },
  })
}

async function pickCalendarDate(
  wrapper: ReturnType<typeof mountExplorePage>,
  triggerTestId: string,
  isoDate: string,
) {
  await wrapper.get(`[data-testid="${triggerTestId}"]`).trigger('click')
  const popover = wrapper.get(`[data-testid="${triggerTestId}-popover"]`)

  // Navigate months if the target ISO date is not currently in the visible 6-week grid
  for (let guard = 0; guard < 24; guard++) {
    const cell = popover.find(`[data-date="${isoDate}"]`)
    if (cell.exists()) {
      await cell.trigger('click')
      await flushPromises()
      return
    }
    const visibleDates = popover
      .findAll('[data-date]')
      .map((el) => el.attributes('data-date') ?? '')
      .filter(Boolean)
    const firstVisible = visibleDates[0] ?? ''
    if (isoDate < firstVisible) {
      await popover.get('[data-testid="datepicker-prev-month"]').trigger('click')
    } else {
      await popover.get('[data-testid="datepicker-next-month"]').trigger('click')
    }
  }
  throw new Error(`Could not locate calendar date ${isoDate}`)
}

describe('ExplorePage (/explore)', () => {
  beforeEach(() => {
    mockRoute.query = {}
    mockRouterReplace.mockClear()
    activeApiClient = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
    })
  })

  it('loads approved observations publicly with date-only formatting, Sensitive Record indicators, and sample data badge in mock mode', async () => {
    const wrapper = mountExplorePage()
    await flushPromises()

    expect(wrapper.find('[data-testid="explore-sample-badge"]').exists()).toBe(true)

    const cards = wrapper.findAll('[data-testid="explore-list-item"]')
    expect(cards.length).toBeGreaterThanOrEqual(6)

    // Date-only formatting (never timestamps)
    const listText = wrapper.find('[data-testid="explore-list"]').text()
    expect(listText).toContain('28 Nov 2026')
    expect(listText).not.toMatch(/\d{2}:\d{2}/)

    // Sensitive Record badge & privacy
    const sensitiveCard = wrapper.find('[data-observation-id="obs-baybay-002"]')
    expect(sensitiveCard.exists()).toBe(true)
    expect(sensitiveCard.attributes('data-sensitive')).toBe('true')
    expect(sensitiveCard.text()).toContain('~5 km')
    expect(sensitiveCard.text()).toContain('Anonymous Contributor')

    // Never leaks AI Analysis or contributor IDs
    expect(listText.toLowerCase()).not.toContain('ai-assisted')

    // Map legend sits below the map with marker, privacy, cluster, and category keys
    const legend = wrapper.get('[data-testid="explore-map-legend"]')
    expect(legend.text()).toContain('Public location')
    expect(legend.text()).toContain('Sensitive Record (~5 km grid)')
    expect(legend.text()).toContain('Combined observations')
    expect(legend.text()).toContain('Birds')
    expect(legend.text()).toContain('Insects')
  })

  it('syncs Wildlife Category and date-range filters with URL query params and refetches', async () => {
    const wrapper = mountExplorePage()
    await flushPromises()

    await wrapper.get('[data-testid="filter-category-insect"]').trigger('click')
    await flushPromises()

    expect(mockRouterReplace).toHaveBeenCalledWith({
      query: { category: 'insect' },
    })
    const cards = wrapper.findAll('[data-testid="explore-list-item"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.text()).toContain('Atlas Moth')

    // Set date range via the custom calendar popover that excludes the insect record (2026-11-19)
    await pickCalendarDate(wrapper, 'filter-date-from', '2026-11-25')
    expect(mockRouterReplace).toHaveBeenLastCalledWith({
      query: { category: 'insect', date_from: '2026-11-25' },
    })
    expect(wrapper.findAll('[data-testid="explore-list-item"]')).toHaveLength(0)
  })

  it('sanitizes invalid URL query params on mount', async () => {
    mockRoute.query = { category: 'plant', date_from: 'not-a-date' }
    mountExplorePage()
    await flushPromises()

    expect(mockRouterReplace).toHaveBeenCalledWith({ query: {} })
  })

  it('blocks inverted date ranges with an inline validation error without firing an API call', async () => {
    const transportSpy = vi.fn(mockApiTransport)
    activeApiClient = createApiClient({
      mode: 'mock',
      mockTransport: transportSpy,
    })

    const wrapper = mountExplorePage()
    await flushPromises()
    const initialCalls = transportSpy.mock.calls.length

    await pickCalendarDate(wrapper, 'filter-date-from', '2026-12-05')
    await pickCalendarDate(wrapper, 'filter-date-to', '2026-11-01')

    expect(wrapper.find('[data-testid="explore-date-error"]').exists()).toBe(true)
    // Only the valid date_from change should have fetched; the inverted date_to should not
    expect(transportSpy.mock.calls.length).toBe(initialCalls + 1)
  })

  it('filters the synced list client-side when the map viewport changes and supports resetting view', async () => {
    const wrapper = mountExplorePage()
    await flushPromises()

    await wrapper.get('[data-testid="map-pan-away-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-testid="explore-list-item"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="explore-empty-viewport"]').exists()).toBe(true)

    await wrapper.get('[data-testid="explore-reset-view-btn"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="explore-map-stub"]').attributes('data-reset-signal')).toBe('1')
  })

  it('syncs hover and selection between map and list and renders a detail link for the selected Observation', async () => {
    const wrapper = mountExplorePage()
    await flushPromises()

    await wrapper.get('[data-testid="map-hover-standard-btn"]').trigger('click')
    expect(wrapper.get('[data-testid="explore-map-stub"]').attributes('data-hovered')).toBe(
      'obs-baybay-001',
    )
    expect(
      wrapper.get('[data-observation-id="obs-baybay-001"]').attributes('data-highlighted'),
    ).toBe('true')

    await wrapper.get('[data-testid="map-select-sensitive-btn"]').trigger('click')
    const summary = wrapper.get('[data-testid="explore-selected-summary"]')
    expect(summary.text()).toContain('Philippine Tarsier')
    expect(summary.text()).toContain('CC BY-NC 4.0')
    expect(summary.text()).toContain('~5 km')
    expect(summary.get('a').attributes('href')).toBe('/observations/obs-baybay-002')
  })

  it('hides the sample data badge in live mode and strips disallowed query params', async () => {
    mockRoute.query = { contributor: 'abc', q: 'tarsier', category: 'bird' }
    activeApiClient = createApiClient({
      mode: 'live',
      baseUrl: 'https://api.biomap.test',
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            data: [],
            feedback: { opCode: 'OBSERVATIONS_LISTED', message: 'Loaded.' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )) as unknown as typeof fetch,
    })

    const wrapper = mountExplorePage()
    await flushPromises()

    expect(wrapper.find('[data-testid="explore-sample-badge"]').exists()).toBe(false)
    expect(mockRouterReplace).toHaveBeenCalledWith({ query: { category: 'bird' } })
  })

  it('supports Load more pagination when a full page of 100 observations is returned', async () => {
    const pageOne = Array.from({ length: 100 }, (_, i) => ({
      id: `obs-page1-${i}`,
      taxon: {
        id: 'taxon-kingfisher',
        commonName: 'Collared Kingfisher',
        scientificName: 'Todiramphus chloris',
        category: 'bird' as const,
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
      license: 'CC BY-NC 4.0' as const,
      thumbnailUrl: null,
    }))
    const pageTwo = [
      {
        ...pageOne[0]!,
        id: 'obs-page2-0',
      },
    ]

    const transportSpy = vi.fn((req: { query: Record<string, string> }) => ({
      status: 200,
      body: {
        data: req.query.offset === '100' ? pageTwo : pageOne,
        feedback: { opCode: 'OBSERVATIONS_LISTED', message: 'Loaded.' },
      },
    }))

    activeApiClient = createApiClient({
      mode: 'mock',
      mockTransport: transportSpy,
    })

    const wrapper = mountExplorePage()
    await flushPromises()

    expect(wrapper.findAll('[data-testid="explore-list-item"]')).toHaveLength(100)
    const loadMoreBtn = wrapper.get('[data-testid="explore-load-more-btn"]')
    await loadMoreBtn.trigger('click')
    await flushPromises()

    expect(transportSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ limit: '100', offset: '100' }),
      }),
    )
    expect(wrapper.findAll('[data-testid="explore-list-item"]')).toHaveLength(101)
    expect(wrapper.find('[data-testid="explore-load-more-btn"]').exists()).toBe(false)
  })
})
