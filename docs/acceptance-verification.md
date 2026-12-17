# Web MVP Acceptance Verification Runbook

This document records how to verify all BioMap Leyte Web MVP flows and privacy invariants in `sentinel-specs/analysis/business-logic-v1.1.md`:

1. **Automated CI verification** against in-memory mock fixtures (`yarn typecheck`, `yarn test`, `yarn build`, `yarn verify:prerender`, `yarn test:e2e`).
2. **Manual staging sign-off** against deployed `sentinel-api` staging and Supabase Auth.

---

## 1. Automated Verification (Local & CI)

```bash
yarn typecheck
yarn test
yarn build
yarn verify:prerender
yarn test:e2e
```

- `nuxt.config.ts` stays at `apiMode: 'live'` and `appEnv: 'production'`.
- `playwright.config.ts` launches `nuxt preview` with runtime env overrides `NUXT_PUBLIC_API_MODE=mock` and `NUXT_PUBLIC_APP_ENV=test` and stubs `tile.openstreetmap.org` with a 1×1 PNG for offline-safe CI runs.
- `yarn verify:prerender` inspects `.output/public` for `/`, `/privacy`, `/terms`, `/cookies`, and `/data-deletion` to confirm expected compliance disclosures are present and no private fields or mock tokens leak into prerendered HTML.
- `tests/privacyInvariants.test.ts` asserts the four critical privacy invariants at the API/domain boundary.

---

## 2. Deployed `sentinel-api` Staging Sign-Off

### Prerequisites

- `sentinel-web` staging deployment configured with:
  - `NUXT_PUBLIC_API_MODE="live"`
  - `NUXT_PUBLIC_APP_ENV="staging"`
  - `NUXT_PUBLIC_API_BASE_URL="<deployed sentinel-api staging URL>"`
  - `NUXT_PUBLIC_SUPABASE_URL` and `NUXT_PUBLIC_SUPABASE_ANON_KEY` pointing to the staging Supabase project
  - Optional `NUXT_PUBLIC_ENABLE_TEST_PASSWORD_AUTH="true"` if using seeded non-production test accounts
- Staging database migrated through `sentinel-specs/development/migration/v1.0.3.sql` so `public.privacy_notice` contains `version = '1.1'` (`effective_at = '2026-12-17 00:00:00+08'`).
- Four staging accounts prepared:
  - **New Contributor** (no `Contributor Consent` recorded yet)
  - **Consented Contributor** (with at least one `Needs Changes` record, one unclaimed `Submitted` record, and one failed `AI Analysis` record)
  - **Reviewer** (with at least one own `Submitted` record and access to another Contributor's `Submitted` records)
  - **Administrator**

---

### Flow 1 — Public Visitor Explore & Observation Detail

1. Open `/explore` in a private/incognito browser window (unauthenticated).
2. Confirm the clustered Leaflet map and synced list load approved Observations.
3. Filter by `Wildlife Category` and date range; confirm map markers and list stay in sync, then clear filters.
4. Open an approved `Sensitive Record` and a non-sensitive approved `Observation` detail page (`/observations/<id>`).
5. **Privacy check (DevTools Network tab + rendered page)**:
   - Confirm `GET /v1/observations` and `GET /v1/observations/<id>` contain **no** `exactLocation`, `aiAnalysis`, `contributorId`, `userId`, or `email`.
   - Confirm `observedOn` is date-only (`YYYY-MM-DD`) and rendered without time-of-day.
   - Confirm the `Sensitive Record` displays the ~5 km approximate grid notice rather than exact coordinates.

---

### Flow 2 — Public Visitor Compliance Routes & Cookie Consent

1. Visit `/privacy`, `/terms`, `/cookies`, and `/data-deletion` while unauthenticated.
2. Confirm `Privacy Notice` version `1.1` and effective date `December 17, 2026` match `v1.0.3.sql`.
3. Confirm `/data-deletion` links to `privacy@makersphere.ph` and documents hard-deletion vs. anonymization as `"Anonymous Contributor"`.
4. Open the `Cookie Consent` modal from `/cookies` (or the initial banner), save a choice, inspect `localStorage['biomap_cookie_consent']`, and reload to verify the banner stays dismissed.

---

### Flow 3 — Contributor Onboarding, Profile, Submission & Lifecycle

1. Sign in as the **New Contributor** via Google Sign-In (or staging test account).
2. Navigate directly to `/submit`; confirm redirect to `/onboarding/consent` (Contributor actions blocked until `Contributor Consent` is recorded).
3. Complete `Contributor Consent` (display name, Privacy Notice `v1.1`, CC BY-NC 4.0) and confirm redirect back to `/submit`.
4. Visit `/profile`, update display name and `Attribution Preference` (`"Anonymous Contributor"` vs. display name), save, and reload to verify persistence.
5. Return to `/submit`, upload a JPEG/PNG/WebP photo, set `Exact Location`, mark as `Sensitive Record` (or select a sensitive-by-default `Taxon`), and submit.
6. Confirm submission succeeds and own `AI Analysis` panel displays the `"AI-assisted suggestion — not verified"` label.
7. Visit `/my-observations`:
   - Edit and resubmit an Observation in `Needs Changes`.
   - Retry a failed `AI Analysis`.
   - Withdraw an unclaimed `Submitted` Observation before `Claim`.
   - Confirm a claimed (`Under Review`) Observation cannot be withdrawn.

---

### Flow 4 — Reviewer Queue, Claim, Inspection & Decisions

1. Sign in as the **Reviewer** and open `/review`.
2. Select the Reviewer's own `Submitted` Observation; confirm self-claim is blocked.
3. Claim another Contributor's `Submitted` Observation and open `/review/<id>`.
4. Confirm `Exact Location` and `AI Analysis` (`"AI-assisted suggestion — not verified"`) are visible to the Reviewer, and Contributor is shown by display name only (no email or per-person history).
5. Link a curated `Taxon`, toggle `Sensitive Record`, and verify all three decisions across test records:
   - **Approve** (record becomes publicly visible on `/explore`).
   - **Request Changes** (attempting without a reason is blocked; providing a reason transitions to `Needs Changes`).
   - **Reject** (attempting without a reason is blocked; confirming with a reason transitions to `Rejected`).

---

### Flow 5 — Administrator Unclaim, Reports & CSV Export

1. Sign in as the **Administrator** and open `/review`.
2. Select an Observation claimed by another Reviewer and click **Unclaim**; confirm status returns to `Submitted`.
3. Open `/reports`, test date-range presets and custom ranges, and confirm:
   - Any breakdown bucket with `1`–`4` records displays `<5` (never raw `1`, `2`, `3`, or `4`).
   - Non-administrator accounts are redirected away from `/reports` and rejected (`403`) by `GET /v1/reports`.
4. Click **Export CSV** and inspect the downloaded `biomap-leyte-report-*.csv` file to confirm `<5` suppression is preserved verbatim in every suppressed row.
