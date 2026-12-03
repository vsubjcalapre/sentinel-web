Front-end web application containing the regulatory compliance for Sentinel (BioMap Leyte).

## Policy Maintenance Rule

Every change to `sentinel-web`, `sentinel-api`, `sentinel-android`, or `sentinel-specs` that adds, renames, or removes any of the following **must** update the compliance pages and tests in the same PR before merge:

1. **Browser storage keys** (`localStorage`, `sessionStorage`, `IndexedDB`, or HTTP cookies) — update `app/data/compliance.ts` and `/cookies` (`app/pages/cookies.vue`).
2. **Server-recorded personal or operational data, retention periods, or erasure behavior** — update `app/data/compliance.ts`, `/privacy` (`app/pages/privacy.vue`), and `/data-deletion` (`app/pages/data-deletion.vue`).
3. **Third-party processors, hosting providers, authentication providers, or AI services** — update `app/data/compliance.ts`, `/privacy`, `/terms` (`app/pages/terms.vue`), and `/cookies`.
4. **Material policy changes** — bump `POLICY_VERSION` and `POLICY_EFFECTIVE_DATE` in `app/data/compliance.ts`, coordinate a matching row in `public.privacy_notice` (`sentinel-specs/development/migration/`), and verify that existing `biomap_cookie_consent` records prompt for renewed review when cookie categories change.
5. **Verification** — run `yarn typecheck`, `yarn test`, and `yarn build` to confirm all compliance disclosures, storage key inventories, and prerendered routes stay in sync with the code and specs.
