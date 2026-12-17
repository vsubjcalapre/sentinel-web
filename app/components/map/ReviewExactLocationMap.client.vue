<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { ExactLocation, PublicLocation, TaxonCategory } from '~/types/api'
import {
  EXPLORE_LEYTE_MAX_BOUNDS,
  EXPLORE_MIN_ZOOM,
  OSM_TILE_ATTRIBUTION,
  OSM_TILE_REFERRER_POLICY,
  OSM_TILE_URL,
  SENSITIVE_GRID_STEP_DEG,
  getSensitiveGridBounds,
} from '~/utils/explore'
import { getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

const props = defineProps<{
  exactLocation: ExactLocation
  locationAccuracyM: number | null
  isSensitive: boolean
  category: TaxonCategory
  title: string
}>()

const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: L.Map | null = null
let overlayLayer: L.LayerGroup | null = null

function createExactPinIcon(category: TaxonCategory): L.DivIcon {
  const iconSvg = getWildlifeCategoryIconSvg(category)
  return L.divIcon({
    className: 'bm-review-pin-wrapper',
    html: `<span class="bm-review-pin bm-review-pin--${category}" data-category="${category}" aria-hidden="true"><span class="bm-review-pin__icon">${iconSvg}</span></span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
  })
}

function getDeterministicGridCentroid(location: ExactLocation): PublicLocation {
  const step = SENSITIVE_GRID_STEP_DEG
  return {
    latitude: Math.floor(location.latitude / step) * step + step / 2,
    longitude: Math.floor(location.longitude / step) * step + step / 2,
    isGridMasked: true,
    gridPrecisionKm: 5,
  }
}

function renderOverlay() {
  if (!mapInstance || !overlayLayer) return

  overlayLayer.clearLayers()

  const exactLatLng: [number, number] = [
    props.exactLocation.latitude,
    props.exactLocation.longitude,
  ]

  if (props.isSensitive) {
    const centroid = getDeterministicGridCentroid(props.exactLocation)
    const bounds = getSensitiveGridBounds(centroid)
    L.rectangle(bounds, {
      color: '#845410',
      weight: 2,
      dashArray: '6 4',
      fillColor: '#d49b38',
      fillOpacity: 0.2,
      interactive: false,
    }).addTo(overlayLayer)
  }

  if (typeof props.locationAccuracyM === 'number' && props.locationAccuracyM > 0) {
    L.circle(exactLatLng, {
      radius: props.locationAccuracyM,
      color: '#1f5c6e',
      weight: 1.5,
      fillColor: '#1f5c6e',
      fillOpacity: 0.14,
      interactive: false,
    }).addTo(overlayLayer)
  }

  L.marker(exactLatLng, {
    icon: createExactPinIcon(props.category),
    keyboard: false,
    interactive: false,
    title: props.title,
  }).addTo(overlayLayer)

  if (props.isSensitive) {
    const centroid = getDeterministicGridCentroid(props.exactLocation)
    const bounds = getSensitiveGridBounds(centroid)
    mapInstance.fitBounds(bounds, {
      padding: [28, 28],
      maxZoom: 12,
      animate: false,
    })
  } else {
    mapInstance.setView(exactLatLng, 14, { animate: false })
  }
}

onMounted(() => {
  if (!mapContainer.value) return

  mapInstance = L.map(mapContainer.value, {
    center: [props.exactLocation.latitude, props.exactLocation.longitude],
    zoom: props.isSensitive ? 12 : 14,
    minZoom: EXPLORE_MIN_ZOOM,
    maxBounds: EXPLORE_LEYTE_MAX_BOUNDS,
    maxBoundsViscosity: 1.0,
    scrollWheelZoom: false,
    zoomControl: false,
  })

  L.control.zoom({ position: 'bottomright' }).addTo(mapInstance)

  L.tileLayer(OSM_TILE_URL, {
    attribution: OSM_TILE_ATTRIBUTION,
    maxZoom: 18,
    referrerPolicy: OSM_TILE_REFERRER_POLICY,
  }).addTo(mapInstance)

  overlayLayer = L.layerGroup().addTo(mapInstance)
  renderOverlay()
})

watch(
  () => [
    props.exactLocation.latitude,
    props.exactLocation.longitude,
    props.locationAccuracyM,
    props.isSensitive,
    props.category,
  ],
  () => {
    renderOverlay()
  },
)

onBeforeUnmount(() => {
  mapInstance?.remove()
  mapInstance = null
  overlayLayer = null
})
</script>

<template>
  <div class="bm-review-map-shell">
    <div
      ref="mapContainer"
      class="bm-review-map-canvas"
      role="region"
      :aria-label="
        isSensitive
          ? `Exact Location map with ~5 km Public Location grid preview for ${title}`
          : `Exact Location map for ${title}`
      "
    />
    <span class="bm-review-map-badge" :class="{ 'is-sensitive': isSensitive }" aria-hidden="true">
      {{ isSensitive ? 'Exact Location + ~5 km public grid' : 'Exact Location (Reviewer view)' }}
    </span>
  </div>
</template>

<style scoped>
.bm-review-map-shell {
  position: relative;
  width: 100%;
  height: 17.5rem;
  border-radius: var(--bm-radius-lg);
  overflow: hidden;
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-subtle);
}

.bm-review-map-canvas {
  width: 100%;
  height: 100%;
  z-index: 0;
}

.bm-review-map-badge {
  position: absolute;
  top: var(--bm-space-2);
  left: var(--bm-space-2);
  z-index: 400;
  padding: 0.25rem 0.6rem;
  border-radius: var(--bm-radius-pill);
  border: 1px solid var(--bm-border-strong);
  background: rgba(255, 253, 248, 0.94);
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  letter-spacing: 0.02em;
  pointer-events: none;
}

.bm-review-map-badge.is-sensitive {
  border-color: var(--bm-status-planned-border, #d8b578);
  background: rgba(253, 243, 225, 0.96);
  color: var(--bm-status-planned);
}

:deep(.bm-review-pin-wrapper) {
  background: transparent;
  border: 0;
}

:deep(.bm-review-pin) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50% 50% 50% 0;
  transform: rotate(-45deg);
  border: 2px solid #fffdf8;
  box-shadow: 0 3px 10px rgba(23, 34, 29, 0.28);
  background: var(--bm-brand-primary);
  color: #fffdf8;
}

:deep(.bm-review-pin__icon) {
  display: inline-flex;
  width: 16px;
  height: 16px;
  transform: rotate(45deg);
}

:deep(.bm-review-pin__icon svg) {
  width: 100%;
  height: 100%;
}

:deep(.bm-review-pin--bird) {
  background: #1f5c6e;
}

:deep(.bm-review-pin--mammal) {
  background: #6c4628;
}

:deep(.bm-review-pin--reptile) {
  background: #2f5c3a;
}

:deep(.bm-review-pin--amphibian) {
  background: #2b6752;
}

:deep(.bm-review-pin--insect) {
  background: #845410;
}

:deep(.bm-review-pin--other) {
  background: #4d5852;
}
</style>
