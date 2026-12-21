import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EXPLORE_LEYTE_MAX_BOUNDS, EXPLORE_MIN_ZOOM } from '~/utils/explore'
import { BAYBAY_CENTER, LEYTE_BOUNDS } from '~/utils/observationSubmission'

type EventHandler = (...args: unknown[]) => void

const { mapHandlers, markerHandlers, mockMarker, mockLeaflet, setMarkerLatLng } = vi.hoisted(() => {
  const mapHandlers = new Map<string, EventHandler>()
  const markerHandlers = new Map<string, EventHandler>()
  let markerLatLng = { lat: 10.6765, lng: 124.8006 }

  const mockMarker = {
    addTo: vi.fn().mockReturnThis(),
    on: vi.fn((event: string, handler: EventHandler) => {
      markerHandlers.set(event, handler)
      return mockMarker
    }),
    getLatLng: vi.fn(() => markerLatLng),
    setLatLng: vi.fn((coords: [number, number]) => {
      markerLatLng = { lat: coords[0], lng: coords[1] }
      return mockMarker
    }),
    remove: vi.fn(),
  }

  const mockTileLayer = {
    addTo: vi.fn().mockReturnThis(),
  }

  const mockMap = {
    on: vi.fn((event: string, handler: EventHandler) => {
      mapHandlers.set(event, handler)
      return mockMap
    }),
    panTo: vi.fn(),
    remove: vi.fn(),
  }

  const mockLeaflet = {
    map: vi.fn(() => mockMap),
    tileLayer: vi.fn(() => mockTileLayer),
    marker: vi.fn((coords: [number, number]) => {
      markerLatLng = { lat: coords[0], lng: coords[1] }
      return mockMarker
    }),
    divIcon: vi.fn((opts: unknown) => opts),
  }

  const setMarkerLatLng = (lat: number, lng: number) => {
    markerLatLng = { lat, lng }
  }

  return { mapHandlers, markerHandlers, mockMarker, mockLeaflet, setMarkerLatLng }
})

vi.mock('leaflet', () => ({
  default: mockLeaflet,
}))

vi.mock('leaflet/dist/leaflet.css', () => ({}))

Object.assign(globalThis, {
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
})

import LocationPickerMap from '~/components/map/LocationPickerMap.client.vue'

describe('LocationPickerMap', () => {
  beforeEach(() => {
    mapHandlers.clear()
    markerHandlers.clear()
    setMarkerLatLng(BAYBAY_CENTER.latitude, BAYBAY_CENTER.longitude)
    vi.clearAllMocks()
  })

  it('restricts the Leaflet map to Leyte bounds and minimum zoom', () => {
    const wrapper = mount(LocationPickerMap, {
      props: {
        location: null,
      },
    })

    expect(mockLeaflet.map).toHaveBeenCalledTimes(1)
    const [, options] = mockLeaflet.map.mock.calls[0]!
    expect(options).toMatchObject({
      center: [BAYBAY_CENTER.latitude, BAYBAY_CENTER.longitude],
      zoom: 12,
      minZoom: EXPLORE_MIN_ZOOM,
      maxBounds: EXPLORE_LEYTE_MAX_BOUNDS,
      maxBoundsViscosity: 1.0,
    })

    wrapper.unmount()
  })

  it('clamps clicks and marker drags outside Leyte back inside Leyte bounds', () => {
    const wrapper = mount(LocationPickerMap, {
      props: {
        location: null,
      },
    })

    const clickHandler = mapHandlers.get('click')
    expect(clickHandler).toBeDefined()

    // Click north-west of Leyte -> clamped to maxLat / minLng
    clickHandler!({ latlng: { lat: 14.5995, lng: 120.9842 } })

    expect(wrapper.emitted('select')?.[0]).toEqual([
      { latitude: LEYTE_BOUNDS.maxLat, longitude: LEYTE_BOUNDS.minLng },
    ])

    // Drag marker south-east of Leyte -> clamped to minLat / maxLng and snapped back
    const dragendHandler = markerHandlers.get('dragend')
    expect(dragendHandler).toBeDefined()
    setMarkerLatLng(8.5, 127.0)
    dragendHandler!()

    expect(mockMarker.setLatLng).toHaveBeenLastCalledWith([
      LEYTE_BOUNDS.minLat,
      LEYTE_BOUNDS.maxLng,
    ])
    expect(wrapper.emitted('select')?.[1]).toEqual([
      { latitude: LEYTE_BOUNDS.minLat, longitude: LEYTE_BOUNDS.maxLng },
    ])

    wrapper.unmount()
  })
})
