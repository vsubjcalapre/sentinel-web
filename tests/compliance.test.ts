import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BROWSER_STORAGE_INVENTORY,
  buildDataDeletionEmailBody,
  buildDataDeletionMailto,
  COMPLIANCE_LINKS,
  COMPLIANCE_META,
  ERASURE_OUTCOMES,
  SERVER_RECORDED_DATA,
  THIRD_PARTY_PROCESSORS,
} from '~/data/compliance'
import { COOKIE_CONSENT_STORAGE_KEY, COOKIE_CONSENT_VERSION } from '~/utils/cookieConsent'

describe('compliance inventory & disclosures', () => {
  it('aligns metadata with BioMap Leyte and v1.0.3.sql seeded Privacy Notice', () => {
    expect(COMPLIANCE_META.appName).toBe('BioMap Leyte')
    expect(COMPLIANCE_META.operatorName).toBe('Makersphere')
    expect(COMPLIANCE_META.policyVersion).toBe('1.1')
    expect(COMPLIANCE_META.policyEffectiveDate).toBe('December 17, 2026')
    expect(COMPLIANCE_META.policyChangeSummary).toContain('Gemini 2.5 Flash')
    expect(COMPLIANCE_META.contactEmail).toBe('privacy@makersphere.ph')
  })

  it('keeps nuxt.config.ts and .env.example policy defaults in sync with COMPLIANCE_META', () => {
    const rootDir = resolve(__dirname, '..')
    const nuxtConfig = readFileSync(resolve(rootDir, 'nuxt.config.ts'), 'utf8')
    const envExample = readFileSync(resolve(rootDir, '.env.example'), 'utf8')

    expect(nuxtConfig).toContain(`policyVersion: '${COMPLIANCE_META.policyVersion}'`)
    expect(nuxtConfig).toContain(`policyEffectiveDate: '${COMPLIANCE_META.policyEffectiveDate}'`)
    expect(envExample).toContain(`NUXT_PUBLIC_POLICY_VERSION="${COMPLIANCE_META.policyVersion}"`)
    expect(envExample).toContain(
      `NUXT_PUBLIC_POLICY_EFFECTIVE_DATE="${COMPLIANCE_META.policyEffectiveDate}"`,
    )
  })

  it('exposes all four required compliance routes', () => {
    expect(COMPLIANCE_LINKS.map((link) => link.to)).toEqual([
      '/privacy',
      '/terms',
      '/cookies',
      '/data-deletion',
    ])
  })

  it('documents the active browser storage keys and keeps Cookie Consent version decoupled from Privacy Notice', () => {
    expect(COOKIE_CONSENT_VERSION).toBe('1.0')
    expect(COOKIE_CONSENT_VERSION).not.toBe(COMPLIANCE_META.policyVersion)

    const consentEntry = BROWSER_STORAGE_INVENTORY.find(
      (entry) => entry.key === COOKIE_CONSENT_STORAGE_KEY,
    )
    expect(consentEntry).toBeDefined()
    expect(consentEntry?.status).toBe('active')
    expect(consentEntry?.mechanism).toBe('localStorage')
    expect(consentEntry?.purpose).toContain('Cookie Consent version')

    const authTokenEntry = BROWSER_STORAGE_INVENTORY.find(
      (entry) => entry.key === 'sb-<project-ref>-auth-token',
    )
    expect(authTokenEntry).toBeDefined()
    expect(authTokenEntry?.status).toBe('active')
    expect(authTokenEntry?.mechanism).toBe('localStorage')
    expect(authTokenEntry?.category).toBe('Strictly Necessary')

    const pkceVerifierEntry = BROWSER_STORAGE_INVENTORY.find(
      (entry) => entry.key === 'sb-<project-ref>-auth-token-code-verifier',
    )
    expect(pkceVerifierEntry).toBeDefined()
    expect(pkceVerifierEntry?.status).toBe('active')
    expect(pkceVerifierEntry?.mechanism).toBe('localStorage')
    expect(pkceVerifierEntry?.category).toBe('Strictly Necessary')
  })

  it('discloses Vercel, Supabase, Google Sign-In, OpenStreetMap, and Gemini 2.5 Flash as active', () => {
    const names = THIRD_PARTY_PROCESSORS.map((tp) => tp.name)
    expect(names).toContain('Vercel Inc.')
    expect(names).toContain('Supabase Inc.')
    expect(names.some((n) => n.includes('Google Sign-In'))).toBe(true)
    expect(names.some((n) => n.includes('OpenStreetMap'))).toBe(true)
    expect(names.some((n) => n.includes('Gemini 2.5 Flash'))).toBe(true)

    const vercel = THIRD_PARTY_PROCESSORS.find((tp) => tp.name === 'Vercel Inc.')
    const supabase = THIRD_PARTY_PROCESSORS.find((tp) => tp.name === 'Supabase Inc.')
    const googleAuth = THIRD_PARTY_PROCESSORS.find((tp) => tp.name.includes('Google Sign-In'))
    const osm = THIRD_PARTY_PROCESSORS.find((tp) => tp.name.includes('OpenStreetMap'))
    const gemini = THIRD_PARTY_PROCESSORS.find((tp) => tp.name.includes('Gemini 2.5 Flash'))

    expect(vercel?.status).toBe('active')
    expect(supabase?.status).toBe('active')
    expect(googleAuth?.status).toBe('active')
    expect(googleAuth?.dataShared).toContain('profile photo URL')
    expect(googleAuth?.notes).toContain('/profile')
    expect(osm?.status).toBe('active')
    expect(osm?.notes).toContain('/explore')
    expect(osm?.notes).toContain('/submit')
    expect(gemini?.status).toBe('active')
  })

  it('documents active MVP server-recorded tables, planned cookie_consent, and erasure outcomes accurately', () => {
    const activeTables = [
      'Vercel Runtime',
      'auth.users',
      'public.observation',
      'public.observation_media',
      'public.ai_analysis',
      'public.review_event',
      'public.audit_log',
    ]

    for (const needle of activeTables) {
      const row = SERVER_RECORDED_DATA.find((d) => d.tableOrSource.includes(needle))
      expect(row, `expected server data entry matching ${needle}`).toBeDefined()
      expect(row?.status, `expected ${needle} to be active`).toBe('active')
    }

    const cookieConsentRow = SERVER_RECORDED_DATA.find((d) =>
      d.tableOrSource.includes('public.cookie_consent'),
    )
    expect(cookieConsentRow).toBeDefined()
    expect(cookieConsentRow?.status).toBe('planned')

    expect(ERASURE_OUTCOMES.some((o) => o.action === 'Hard-deleted')).toBe(true)
    expect(
      ERASURE_OUTCOMES.some(
        (o) =>
          o.action === 'Anonymized & retained' &&
          o.details.includes('Anonymous Contributor'),
      ),
    ).toBe(true)
  })

  it('builds a properly encoded prefilled mailto URL for data deletion requests', () => {
    const mailto = buildDataDeletionMailto()
    expect(mailto.startsWith(`mailto:${COMPLIANCE_META.contactEmail}?subject=`)).toBe(true)
    expect(decodeURIComponent(mailto)).toContain('Data Deletion Request — BioMap Leyte')
    expect(buildDataDeletionEmailBody()).toContain('Anonymous Contributor')
  })
})
