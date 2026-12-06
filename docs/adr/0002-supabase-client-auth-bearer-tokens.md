---
status: accepted
---

# Use Client-Side Supabase Auth with Bearer JWTs to `sentinel-api`

Web authentication uses `@supabase/supabase-js` on the client for Google OAuth sign-in and forwards the resulting access token as an `Authorization: Bearer <token>` header to `sentinel-api`, rather than routing OAuth sessions through custom Vercel serverless cookie proxies.

This aligns directly with `sentinel-api`'s Bearer token verification contract, avoids Vercel Hobby serverless timeout and proxy overhead, and keeps public compliance pages zero-auth and prerendered. Public registration remains Google-only; an email/password form for seeded test accounts is gated behind an explicit non-production runtime flag. Any browser storage keys or cookies created by Supabase Auth must be disclosed in `app/data/compliance.ts`, `/cookies`, and `/privacy` in the same PR.
