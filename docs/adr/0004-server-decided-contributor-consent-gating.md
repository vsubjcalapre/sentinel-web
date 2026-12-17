---
status: accepted
---

# Server-Decided Contributor Consent, Enforced by Route Redirect

`sentinel-api` alone decides whether a signed-in person needs Contributor Consent. It compares their recorded `consent_notice_uuid` with the current `privacy_notice` row and checks that `license_accepted_at` is set. The web only shows the result: it reads `consentCurrent` from `GET /v1/me` (mapped to `consentRequired` in the web domain) and returns the accepted notice's UUID through `POST /v1/me/consent`. It never compares version strings itself. `COMPLIANCE_META.policyVersion` is display copy only, and a test checks that it matches `GET /v1/privacy-notice/current` in mock mode.

The web enforces consent by redirecting to a dedicated `/onboarding/consent?redirect=…` page from the global middleware and the auth callback. It does not use inline gates on individual pages. `/submit` redirects as a whole route. `/my-observations` stays viewable, so the RA 10173 right of access survives a declined Consent Re-prompt, while its observation mutations are blocked. `/profile` stays viewable and editable (`PATCH /v1/me` is exempt in `sentinel-api` so users without current Contributor Consent and Contributors exercising RA 10173 correction rights can update display name and Attribution Preference). `/review`, `/review/[id]`, and `/reports` stay viewable without a route redirect, while review write mutations (`claim`, `unclaim`, `sensitivity`, `approve`, `request-changes`, `reject`) require current Contributor Consent in `sentinel-api`. If `/v1/me` fails, gated routes fail closed. A mid-session `403 CONSENT_REQUIRED` invalidates the cached profile and redirects to onboarding.

We considered comparing version strings on the client, which is simpler but can drift from the database. We also considered per-page inline gates, which are easy to forget on new Contributor routes. Both were rejected so that one authority (the `privacy_notice` table) decides consent and one choke point (the middleware) enforces it.
