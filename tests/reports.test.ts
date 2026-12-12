import { describe, expect, it } from 'vitest'
import type { ReportCountRow, ReportSummary } from '~/types/api'
import { evaluateRouteAccess } from '~/utils/authGuard'
import { MOCK_REPORT } from '~/utils/mockApi'
import { getPrimaryNavLinks } from '~/utils/navigation'
import {
  buildReportCsvFilename,
  getMonthBarPercent,
  getPresetDateRange,
  normalizeReportPayload,
  parseThresholdedCount,
  serializeReportToCsv,
  validateReportDateRange,
} from '~/utils/reports'

describe('reports utilities', () => {
  it('enforces Administrator-only access on /reports and hides nav link from non-Admin roles', () => {
    expect(
      evaluateRouteAccess({
        path: '/reports',
        fullPath: '/reports',
        isAuthenticated: false,
        role: null,
      }),
    ).toEqual({ action: 'redirect', to: '/sign-in?redirect=%2Freports' })

    expect(
      evaluateRouteAccess({
        path: '/reports',
        fullPath: '/reports',
        isAuthenticated: true,
        role: 'contributor',
      }),
    ).toEqual({ action: 'redirect', to: '/?notice=restricted' })

    expect(
      evaluateRouteAccess({
        path: '/reports',
        fullPath: '/reports',
        isAuthenticated: true,
        role: 'reviewer',
      }),
    ).toEqual({ action: 'redirect', to: '/?notice=restricted' })

    expect(
      evaluateRouteAccess({
        path: '/reports',
        fullPath: '/reports',
        isAuthenticated: true,
        role: 'administrator',
      }),
    ).toEqual({ action: 'allow' })

    expect(getPrimaryNavLinks(null).some((l) => l.to === '/reports')).toBe(false)
    expect(getPrimaryNavLinks('contributor').some((l) => l.to === '/reports')).toBe(false)
    expect(getPrimaryNavLinks('reviewer').some((l) => l.to === '/reports')).toBe(false)
    expect(getPrimaryNavLinks('administrator').some((l) => l.to === '/reports')).toBe(true)
  })

  it('validates date ranges and computes Asia/Manila presets accurately', () => {
    expect(validateReportDateRange('2026-09-01', '2026-12-06')).toBeNull()
    expect(validateReportDateRange('2026-12-06', '2026-09-01')).toContain('before')
    expect(validateReportDateRange('not-a-date', '2026-12-06')).toContain('valid')

    expect(getPresetDateRange('30d', '2026-12-12')).toEqual({
      dateFrom: '2026-11-13',
      dateTo: '2026-12-12',
    })
    expect(getPresetDateRange('ytd', '2026-12-12')).toEqual({
      dateFrom: '2026-01-01',
      dateTo: '2026-12-12',
    })
  })

  it('enforces <5 suppression on breakdown counts while allowing exact totalContributors', () => {
    expect(parseThresholdedCount('<5')).toBe('<5')
    expect(parseThresholdedCount(3)).toBe('<5')
    expect(parseThresholdedCount('4')).toBe('<5')
    expect(parseThresholdedCount(0)).toBe(0)
    expect(parseThresholdedCount(5)).toBe(5)
    expect(parseThresholdedCount(3, { allowSmallExact: true })).toBe(3)

    expect(getMonthBarPercent('<5', 56)).toBeNull()
    expect(getMonthBarPercent(56, 56)).toBe(100)
    expect(getMonthBarPercent(28, 56)).toBe(50)
  })

  it('normalizes flat sentinel-api ReportCountRow[] responses without inferring totalObservations', () => {
    const rows: ReportCountRow[] = [
      { dimension: 'total', bucket: 'contributors', observationCount: '3' },
      { dimension: 'status', bucket: 'approved', observationCount: '14' },
      { dimension: 'status', bucket: 'withdrawn', observationCount: '<5' },
      { dimension: 'category', bucket: 'bird', observationCount: '9' },
      { dimension: 'category', bucket: 'other', observationCount: '<5' },
      { dimension: 'month', bucket: '2026-11', observationCount: '18' },
      { dimension: 'month', bucket: '2026-12', observationCount: '<5' },
    ]

    const normalized = normalizeReportPayload(rows, {
      dateFrom: '2026-11-01',
      dateTo: '2026-12-12',
    })

    expect(normalized.totalContributors).toBe(3)
    expect(normalized.totalObservations).toBeUndefined()
    expect(normalized.byStatus.approved).toBe(14)
    expect(normalized.byStatus.withdrawn).toBe('<5')
    expect(normalized.byStatus.rejected).toBe(0)
    expect(normalized.byCategory.bird).toBe(9)
    expect(normalized.byCategory.other).toBe('<5')
    expect(normalized.byMonth).toEqual([
      { month: '2026-11', count: 18 },
      { month: '2026-12', count: '<5' },
    ])
  })

  it('serializes thresholded reports to RFC-4180 CSV while preserving <5 verbatim', () => {
    const csv = serializeReportToCsv(MOCK_REPORT)
    const lines = csv.trim().split('\r\n')

    expect(lines[0]).toBe('section,bucket,count')
    expect(lines).toContain('meta,date_from,2026-09-01')
    expect(lines).toContain('meta,date_to,2026-12-06')
    expect(lines).toContain('total,Contributors (all time),38')
    expect(lines).toContain('status,Approved,71')
    expect(lines).toContain('status,Withdrawn,<5')
    expect(lines).toContain('category,Other,<5')
    expect(lines).toContain('month,2026-12,<5')

    expect(buildReportCsvFilename('2026-09-01', '2026-12-06')).toBe(
      'biomap-leyte-report-2026-09-01-to-2026-12-06.csv',
    )

    const withTotal: ReportSummary = { ...MOCK_REPORT, totalObservations: 124 }
    expect(serializeReportToCsv(withTotal)).toContain('total,Observations in range,124')
  })
})
