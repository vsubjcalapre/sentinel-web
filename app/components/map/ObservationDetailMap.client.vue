<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { PublicLocation, TaxonCategory } from '~/types/api'
import {
  EXPLORE_LEYTE_MAX_BOUNDS,
  EXPLORE_MIN_ZOOM,
  OSM_TILE_ATTRIBUTION,
  OSM_TILE_REFERRER_POLICY,
  OSM_TILE_URL,
  getSensitiveGridBounds,
} from '~/utils/explore'
import { getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

const props = defineProps<{
  location: PublicLocation
  isSensitive: boolean
  category: TaxonCategory
  commonName: string
}>()

const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: L.Map | null = null
let overlayLayer: L.LayerGroup | null = null

const isMasked = computed(() => props.isSensitive || props.location.isGridMasked)

function createStandardPinIcon(category: TaxonCategory): L.DivIcon {
  const iconSvg = getWildlifeCategoryIconSvg(category)
  return L.divIcon({
    className: 'bm-detail-pin-wrapper',
    html: `<span class="bm-detail-pin bm-detail-pin--${category}" data-category="${category}" aria-hidden="true"><span class="bm-detail-pin__icon">${iconSvg}</span></span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
  })
}

function renderOverlay() {
  if (!mapInstance || !overlayLayer) return

  overlayLayer.clearLayers()

  if (isMasked.value) {
    const bounds = getSensitiveGridBounds(props.location)
    L.rectangle(bounds, {
      color: '#845410',
      weight: 2,
      dashArray: '6 4',
      fillColor: '#d49b38',
      fillOpacity: 0.24,
      interactive: false,
    }).addTo(overlayLayer)

    mapInstance.fitBounds(bounds, {
      padding: [28, 28],
      maxZoom: 12,
      animate: false,
    })
    return
  }

  const latLng: [number, number] = [props.location.latitude, props.location.longitude]
  L.marker(latLng, {
    icon: createStandardPinIcon(props.category),
    keyboard: false,
    interactive: false,
    title: props.commonName,
  }).addTo(overlayLayer)

  mapInstance.setView(latLng, 13, { animate: false })
}

onMounted(() => {
  if (!mapContainer.value) return

  mapInstance = L.map(mapContainer.value, {
    center: [props.location.latitude, props.location.longitude],
    zoom: isMasked.value ? 12 : 13,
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
    props.location.latitude,
    props.location.longitude,
    props.location.isGridMasked,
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
  <div class="bm-detail-map-shell">
    <div
      ref="mapContainer"
      class="bm-detail-map-canvas"
      role="region"
      :aria-label="
        isMasked
          ? `Public Location map showing ~${location.gridPrecisionKm ?? 5} km grid area for Sensitive Record`
          : `Public Location map for ${commonName}`
      "
    />
    <span
      v-if="isMasked"
      class="bm-detail-map-badge"
      aria-hidden="true"
    >
      ~{{ location.gridPrecisionKm ?? 5 }} km grid
    </span>
  </div>
</template>

<style scoped>
.bm-detail-map-shell {
  position: relative;
  width: 100%;
  height: 14.5rem;
  border-radius: var(--bm-radius-lg);
  overflow: hidden;
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-subtle);
}

.bm-detail-map-canvas {
  width: 100%;
  height: 100%;
  z-index: 0;
}

.bm-detail-map-badge {
  position: absolute;
  top: var(--bm-space-2);
  left: var(--bm-space-2);
  z-index: 400;
  padding: 0.2rem 0.55rem;
  border-radius: var(--bm-radius-pill);
  border: 1px solid var(--bm-status-planned-border, #d8b578);
  background: rgba(253, 243, 225, 0.94);
  color: var(--bm-status-planned);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  letter-spacing: 0.02em;
  pointer-events: none;
}

:deep(.bm-detail-pin-wrapper) {
  background: transparent;
  border: 0;
}

:deep(.bm-detail-pin) {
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

:deep(.bm-detail-pin__icon) {
  display: inline-flex;
  width: 16px;
  height: 16px;
  transform: rotate(45deg);
}

:deep(.bm-detail-pin__icon svg) {
  width: 100%;
  height: 100%;
}

:deep(.bm-detail-pin--bird) {
  background: #1f5c6e;
}

:deep(.bm-detail-pin--mammal) {
  background: #6c4628;
}

:deep(.bm-detail-pin--reptile) {
  background: #2f5c3a;
}

:deep(.bm-detail-pin--amphibian) {
  background: #2b6752;
}

:deep(.bm-detail-pin--insect) {
  background: #845410;
}

:deep(.bm-detail-pin--other) {
  background: #4d5852;
}
</style>
