<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { ExactLocation } from '~/types/api'
import {
  EXPLORE_LEYTE_MAX_BOUNDS,
  EXPLORE_MIN_ZOOM,
  OSM_TILE_ATTRIBUTION,
  OSM_TILE_REFERRER_POLICY,
  OSM_TILE_URL,
} from '~/utils/explore'
import {
  BAYBAY_CENTER,
  clampToLeyteBounds,
  validateCoordinates,
} from '~/utils/observationSubmission'

const props = withDefaults(
  defineProps<{
    location: ExactLocation | null
    defaultCenter?: ExactLocation
    defaultZoom?: number
  }>(),
  {
    defaultCenter: () => ({ ...BAYBAY_CENTER }),
    defaultZoom: 12,
  },
)

const emit = defineEmits<{
  select: [location: ExactLocation]
}>()

const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: L.Map | null = null
let markerInstance: L.Marker | null = null

function getValidLocation(loc: ExactLocation | null): ExactLocation | null {
  if (!loc) return null
  return validateCoordinates(loc.latitude, loc.longitude).valid ? loc : null
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bm-map-pin-wrapper',
    html: '<span class="bm-map-pin" aria-hidden="true"></span>',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

function setOrMoveMarker(lat: number, lng: number, panToLocation = false) {
  if (!mapInstance) return

  if (!markerInstance) {
    markerInstance = L.marker([lat, lng], {
      draggable: true,
      icon: createPinIcon(),
    }).addTo(mapInstance)

    markerInstance.on('dragend', () => {
      if (!markerInstance) return
      const pos = markerInstance.getLatLng()
      const clamped = clampToLeyteBounds(pos.lat, pos.lng)
      markerInstance.setLatLng([clamped.latitude, clamped.longitude])
      emit('select', clamped)
    })
  } else {
    markerInstance.setLatLng([lat, lng])
  }

  if (panToLocation) {
    mapInstance.panTo([lat, lng], { animate: true })
  }
}

onMounted(() => {
  if (!mapContainer.value) return

  const initialValid = getValidLocation(props.location)
  const initialLat = initialValid?.latitude ?? props.defaultCenter.latitude
  const initialLng = initialValid?.longitude ?? props.defaultCenter.longitude

  mapInstance = L.map(mapContainer.value, {
    center: [initialLat, initialLng],
    zoom: Math.max(props.defaultZoom, EXPLORE_MIN_ZOOM),
    minZoom: EXPLORE_MIN_ZOOM,
    maxBounds: EXPLORE_LEYTE_MAX_BOUNDS,
    maxBoundsViscosity: 1.0,
    scrollWheelZoom: true,
  })

  L.tileLayer(OSM_TILE_URL, {
    attribution: OSM_TILE_ATTRIBUTION,
    maxZoom: 19,
    referrerPolicy: OSM_TILE_REFERRER_POLICY,
  }).addTo(mapInstance)

  if (initialValid) {
    setOrMoveMarker(initialValid.latitude, initialValid.longitude, false)
  }

  mapInstance.on('click', (event: L.LeafletMouseEvent) => {
    const clamped = clampToLeyteBounds(event.latlng.lat, event.latlng.lng)
    setOrMoveMarker(clamped.latitude, clamped.longitude, false)
    emit('select', clamped)
  })
})

watch(
  () => props.location,
  (nextLocation) => {
    if (!mapInstance) return
    const valid = getValidLocation(nextLocation)
    if (!valid) {
      if (markerInstance) {
        markerInstance.remove()
        markerInstance = null
      }
      return
    }
    setOrMoveMarker(valid.latitude, valid.longitude, true)
  },
)

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
    markerInstance = null
  }
})
</script>

<template>
  <div class="bm-map-picker">
    <div
      ref="mapContainer"
      class="bm-map-picker__canvas"
      role="application"
      aria-label="Interactive Leyte map for selecting an Observation location. Click anywhere to place a pin."
      data-testid="location-picker-map"
    />
    <p class="bm-map-picker__caption">
      Click anywhere on the map to place your Observation pin, or drag the pin to adjust. Map tiles
      are loaded from OpenStreetMap.
    </p>
  </div>
</template>

<style scoped>
.bm-map-picker {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-map-picker__canvas {
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  height: 20rem;
  overflow: hidden;
  width: 100%;
  z-index: 0;
}

.bm-map-picker__canvas:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 3px;
}

.bm-map-picker__caption {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

:deep(.bm-map-pin-wrapper) {
  background: transparent;
  border: none;
}

:deep(.bm-map-pin) {
  background-color: var(--bm-brand-primary);
  border: 3px solid var(--bm-bg-surface);
  border-radius: 9999px;
  box-shadow: var(--bm-shadow-md);
  display: block;
  height: 1.25rem;
  width: 1.25rem;
}

:deep(.bm-map-pin:active) {
  transform: scale(0.95);
}
</style>
