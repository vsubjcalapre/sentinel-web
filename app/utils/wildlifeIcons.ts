import type { TaxonCategory } from '~/types/api'

/**
 * Self-hosted 24x24 field-guide SVG icons for each Wildlife Category.
 * Rendered inline inside Leaflet pins, Sensitive Record ~5 km tags, and list
 * swatches with zero external CDN requests.
 */
export const WILDLIFE_CATEGORY_ICON_SVG: Readonly<Record<TaxonCategory, string>> = {
  bird: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/></svg>`,

  mammal: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="7.5" cy="9.5" r="2"/><circle cx="11.2" cy="6.8" r="2"/><circle cx="15.3" cy="7.5" r="1.9"/><circle cx="18" cy="11" r="1.8"/><path d="M12.2 11.4c-2.6 0-5.2 2.2-5.2 4.9 0 1.5 1.1 2.7 2.7 2.7 1.1 0 1.8-.4 2.5-.4s1.4.4 2.5.4c1.6 0 2.7-1.2 2.7-2.7 0-2.7-2.6-4.9-5.2-4.9Z"/></svg>`,

  reptile: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 4.5c1.5 0 2.5 1 2.5 2.3 0 1.7-1.6 2.8-3.4 3.4-2.1.7-3.4 2.1-3.9 4.2-.4 1.8-1.8 3.6-4.4 4.4-1.6.5-3.3.3-4.3-.7"/><path d="M14.5 7.5 11 5.5"/><path d="M18.2 10.2 21 11.5"/><path d="M12.2 12.5 8.5 11.2"/><path d="M12.5 15.8 15.8 17.8"/><circle cx="17.8" cy="6.2" r="0.7" fill="currentColor" stroke="none"/></svg>`,

  amphibian: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.2" cy="7.2" r="2"/><circle cx="15.8" cy="7.2" r="2"/><path d="M6.5 8.8C4.8 10.2 4 12.1 4 14c0 2.6 2.4 4.5 8 4.5s8-1.9 8-4.5c0-1.9-.8-3.8-2.5-5.2"/><path d="M9.8 7.5c1.4-.5 3-.5 4.4 0"/><path d="M9 13.5c1.6 1 4.4 1 6 0"/><path d="M6.2 17.6 4 20"/><path d="M17.8 17.6 20 20"/></svg>`,

  insect: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7v12"/><path d="M9.5 5 11 7"/><path d="M14.5 5 13 7"/><path d="M12 10c-2.2-3-6.5-3.4-7.5-.8-.8 2.1 1.4 4.3 4.3 4.3"/><path d="M12 10c2.2-3 6.5-3.4 7.5-.8.8 2.1-1.4 4.3-4.3 4.3"/><path d="M12 13.5c-2.4.2-5.4 2.1-4.8 4.3.5 1.8 3.2 1.6 4.8-.8"/><path d="M12 13.5c2.4.2 5.4 2.1 4.8 4.3-.5 1.8-3.2 1.6-4.8-.8"/></svg>`,

  other: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`,
} as const

/**
 * Self-hosted 24x24 SVG emblem for combined/clustered Observations on the Explore map.
 * Depicts layered wildlife field pins so clusters read visually as grouped sightings
 * alongside their numeric count badge.
 */
export const EXPLORE_CLUSTER_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18.5C6.2 15.6 4.5 13.1 4.5 10.5a4.5 4.5 0 0 1 9 0c0 2.6-1.7 5.1-4.5 8Z"/><circle cx="9" cy="10.5" r="1.5" fill="currentColor" stroke="none"/><path d="M15.8 6.4a4.2 4.2 0 0 1 3.7 4.2c0 2.3-1.4 4.5-3.8 7"/><path d="M15.2 10.5h.01"/></svg>`

export function getWildlifeCategoryIconSvg(category: TaxonCategory): string {
  return WILDLIFE_CATEGORY_ICON_SVG[category] ?? WILDLIFE_CATEGORY_ICON_SVG.other
}
