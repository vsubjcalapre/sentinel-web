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
import { COOKIE_CONSENT_STORAGE_KEY } from '~/utils/cookieConsent'

describe('compliance inventory & disclosures', () => {
  it('aligns metadata with BioMap Leyte and v1.0.0.sql seeded Privacy Notice', () => {
    expect(COMPLIANCE_META.appName).toBe('BioMap Leyte')
    expect(COMPLIANCE_META.operatorName).toBe('Makersphere')
    expect(COMPLIANCE_META.policyVersion).toBe('1.0')
    expect(COMPLIANCE_META.policyEffectiveDate).toBe('November 1, 2026')
    expect(COMPLIANCE_META.contactEmail).toBe('privacy@makersphere.ph')
  })

  it('exposes all four required compliance routes', () => {
    expect(COMPLIANCE_LINKS.map((link) => link.to)).toEqual([
      '/privacy',
      '/terms',
      '/cookies',
      '/data-deletion',
    ])
  })

  it('documents the active browser storage key used by cookieConsent.ts', () => {
    const consentEntry = BROWSER_STORAGE_INVENTORY.find(
      (entry) => entry.key === COOKIE_CONSENT_STORAGE_KEY,
    )
    expect(consentEntry).toBeDefined()
    expect(consentEntry?.status).toBe('active')
    expect(consentEntry?.mechanism).toBe('localStorage')
  })

  it('discloses Vercel (active) plus planned Supabase, Google Sign-In, and Gemini 2.5 Flash', () => {
    const names = THIRD_PARTY_PROCESSORS.map((tp) => tp.name)
    expect(names).toContain('Vercel Inc.')
    expect(names).toContain('Supabase Inc.')
    expect(names.some((n) => n.includes('Google Sign-In'))).toBe(true)
    expect(names.some((n) => n.includes('Gemini 2.5 Flash'))).toBe(true)

    const vercel = THIRD_PARTY_PROCESSORS.find((tp) => tp.name === 'Vercel Inc.')
    expect(vercel?.status).toBe('active')
  })

  it('documents server-recorded tables and erasure outcomes accurately', () => {
    const tables = SERVER_RECORDED_DATA.map((d) => d.tableOrSource).join(' ')
    expect(tables).toContain('public.observation')
    expect(tables).toContain('public.audit_log')
    expect(tables).toContain('public.cookie_consent')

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
