---
status: accepted
---

# Decoupled Cookie Consent Versioning

`COOKIE_CONSENT_VERSION` in `app/utils/cookieConsent.ts` is versioned independently from `COMPLIANCE_META.policyVersion` (the Privacy Notice version). A material Privacy Notice bump (such as `1.0` → `1.1` when backend tables, Gemini 2.5 Flash AI Analysis, or retention purges go live) triggers a Contributor Consent Re-prompt through `sentinel-api`, while `COOKIE_CONSENT_VERSION` stays at `'1.0'` unless browser storage keys or Cookie Consent categories actually change.

We considered binding `COOKIE_CONSENT_VERSION` to `COMPLIANCE_META.policyVersion` so every policy bump re-prompts both banners together. We rejected coupling because Public Visitors do not sign in or submit Observations, so re-prompting their cookie banner when browser storage is unchanged creates unnecessary banner fatigue and conflates Cookie Consent with Privacy Notice Contributor Consent. When a future release adds or changes a browser storage key or category, bumping `COOKIE_CONSENT_VERSION` will invalidate existing `biomap_cookie_consent` records and prompt Public Visitors for renewed review.
