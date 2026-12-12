import type {
  ObservationStatus,
  ReportCountRow,
  ReportSummary,
  TaxonCategory,
  ThresholdedCount,
} from '~/types/api'
import { isValidIsoDate } from '~/utils/explore'

export const REPORT_STATUS_ORDER: readonly ObservationStatus[] = [
  'approved',
  'pending',
  'claimed',
  'needs_changes',
  'rejected',
  'withdrawn',
] as const

export const REPORT_STATUS_LABELS: Record<ObservationStatus, string> = {
  approved: 'Approved',
  pending: 'Submitted',
  claimed: 'Under Review',
  needs_changes: 'Needs Changes',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
}

export const REPORT_CATEGORY_ORDER: readonly TaxonCategory[] = [
  'bird',
  'mammal',
  'reptile',
  'amphibian',
  'insect',
  'other',
] as const

export const REPORT_CATEGORY_LABELS: Record<TaxonCategory, string> = {
  bird: 'Birds',
  mammal: 'Mammals',
  reptile: 'Reptiles',
  amphibian: 'Amphibians',
  insect: 'Insects',
  other: 'Other',
}

export type ReportDatePresetKey = '30d' | '90d' | 'ytd'

export const REPORT_DATE_PRESETS: ReadonlyArray<{
  key: ReportDatePresetKey
  label: string
}> = [
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'ytd', label: 'Year to date' },
]

export function getManilaTodayIso(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return formatter.format(now)
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate
  const [y, m, d] = isoDate.split('-').map((part) => Number.parseInt(part, 10))
  const date = new Date(Date.UTC(y!, m! - 1, d! + deltaDays))
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getPresetDateRange(
  preset: ReportDatePresetKey,
  todayIso: string = getManilaTodayIso(),
): { dateFrom: string; dateTo: string } {
  if (preset === '30d') {
    return { dateFrom: shiftIsoDate(todayIso, -29), dateTo: todayIso }
  }
  if (preset === 'ytd') {
    const year = todayIso.slice(0, 4)
    return { dateFrom: `${year}-01-01`, dateTo: todayIso }
  }
  return { dateFrom: shiftIsoDate(todayIso, -89), dateTo: todayIso }
}

export function getDefaultReportDateRange(
  todayIso: string = getManilaTodayIso(),
): { dateFrom: string; dateTo: string } {
  return getPresetDateRange('90d', todayIso)
}

export function validateReportDateRange(
  dateFrom: string,
  dateTo: string,
): string | null {
  if (!isValidIsoDate(dateFrom) || !isValidIsoDate(dateTo)) {
    return 'Choose both a valid start date and end date (YYYY-MM-DD).'
  }
  if (dateFrom > dateTo) {
    return 'Start date must be on or before the end date.'
  }
  return null
}

export function isSuppressedCount(value: ThresholdedCount): value is '<5' {
  return value === '<5'
}

export function formatThresholdedCount(value: ThresholdedCount): string {
  if (value === '<5') return '<5'
  return new Intl.NumberFormat('en-US').format(value)
}

export function parseThresholdedCount(
  raw: string | number | null | undefined,
  options: { allowSmallExact?: boolean } = {},
): ThresholdedCount {
  if (raw === '<5') return '<5'
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw === 0) return 0
    if (!options.allowSmallExact && raw > 0 && raw < 5) return '<5'
    return Math.max(0, Math.floor(raw))
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed === '<5') return '<5'
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10)
      if (parsed === 0) return 0
      if (!options.allowSmallExact && parsed > 0 && parsed < 5) return '<5'
      return parsed
    }
  }
  return 0
}

function createEmptyStatusMap(): Record<ObservationStatus, ThresholdedCount> {
  return {
    pending: 0,
    claimed: 0,
    needs_changes: 0,
    approved: 0,
    rejected: 0,
    withdrawn: 0,
  }
}

function createEmptyCategoryMap(): Record<TaxonCategory, ThresholdedCount> {
  return {
    bird: 0,
    mammal: 0,
    reptile: 0,
    amphibian: 0,
    insect: 0,
    other: 0,
  }
}

/**
 * Normalizes either the structured `ReportSummary` wire payload or the flat
 * `ReportCountRow[]` output from `sentinel-api`'s `report_observation_counts`.
 */
export function normalizeReportPayload(
  payload: ReportSummary | ReportCountRow[],
  fallbackRange: { dateFrom: string; dateTo: string },
): ReportSummary {
  if (Array.isArray(payload)) {
    const byStatus = createEmptyStatusMap()
    const byCategory = createEmptyCategoryMap()
    const byMonth: Array<{ month: string; count: ThresholdedCount }> = []
    let totalContributors: ThresholdedCount = 0
    let totalObservations: ThresholdedCount | undefined

    for (const row of payload) {
      if (row.dimension === 'status' && row.bucket in byStatus) {
        byStatus[row.bucket as ObservationStatus] = parseThresholdedCount(row.observationCount)
      } else if (row.dimension === 'category' && row.bucket in byCategory) {
        byCategory[row.bucket as TaxonCategory] = parseThresholdedCount(row.observationCount)
      } else if (row.dimension === 'month' && row.bucket) {
        byMonth.push({
          month: row.bucket,
          count: parseThresholdedCount(row.observationCount),
        })
      } else if (row.dimension === 'total' && row.bucket === 'contributors') {
        totalContributors = parseThresholdedCount(row.observationCount, { allowSmallExact: true })
      } else if (row.dimension === 'total' && row.bucket === 'observations') {
        totalObservations = parseThresholdedCount(row.observationCount)
      }
    }

    byMonth.sort((a, b) => a.month.localeCompare(b.month))

    return {
      dateFrom: fallbackRange.dateFrom,
      dateTo: fallbackRange.dateTo,
      totalContributors,
      ...(totalObservations !== undefined ? { totalObservations } : {}),
      byStatus,
      byCategory,
      byMonth,
    }
  }

  const byStatus = createEmptyStatusMap()
  for (const status of REPORT_STATUS_ORDER) {
    byStatus[status] = parseThresholdedCount(payload.byStatus?.[status])
  }

  const byCategory = createEmptyCategoryMap()
  for (const category of REPORT_CATEGORY_ORDER) {
    byCategory[category] = parseThresholdedCount(payload.byCategory?.[category])
  }

  const byMonth = Array.isArray(payload.byMonth)
    ? [...payload.byMonth]
        .map((entry) => ({
          month: entry.month,
          count: parseThresholdedCount(entry.count),
        }))
        .sort((a, b) => a.month.localeCompare(b.month))
    : []

  return {
    dateFrom: payload.dateFrom || fallbackRange.dateFrom,
    dateTo: payload.dateTo || fallbackRange.dateTo,
    totalContributors: parseThresholdedCount(payload.totalContributors, { allowSmallExact: true }),
    ...(payload.totalObservations !== undefined
      ? { totalObservations: parseThresholdedCount(payload.totalObservations) }
      : {}),
    byStatus,
    byCategory,
    byMonth,
  }
}

export function formatReportMonth(yyyyMm: string): string {
  const match = yyyyMm.match(/^(\d{4})-(\d{2})$/)
  if (!match) return yyyyMm
  const year = Number.parseInt(match[1]!, 10)
  const monthIndex = Number.parseInt(match[2]!, 10) - 1
  if (monthIndex < 0 || monthIndex > 11) return yyyyMm
  const date = new Date(Date.UTC(year, monthIndex, 1))
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function getMonthBarPercent(
  count: ThresholdedCount,
  maxNumericCount: number,
): number | null {
  if (count === '<5') return null
  if (count <= 0 || maxNumericCount <= 0) return 0
  return Math.max(8, Math.min(100, Math.round((count / maxNumericCount) * 100)))
}

export function getMaxNumericMonthCount(
  byMonth: ReadonlyArray<{ month: string; count: ThresholdedCount }>,
): number {
  let max = 0
  for (const row of byMonth) {
    if (typeof row.count === 'number' && row.count > max) {
      max = row.count
    }
  }
  return max
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value)
  // Neutralize spreadsheet formula triggers while preserving `<5` suppression verbatim.
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildReportCsvFilename(dateFrom: string, dateTo: string): string {
  const safeFrom = isValidIsoDate(dateFrom) ? dateFrom : 'start'
  const safeTo = isValidIsoDate(dateTo) ? dateTo : 'end'
  return `biomap-leyte-report-${safeFrom}-to-${safeTo}.csv`
}

/**
 * Serializes a privacy-thresholded `ReportSummary` into RFC-4180 CSV,
 * strictly preserving `<5` suppression in every exported cell.
 */
export function serializeReportToCsv(report: ReportSummary): string {
  const rows: Array<[string, string, string | number]> = [
    ['section', 'bucket', 'count'],
    ['meta', 'date_from', report.dateFrom],
    ['meta', 'date_to', report.dateTo],
    ['total', 'Contributors (all time)', report.totalContributors],
  ]

  if (report.totalObservations !== undefined) {
    rows.push(['total', 'Observations in range', report.totalObservations])
  }

  for (const status of REPORT_STATUS_ORDER) {
    rows.push(['status', REPORT_STATUS_LABELS[status], report.byStatus[status]])
  }

  for (const category of REPORT_CATEGORY_ORDER) {
    rows.push(['category', REPORT_CATEGORY_LABELS[category], report.byCategory[category]])
  }

  for (const entry of report.byMonth) {
    rows.push(['month', entry.month, entry.count])
  }

  return `${rows.map((cells) => cells.map(escapeCsvCell).join(',')).join('\r\n')}\r\n`
}
