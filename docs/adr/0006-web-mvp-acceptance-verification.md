---
status: accepted
---

# Web MVP Acceptance Verification Architecture

Automated end-to-end acceptance verification for BioMap Leyte Web runs Playwright (Chromium) against the built `nuxt preview` production server with runtime environment overrides (`NUXT_PUBLIC_API_MODE=mock`, `NUXT_PUBLIC_APP_ENV=test`), paired with fast Vitest privacy-invariant checks and a post-build check (`yarn verify:prerender`) that inspects `.output/public` for `/` and all four compliance routes. `nuxt.config.ts` remains configured for `apiMode: 'live'` and `appEnv: 'production'`; mock mode is injected only by Playwright's local/CI server wrapper, and `PLAYWRIGHT_BASE_URL` allows targeting an external deployment when desired.

We considered running automated CI acceptance tests directly against deployed `sentinel-api` staging or implementing all acceptance checks in Vitest/`happy-dom` without a real browser. We rejected live staging in CI because public sign-in uses Google OAuth via Supabase Auth and multi-role mutations would create flaky shared state across PRs; we rejected `happy-dom`-only verification because it cannot validate real SSR hydration, prerendered static output, Leaflet map mounting, `localStorage` persistence across navigations, or browser CSV downloads. Live staging sign-off against deployed `sentinel-api` is therefore documented as a repeatable manual runbook in `docs/acceptance-verification.md`, while CI enforces offline-safe Playwright E2E (with OpenStreetMap raster tiles stubbed), Vitest invariants, and prerendered HTML inspection on every push and pull request.
