---
status: accepted
---

# Use Leaflet with OpenStreetMap Tiles for Web Mapping

Interactive wildlife exploration (`/explore`), approved Observation detail previews, and Contributor/Reviewer location pickers use **Leaflet** with `leaflet.markercluster` and **OpenStreetMap** raster tiles instead of proprietary map SDKs or vector-tile stacks requiring API keys.

Leaflet keeps the bundle lightweight, avoids vendor lock-in and billing keys for the MVP, and integrates cleanly with Vue 3 client-only map components while keeping `/` and compliance routes prerendered. Because loading OpenStreetMap tiles sends visitor IP addresses to a third-party tile server, OpenStreetMap must be disclosed as a third-party service in `app/data/compliance.ts`, `/privacy`, and `/cookies` in the same PR that introduces the map.
