---
status: accepted
---

# Use Nuxt 4 with Prerendered Compliance Routes on Vercel Hobby

Although [business-logic-v1.1.md](../../../sentinel-specs/analysis/business-logic-v1.1.md) originally listed `sentinel-web (React)`, we chose **Nuxt 4** targeting Node.js 24 LTS (with Yarn via Corepack) and build-time prerendering for `/` and all compliance routes (`/privacy`, `/terms`, `/cookies`, `/data-deletion`).

Because the web app runs on Vercel's Hobby plan (10-second serverless function timeout), prerendering public and legal pages eliminates cold-start latency and server execution risk while preserving clean SEO, zero-auth public access, and a unified full-stack Vue/Nitro foundation for future interactive map and review workflows.
