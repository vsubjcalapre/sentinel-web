<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import type { PublicObservation, TaxonCategory } from '~/types/api'
import {
  EXPLORE_DEFAULT_CENTER,
  EXPLORE_DEFAULT_ZOOM,
  EXPLORE_LEYTE_MAX_BOUNDS,
  EXPLORE_MIN_ZOOM,
  getSensitiveGridBounds,
  isSensitiveObservation,
  type ViewportBounds,
} from '~/utils/explore'
import { EXPLORE_CLUSTER_ICON_SVG, getWildlifeCategoryIconSvg } from '~/utils/wildlifeIcons'

const props = withDefaults(
  defineProps<{
    observations: readonly PublicObservation[]
    selectedId: string | null
    hoveredId: string | null
    resetSignal?: number
  }>(),
  {
    resetSignal: 0,
  },
)

const emit = defineEmits<{
  select: [id: string]
  hover: [id: string | null]
  'viewport-change': [bounds: ViewportBounds]
}>()

const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: L.Map | null = null
let clusterGroup: L.FeatureGroup | null = null
let sensitiveGridLayer: L.LayerGroup | null = null

const markerById = new Map<string, L.Marker>()
const gridRectById = new Map<string, L.Rectangle>()
const observationById = new Map<string, PublicObservation>()

function createStandardPinIcon(category: TaxonCategory, isHighlighted: boolean): L.DivIcon {
  const activeClass = isHighlighted ? ' bm-explore-pin--active' : ''
  const iconSvg = getWildlifeCategoryIconSvg(category)
  return L.divIcon({
    className: 'bm-explore-pin-wrapper',
    html: `<span class="bm-explore-pin bm-explore-pin--${category}${activeClass}" data-category="${category}" aria-hidden="true"><span class="bm-explore-pin__icon">${iconSvg}</span></span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
  })
}

function bindLayerInteraction(layer: L.Evented, id: string) {
  layer.on('mouseover', () => emit('hover', id))
  layer.on('mouseout', () => {
    if (props.hoveredId === id) emit('hover', null)
  })
  layer.on('click', () => emit('select', id))
}

function createSensitiveCellAnchorIcon(category: TaxonCategory, isHighlighted: boolean): L.DivIcon {
  const activeClass = isHighlighted ? ' bm-explore-sensitive-tag--active' : ''
  const iconSvg = getWildlifeCategoryIconSvg(category)
  return L.divIcon({
    className: 'bm-explore-pin-wrapper',
    html: `<span class="bm-explore-sensitive-tag${activeClass}" data-category="${category}" aria-hidden="true"><span class="bm-explore-sensitive-tag__icon">${iconSvg}</span><span>~5 km</span></span>`,
    iconSize: [72, 24],
    iconAnchor: [36, 12],
  })
}

function createClusterIcon(count: number): L.DivIcon {
  const sizeClass = count >= 10 ? ' bm-explore-cluster--lg' : ''
  return L.divIcon({
    className: 'bm-explore-cluster-wrapper',
    html: `<span class="bm-explore-cluster${sizeClass}" aria-label="${count} combined approved observations"><span class="bm-explore-cluster__icon">${EXPLORE_CLUSTER_ICON_SVG}</span><span class="bm-explore-cluster__count">${count}</span></span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  })
}

function getSensitiveRectStyle(isHighlighted: boolean): L.PathOptions {
  return {
    color: '#845410',
    weight: isHighlighted ? 2.5 : 1.75,
    dashArray: '6 4',
    fillColor: '#d49b38',
    fillOpacity: isHighlighted ? 0.34 : 0.2,
    interactive: true,
  }
}

function emitCurrentViewport() {
  if (!mapInstance) return
  const b = mapInstance.getBounds()
  emit('viewport-change', {
    south: b.getSouth(),
    west: b.getWest(),
    north: b.getNorth(),
    east: b.getEast(),
  })
}

function syncSensitiveGridRectangles() {
  if (!mapInstance || !sensitiveGridLayer || !clusterGroup) return

  sensitiveGridLayer.clearLayers()
  gridRectById.clear()

  const mcg = clusterGroup as unknown as {
    getVisibleParent?: (layer: L.Layer) => L.Layer | null
  }

  for (const [id, obs] of observationById.entries()) {
    if (!isSensitiveObservation(obs)) continue
    const marker = markerById.get(id)
    if (!marker) continue

    // Only draw the ~5 km dashed grid cell when the Sensitive Record is unclustered (or selected).
    const visibleParent = mcg.getVisibleParent?.(marker)
    const isUnclustered = visibleParent === marker
    const isHighlighted = props.selectedId === id || props.hoveredId === id
    if (!isUnclustered && !isHighlighted) continue

    const rect = L.rectangle(
      getSensitiveGridBounds(obs.publicLocation),
      getSensitiveRectStyle(isHighlighted),
    )

    bindLayerInteraction(rect, id)

    rect.addTo(sensitiveGridLayer)
    gridRectById.set(id, rect)
  }
}

function updateMarkerVisualState() {
  for (const [id, obs] of observationById.entries()) {
    const marker = markerById.get(id)
    if (!marker) continue
    const isHighlighted = props.selectedId === id || props.hoveredId === id
    marker.setIcon(
      isSensitiveObservation(obs)
        ? createSensitiveCellAnchorIcon(obs.taxon.category, isHighlighted)
        : createStandardPinIcon(obs.taxon.category, isHighlighted),
    )
    marker.setZIndexOffset(isHighlighted ? 500 : 0)

    const rect = gridRectById.get(id)
    if (rect) {
      rect.setStyle(getSensitiveRectStyle(isHighlighted))
    }
  }
}

function rebuildMarkers() {
  if (!clusterGroup) return

  clusterGroup.clearLayers()
  markerById.clear()
  observationById.clear()

  for (const obs of props.observations) {
    observationById.set(obs.id, obs)
    const isHighlighted = props.selectedId === obs.id || props.hoveredId === obs.id
    const sensitive = isSensitiveObservation(obs)

    const marker = L.marker([obs.publicLocation.latitude, obs.publicLocation.longitude], {
      icon: sensitive
        ? createSensitiveCellAnchorIcon(obs.taxon.category, isHighlighted)
        : createStandardPinIcon(obs.taxon.category, isHighlighted),
      title: sensitive
        ? `${obs.taxon.commonName} — Sensitive Record (~5 km grid)`
        : obs.taxon.commonName,
      alt: sensitive
        ? `${obs.taxon.commonName} Sensitive Record (~5 km grid)`
        : `${obs.taxon.commonName} observation pin`,
    })

    bindLayerInteraction(marker, obs.id)

    markerById.set(obs.id, marker)
    clusterGroup.addLayer(marker)
  }

  syncSensitiveGridRectangles()
}

function focusObservationOnMap(id: string | null) {
  if (!id || !mapInstance || !clusterGroup) return
  const marker = markerById.get(id)
  if (!marker) return

  const mcg = clusterGroup as unknown as {
    zoomToShowLayer?: (layer: L.Layer, callback?: () => void) => void
  }

  if (typeof mcg.zoomToShowLayer === 'function') {
    mcg.zoomToShowLayer(marker, () => {
      mapInstance?.panTo(marker.getLatLng(), { animate: true })
      syncSensitiveGridRectangles()
      updateMarkerVisualState()
    })
  } else {
    mapInstance.panTo(marker.getLatLng(), { animate: true })
  }
}

onMounted(() => {
  if (!mapContainer.value) return

  mapInstance = L.map(mapContainer.value, {
    center: [EXPLORE_DEFAULT_CENTER.latitude, EXPLORE_DEFAULT_CENTER.longitude],
    zoom: EXPLORE_DEFAULT_ZOOM,
    minZoom: EXPLORE_MIN_ZOOM,
    maxBounds: EXPLORE_LEYTE_MAX_BOUNDS,
    maxBoundsViscosity: 1.0,
    scrollWheelZoom: true,
    zoomControl: false,
  })

  L.control.zoom({ position: 'bottomright' }).addTo(mapInstance)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 18,
  }).addTo(mapInstance)

  sensitiveGridLayer = L.layerGroup().addTo(mapInstance)

  const mcg = new MarkerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    maxClusterRadius: 48,
    iconCreateFunction: (cluster: { getChildCount: () => number }) =>
      createClusterIcon(cluster.getChildCount()),
  } as ConstructorParameters<typeof MarkerClusterGroup>[0])

  clusterGroup = mcg as unknown as L.FeatureGroup
  mapInstance.addLayer(clusterGroup)

  rebuildMarkers()

  mapInstance.on('moveend zoomend', () => {
    syncSensitiveGridRectangles()
    emitCurrentViewport()
  })

  clusterGroup.on('animationend spiderfied unspiderfied', () => {
    syncSensitiveGridRectangles()
  })

  emitCurrentViewport()
})

watch(
  () => props.observations,
  () => {
    rebuildMarkers()
  },
  { deep: false },
)

watch(
  () => [props.selectedId, props.hoveredId],
  ([nextSelected], [prevSelected]) => {
    updateMarkerVisualState()
    syncSensitiveGridRectangles()
    if (nextSelected && nextSelected !== prevSelected) {
      focusObservationOnMap(nextSelected)
    }
  },
)

watch(
  () => props.resetSignal,
  () => {
    if (!mapInstance) return
    mapInstance.setView(
      [EXPLORE_DEFAULT_CENTER.latitude, EXPLORE_DEFAULT_CENTER.longitude],
      EXPLORE_DEFAULT_ZOOM,
      { animate: true },
    )
  },
)

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
    clusterGroup = null
    sensitiveGridLayer = null
    markerById.clear()
    gridRectById.clear()
    observationById.clear()
  }
})
</script>

<template>
  <div class="bm-explore-map">
    <div
      ref="mapContainer"
      class="bm-explore-map__canvas"
      role="application"
      aria-label="Interactive Leyte wildlife observation map showing clustered public locations and ~5 km grids for Sensitive Records."
      data-testid="explore-map-canvas"
    />

    <div class="bm-explore-map__legend" aria-label="Map legend" data-testid="explore-map-legend">
      <span class="bm-explore-legend__item">
        <span class="bm-explore-legend__pin" aria-hidden="true" />
        <span>Public location</span>
      </span>
      <span class="bm-explore-legend__item">
        <span class="bm-explore-legend__grid" aria-hidden="true" />
        <span>Sensitive Record (~5 km grid)</span>
      </span>
      <span class="bm-explore-legend__item">
        <span class="bm-explore-legend__cluster" aria-hidden="true">
          <span class="bm-explore-legend__cluster-icon" v-html="EXPLORE_CLUSTER_ICON_SVG" />
          <span class="bm-explore-legend__cluster-count">7</span>
        </span>
        <span>Combined observations</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.bm-explore-map {
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  height: 100%;
  min-height: 32rem;
  overflow: hidden;
  position: relative;
  width: 100%;
}

.bm-explore-map__canvas {
  background-color: #dbe4ea;
  height: 100%;
  min-height: 32rem;
  width: 100%;
  z-index: 0;
}

.bm-explore-map__legend {
  align-items: center;
  background-color: rgba(253, 251, 247, 0.94);
  backdrop-filter: blur(6px);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  bottom: var(--bm-space-4);
  box-shadow: var(--bm-shadow-pill);
  color: var(--bm-ink-primary);
  display: inline-flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-xs);
  gap: var(--bm-space-4);
  left: var(--bm-space-4);
  padding: var(--bm-space-2) var(--bm-space-4);
  pointer-events: auto;
  position: absolute;
  z-index: 400;
}

.bm-explore-legend__item {
  align-items: center;
  display: inline-flex;
  font-weight: 500;
  gap: 0.4rem;
}

.bm-explore-legend__pin {
  background-color: var(--bm-brand-primary);
  border: 2px solid var(--bm-bg-surface);
  border-radius: 50% 50% 50% 0;
  box-shadow: 0 1px 2px rgba(44, 29, 19, 0.25);
  display: inline-block;
  height: 0.75rem;
  transform: rotate(-45deg);
  width: 0.75rem;
}

.bm-explore-legend__grid {
  background-color: var(--bm-status-planned-soft);
  border: 1.5px dashed var(--bm-status-planned);
  border-radius: 3px;
  display: inline-block;
  height: 0.875rem;
  width: 0.875rem;
}

.bm-explore-legend__cluster {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border: 1.5px solid var(--bm-bg-surface);
  border-radius: var(--bm-radius-pill);
  box-shadow: 0 1px 3px rgba(44, 29, 19, 0.28);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  height: 1.35rem;
  justify-content: center;
  position: relative;
  width: 1.35rem;
}

.bm-explore-legend__cluster-icon {
  display: inline-flex;
  height: 0.85rem;
  width: 0.85rem;
}

.bm-explore-legend__cluster-icon :deep(svg) {
  display: block;
  height: 100%;
  width: 100%;
}

.bm-explore-legend__cluster-count {
  align-items: center;
  background-color: var(--bm-cta-gold);
  border: 1.5px solid var(--bm-bg-surface);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-size: 0.5625rem;
  font-weight: 800;
  height: 0.85rem;
  justify-content: center;
  min-width: 0.85rem;
  padding: 0 0.15rem;
  position: absolute;
  right: -0.35rem;
  top: -0.3rem;
}

:deep(.bm-explore-pin-wrapper),
:deep(.bm-explore-cluster-wrapper) {
  background: transparent;
  border: none;
}

:deep(.bm-explore-pin) {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border: 2.5px solid var(--bm-bg-surface);
  border-radius: 50% 50% 50% 0;
  box-shadow: 0 3px 8px rgba(44, 29, 19, 0.34);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  height: 2rem;
  justify-content: center;
  position: relative;
  transform: rotate(-45deg);
  transition: transform var(--bm-transition-fast), background-color var(--bm-transition-fast),
    box-shadow var(--bm-transition-fast);
  width: 2rem;
}

:deep(.bm-explore-pin--bird) {
  background-color: #7c5323;
}

:deep(.bm-explore-pin--mammal) {
  background-color: #3b2618;
}

:deep(.bm-explore-pin--reptile) {
  background-color: #3c5b3b;
}

:deep(.bm-explore-pin--amphibian) {
  background-color: #4e6233;
}

:deep(.bm-explore-pin--insect) {
  background-color: #8d4631;
}

:deep(.bm-explore-pin--other) {
  background-color: #534b44;
}

:deep(.bm-explore-pin__icon) {
  display: inline-flex;
  height: 1rem;
  transform: rotate(45deg);
  width: 1rem;
}

:deep(.bm-explore-pin__icon svg) {
  display: block;
  height: 100%;
  width: 100%;
}

:deep(.bm-explore-pin--active) {
  background-color: var(--bm-cta-gold);
  box-shadow: 0 0 0 4px rgba(212, 155, 56, 0.32), 0 4px 12px rgba(44, 29, 19, 0.36);
  color: var(--bm-ink-primary);
  transform: rotate(-45deg) scale(1.16);
}

:deep(.bm-explore-sensitive-tag) {
  align-items: center;
  background-color: var(--bm-status-planned-soft);
  border: 1.5px dashed var(--bm-status-planned);
  border-radius: var(--bm-radius-pill);
  box-shadow: 0 2px 6px rgba(132, 84, 16, 0.22);
  color: var(--bm-status-planned);
  display: inline-flex;
  font-family: var(--bm-font-sans);
  font-size: 0.6875rem;
  font-weight: 700;
  gap: 0.25rem;
  height: 1.5rem;
  justify-content: center;
  letter-spacing: 0.01em;
  padding: 0 0.45rem;
  transition: transform var(--bm-transition-fast), background-color var(--bm-transition-fast),
    box-shadow var(--bm-transition-fast);
  white-space: nowrap;
}

:deep(.bm-explore-sensitive-tag__icon) {
  display: inline-flex;
  height: 0.875rem;
  width: 0.875rem;
}

:deep(.bm-explore-sensitive-tag__icon svg) {
  display: block;
  height: 100%;
  width: 100%;
}

:deep(.bm-explore-sensitive-tag--active) {
  background-color: var(--bm-status-planned);
  border-style: solid;
  box-shadow: 0 0 0 4px rgba(212, 155, 56, 0.34);
  color: var(--bm-ink-inverse);
  transform: scale(1.08);
}

:deep(.bm-explore-cluster) {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border: 2.5px solid var(--bm-bg-surface);
  border-radius: var(--bm-radius-pill);
  box-shadow: 0 4px 12px rgba(44, 29, 19, 0.36), 0 0 0 4px rgba(59, 38, 24, 0.14);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  height: 2.35rem;
  justify-content: center;
  position: relative;
  transition: transform var(--bm-transition-fast), box-shadow var(--bm-transition-fast);
  width: 2.35rem;
}

:deep(.bm-explore-cluster:hover) {
  box-shadow: 0 6px 16px rgba(44, 29, 19, 0.42), 0 0 0 5px rgba(212, 155, 56, 0.28);
  transform: scale(1.06);
}

:deep(.bm-explore-cluster__icon) {
  display: inline-flex;
  height: 1.25rem;
  width: 1.25rem;
}

:deep(.bm-explore-cluster__icon svg) {
  display: block;
  height: 100%;
  width: 100%;
}

:deep(.bm-explore-cluster__count) {
  align-items: center;
  background-color: var(--bm-cta-gold);
  border: 2px solid var(--bm-bg-surface);
  border-radius: var(--bm-radius-pill);
  box-shadow: 0 1px 4px rgba(44, 29, 19, 0.28);
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-family: var(--bm-font-sans);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
  font-weight: 800;
  height: 1.3rem;
  justify-content: center;
  min-width: 1.3rem;
  padding: 0 0.28rem;
  position: absolute;
  right: -0.45rem;
  top: -0.35rem;
}

:deep(.bm-explore-cluster--lg) {
  height: 2.6rem;
  width: 2.6rem;
}

:deep(.leaflet-control-zoom) {
  border: 1px solid var(--bm-border-subtle) !important;
  border-radius: var(--bm-radius-md) !important;
  box-shadow: var(--bm-shadow-pill) !important;
  overflow: hidden;
}

:deep(.leaflet-control-zoom a) {
  background-color: var(--bm-bg-surface) !important;
  color: var(--bm-ink-primary) !important;
  font-weight: 600;
}

:deep(.leaflet-control-zoom a:hover) {
  background-color: var(--bm-bg-subtle) !important;
}

@media (max-width: 960px) {
  .bm-explore-map,
  .bm-explore-map__canvas {
    min-height: 24rem;
  }

  .bm-explore-map__legend {
    bottom: var(--bm-space-3);
    gap: var(--bm-space-3);
    left: var(--bm-space-3);
    max-width: calc(100% - 4.5rem);
    padding: var(--bm-space-1) var(--bm-space-3);
  }
}
</style>
