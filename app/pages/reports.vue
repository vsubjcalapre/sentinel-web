<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiDatePicker from '~/components/ui/DatePicker.vue'
import type { ReportCountRow, ReportSummary } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { isValidIsoDate } from '~/utils/explore'
import {
  REPORT_CATEGORY_LABELS,
  REPORT_CATEGORY_ORDER,
  REPORT_DATE_PRESETS,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_ORDER,
  buildReportCsvFilename,
  formatReportMonth,
  formatThresholdedCount,
  getDefaultReportDateRange,
  getMaxNumericMonthCount,
  getMonthBarPercent,
  getPresetDateRange,
  isSuppressedCount,
  normalizeReportPayload,
  serializeReportToCsv,
  validateReportDateRange,
  type ReportDatePresetKey,
} from '~/utils/reports'

definePageMeta({
  layout: 'workspace',
  requiredRoles: ['administrator'],
})

useHead({
  title: 'Reports',
})

const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const api = useApiClient()
const auth = useAuthSession()

const defaultRange = getDefaultReportDateRange()
const initialFrom =
  typeof route.query.date_from === 'string' && isValidIsoDate(route.query.date_from)
    ? route.query.date_from
    : defaultRange.dateFrom
const initialTo =
  typeof route.query.date_to === 'string' && isValidIsoDate(route.query.date_to)
    ? route.query.date_to
    : defaultRange.dateTo

const dateFrom = ref<string>(initialFrom)
const dateTo = ref<string>(initialTo)

const report = ref<ReportSummary | null>(null)
const isLoading = ref(false)
const loadError = ref<string | null>(null)
const rangeError = ref<string | null>(null)
const isExporting = ref(false)
const exportFeedback = ref<{ tone: 'info' | 'danger'; title: string; message: string } | null>(
  null,
)

const isMockMode = computed(() => api.mode === 'mock')

const activePreset = computed<ReportDatePresetKey | null>(() => {
  for (const preset of REPORT_DATE_PRESETS) {
    const range = getPresetDateRange(preset.key)
    if (range.dateFrom === dateFrom.value && range.dateTo === dateTo.value) {
      return preset.key
    }
  }
  return null
})

const maxMonthCount = computed(() =>
  report.value ? getMaxNumericMonthCount(report.value.byMonth) : 0,
)

const statusRows = computed(() => {
  if (!report.value) return []
  return REPORT_STATUS_ORDER.map((status) => ({
    key: status,
    label: REPORT_STATUS_LABELS[status],
    value: report.value!.byStatus[status],
  }))
})

const categoryRows = computed(() => {
  if (!report.value) return []
  return REPORT_CATEGORY_ORDER.map((category) => ({
    key: category,
    label: REPORT_CATEGORY_LABELS[category],
    value: report.value!.byCategory[category],
  }))
})

const monthRows = computed(() => {
  if (!report.value) return []
  return report.value.byMonth.map((entry) => ({
    month: entry.month,
    label: formatReportMonth(entry.month),
    value: entry.count,
    barPercent: getMonthBarPercent(entry.count, maxMonthCount.value),
  }))
})

const hasTotalObservations = computed(
  () => report.value !== null && report.value.totalObservations !== undefined,
)

async function syncRangeToUrl() {
  const currentFrom = typeof route.query.date_from === 'string' ? route.query.date_from : ''
  const currentTo = typeof route.query.date_to === 'string' ? route.query.date_to : ''
  if (currentFrom === dateFrom.value && currentTo === dateTo.value) return

  await router.replace({
    query: {
      ...route.query,
      date_from: dateFrom.value,
      date_to: dateTo.value,
    },
  })
}

async function fetchReport() {
  const validationMessage = validateReportDateRange(dateFrom.value, dateTo.value)
  if (validationMessage) {
    rangeError.value = validationMessage
    return
  }

  rangeError.value = null
  loadError.value = null
  isLoading.value = true

  try {
    await syncRangeToUrl()
    const response = await api.get<ReportSummary | ReportCountRow[]>('/v1/reports', {
      query: {
        date_from: dateFrom.value,
        date_to: dateTo.value,
      },
    })
    report.value = normalizeReportPayload(response.data, {
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
    })
  } catch (error) {
    loadError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Unable to load the report for this date range.'
  } finally {
    isLoading.value = false
  }
}

function applyPreset(preset: ReportDatePresetKey) {
  const range = getPresetDateRange(preset)
  dateFrom.value = range.dateFrom
  dateTo.value = range.dateTo
  exportFeedback.value = null
  void fetchReport()
}

function handleDateChange() {
  exportFeedback.value = null
  const validationMessage = validateReportDateRange(dateFrom.value, dateTo.value)
  if (validationMessage) {
    rangeError.value = validationMessage
    return
  }
  void fetchReport()
}

function triggerCsvDownload(csvContent: string, filename: string) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(objectUrl)
}

async function tryFetchServerCsv(from: string, to: string): Promise<string | null> {
  if (api.mode === 'mock') return null
  const baseUrl = String(config.public.apiBaseUrl ?? '').replace(/\/+$/, '')
  if (!baseUrl) return null

  const params = new URLSearchParams({ date_from: from, date_to: to })
  const url = `${baseUrl}/v1/reports/export.csv?${params.toString()}`
  const headers: Record<string, string> = { Accept: 'text/csv' }
  const token = auth.accessToken.value
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(url, { method: 'GET', headers })
  if (response.ok) {
    return response.text()
  }
  if (response.status === 404 || response.status === 405 || response.status === 501) {
    return null
  }
  throw new Error(`CSV export failed with status ${response.status}.`)
}

async function handleExportCsv() {
  if (!report.value || isExporting.value) return

  isExporting.value = true
  exportFeedback.value = null
  const filename = buildReportCsvFilename(report.value.dateFrom, report.value.dateTo)

  try {
    const serverCsv = await tryFetchServerCsv(report.value.dateFrom, report.value.dateTo)
    const csvText = serverCsv ?? serializeReportToCsv(report.value)
    triggerCsvDownload(csvText, filename)
    exportFeedback.value = {
      tone: 'info',
      title: 'CSV export downloaded',
      message: `Saved ${filename} with all “<5” privacy thresholds preserved.`,
    }
  } catch (error) {
    exportFeedback.value = {
      tone: 'danger',
      title: 'Could not export CSV',
      message:
        error instanceof Error
          ? error.message
          : 'Unable to export the report right now. Please try again.',
    }
  } finally {
    isExporting.value = false
  }
}

onMounted(() => {
  void fetchReport()
})
</script>

<template>
  <div class="bm-reports-page" data-testid="reports-page">
    <header class="bm-reports-header">
      <div class="bm-reports-header__copy">
        <h1 class="bm-reports-header__title">Reports</h1>
        <p class="bm-reports-header__subtitle">
          Counts for the dates you pick. Any breakdown count under 5 shows as “&lt;5” to protect
          people.
        </p>
      </div>

      <div class="bm-reports-controls">
        <div class="bm-reports-pickers">
          <div class="bm-reports-picker-field">
            <span class="bm-reports-picker-label">From</span>
            <UiDatePicker
              v-model="dateFrom"
              label="Report start date"
              placeholder="Start date"
              :invalid="Boolean(rangeError)"
              :range-start="dateFrom"
              :range-end="dateTo"
              test-id="report-date-from"
              @change="handleDateChange"
            />
          </div>

          <div class="bm-reports-picker-field">
            <span class="bm-reports-picker-label">To</span>
            <UiDatePicker
              v-model="dateTo"
              label="Report end date"
              placeholder="End date"
              :invalid="Boolean(rangeError)"
              :range-start="dateFrom"
              :range-end="dateTo"
              test-id="report-date-to"
              @change="handleDateChange"
            />
          </div>
        </div>

        <UiButton
          variant="bark"
          :disabled="!report || isLoading || Boolean(rangeError)"
          :loading="isExporting"
          data-testid="export-csv-btn"
          @click="handleExportCsv"
        >
          Export CSV
        </UiButton>
      </div>
    </header>

    <div class="bm-reports-subbar">
      <div class="bm-reports-presets" role="group" aria-label="Quick date ranges">
        <button
          v-for="preset in REPORT_DATE_PRESETS"
          :key="preset.key"
          type="button"
          class="bm-reports-preset"
          :class="{ 'is-active': activePreset === preset.key }"
          :aria-pressed="activePreset === preset.key"
          :data-testid="`preset-${preset.key}`"
          @click="applyPreset(preset.key)"
        >
          {{ preset.label }}
        </button>
      </div>

      <span
        v-if="isMockMode"
        class="bm-reports-sample-badge"
        data-testid="reports-sample-badge"
      >
        Sample figures (not real data)
      </span>
    </div>

    <UiCallout
      v-if="rangeError"
      tone="warning"
      title="Check the date range"
      class="bm-reports-banner"
      data-testid="reports-range-error"
    >
      {{ rangeError }}
    </UiCallout>

    <UiCallout
      v-if="exportFeedback"
      :tone="exportFeedback.tone"
      :title="exportFeedback.title"
      class="bm-reports-banner"
      data-testid="reports-export-banner"
    >
      <div class="bm-reports-banner__row">
        <span>{{ exportFeedback.message }}</span>
        <button
          type="button"
          class="bm-reports-banner__dismiss"
          aria-label="Dismiss notice"
          @click="exportFeedback = null"
        >
          Dismiss
        </button>
      </div>
    </UiCallout>

    <UiCallout
      v-if="loadError"
      tone="danger"
      title="Could not load report"
      class="bm-reports-banner"
      data-testid="reports-load-error"
    >
      <div class="bm-reports-banner__row">
        <span>{{ loadError }}</span>
        <UiButton variant="secondary" size="sm" @click="fetchReport()">Try again</UiButton>
      </div>
    </UiCallout>

    <div
      v-else-if="isLoading && !report"
      class="bm-reports-skeleton"
      data-testid="reports-loading"
      aria-label="Loading report"
    >
      <div class="bm-reports-kpi-grid">
        <div class="bm-reports-skeleton-card" aria-hidden="true" />
        <div class="bm-reports-skeleton-card" aria-hidden="true" />
      </div>
      <div class="bm-reports-tables-grid">
        <div class="bm-reports-skeleton-table" aria-hidden="true" />
        <div class="bm-reports-skeleton-table" aria-hidden="true" />
        <div class="bm-reports-skeleton-table" aria-hidden="true" />
      </div>
    </div>

    <template v-else-if="report">
      <section
        class="bm-reports-kpi-grid"
        :class="{ 'bm-reports-kpi-grid--three': hasTotalObservations }"
        aria-label="Summary figures"
      >
        <div class="bm-reports-kpi bm-reports-kpi--dark" data-testid="kpi-contributors">
          <p class="bm-reports-kpi__label">Contributors (all time)</p>
          <p class="bm-reports-kpi__value">
            {{ formatThresholdedCount(report.totalContributors) }}
          </p>
        </div>

        <div
          v-if="hasTotalObservations && report.totalObservations !== undefined"
          class="bm-reports-kpi"
          data-testid="kpi-total-observations"
        >
          <p class="bm-reports-kpi__label">Observations in range</p>
          <p class="bm-reports-kpi__value">
            {{ formatThresholdedCount(report.totalObservations) }}
          </p>
        </div>

        <div class="bm-reports-kpi" data-testid="kpi-approved">
          <p class="bm-reports-kpi__label">Approved in range</p>
          <p
            class="bm-reports-kpi__value"
            :aria-label="
              isSuppressedCount(report.byStatus.approved)
                ? 'Fewer than 5 (suppressed for privacy)'
                : undefined
            "
          >
            {{ formatThresholdedCount(report.byStatus.approved) }}
          </p>
        </div>
      </section>

      <section class="bm-reports-tables-grid" aria-label="Breakdown tables">
        <article class="bm-reports-panel" data-testid="table-by-status">
          <h2 class="bm-reports-panel__title">By status</h2>
          <table class="bm-reports-table">
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col" class="bm-reports-table__num">Count</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in statusRows" :key="row.key" :data-testid="`status-row-${row.key}`">
                <td>{{ row.label }}</td>
                <td class="bm-reports-table__num">
                  <span
                    v-if="isSuppressedCount(row.value)"
                    class="bm-reports-suppressed"
                    aria-label="Fewer than 5 (suppressed for privacy)"
                    data-testid="suppressed-count"
                  >
                    &lt;5
                  </span>
                  <span v-else>{{ formatThresholdedCount(row.value) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </article>

        <article class="bm-reports-panel" data-testid="table-by-category">
          <h2 class="bm-reports-panel__title">By category</h2>
          <table class="bm-reports-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col" class="bm-reports-table__num">Count</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in categoryRows"
                :key="row.key"
                :data-testid="`category-row-${row.key}`"
              >
                <td>{{ row.label }}</td>
                <td class="bm-reports-table__num">
                  <span
                    v-if="isSuppressedCount(row.value)"
                    class="bm-reports-suppressed"
                    aria-label="Fewer than 5 (suppressed for privacy)"
                    data-testid="suppressed-count"
                  >
                    &lt;5
                  </span>
                  <span v-else>{{ formatThresholdedCount(row.value) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </article>

        <article class="bm-reports-panel" data-testid="table-by-month">
          <h2 class="bm-reports-panel__title">By month</h2>

          <p
            v-if="monthRows.length === 0"
            class="bm-reports-empty-months"
            data-testid="months-empty"
          >
            No observations recorded in this date range.
          </p>

          <table v-else class="bm-reports-table bm-reports-table--months">
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Volume</th>
                <th scope="col" class="bm-reports-table__num">Count</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in monthRows" :key="row.month" :data-testid="`month-row-${row.month}`">
                <td class="bm-reports-month-label">{{ row.label }}</td>
                <td class="bm-reports-bar-cell">
                  <div
                    v-if="row.barPercent === null"
                    class="bm-reports-bar-track bm-reports-bar-track--suppressed"
                    data-testid="month-bar-suppressed"
                  >
                    <span class="bm-sr-only">Suppressed (fewer than 5)</span>
                  </div>
                  <div v-else class="bm-reports-bar-track">
                    <div
                      class="bm-reports-bar-fill"
                      :style="{ width: `${row.barPercent}%` }"
                      data-testid="month-bar-fill"
                    />
                  </div>
                </td>
                <td class="bm-reports-table__num">
                  <span
                    v-if="isSuppressedCount(row.value)"
                    class="bm-reports-suppressed"
                    aria-label="Fewer than 5 (suppressed for privacy)"
                    data-testid="suppressed-count"
                  >
                    &lt;5
                  </span>
                  <span v-else>{{ formatThresholdedCount(row.value) }}</span>
                </td>
              </tr>
            </tbody>
          </table>

          <p class="bm-reports-panel__footnote">
            Counts use Asia/Manila observation dates. The CSV export holds the same tables with all
            “&lt;5” suppressions intact.
          </p>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.bm-reports-page {
  margin-inline: auto;
  max-width: var(--bm-container-max);
  padding: var(--bm-space-8) var(--bm-space-6) var(--bm-space-12);
  width: 100%;
}

.bm-reports-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-5);
  margin-bottom: var(--bm-space-4);
}

.bm-reports-header__copy {
  min-width: 0;
  max-width: 34rem;
}

.bm-reports-header__title {
  font-size: var(--bm-text-2xl);
  line-height: var(--bm-leading-tight);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-reports-header__subtitle {
  margin-top: var(--bm-space-2);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-base);
  line-height: var(--bm-leading-normal);
}

.bm-reports-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-reports-pickers {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-reports-picker-field {
  display: inline-flex;
  align-items: center;
  gap: var(--bm-space-2);
}

.bm-reports-picker-label {
  font-size: var(--bm-text-sm);
  font-weight: 600;
  color: var(--bm-ink-secondary);
}

.bm-reports-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-bottom: var(--bm-space-5);
}

.bm-reports-presets {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-reports-preset {
  display: inline-flex;
  align-items: center;
  min-height: 2.25rem;
  padding: 0 var(--bm-space-3);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  background: var(--bm-bg-surface);
  color: var(--bm-ink-secondary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-reports-preset:hover {
  background: var(--bm-bg-card-hover);
  border-color: var(--bm-border-strong);
  color: var(--bm-ink-primary);
}

.bm-reports-preset:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-reports-preset.is-active {
  background: var(--bm-brand-primary);
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-reports-sample-badge {
  display: inline-flex;
  align-items: center;
  padding: var(--bm-space-1) var(--bm-space-3);
  border-radius: var(--bm-radius-pill);
  background: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-xs);
  font-weight: 600;
}

.bm-reports-banner {
  margin-bottom: var(--bm-space-5);
}

.bm-reports-banner__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-reports-banner__dismiss {
  border: 0;
  background: transparent;
  color: inherit;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
  padding: var(--bm-space-1) var(--bm-space-2);
}

.bm-reports-banner__dismiss:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-reports-kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--bm-space-4);
  margin-bottom: var(--bm-space-6);
}

.bm-reports-kpi-grid--three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.bm-reports-kpi {
  background: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  padding: var(--bm-space-5) var(--bm-space-6);
  min-width: 0;
}

.bm-reports-kpi--dark {
  background: var(--bm-bg-dark);
  border-color: var(--bm-bg-dark-deep);
  color: var(--bm-ink-inverse);
}

.bm-reports-kpi__label {
  font-size: var(--bm-text-sm);
  font-weight: 600;
  color: var(--bm-ink-secondary);
}

.bm-reports-kpi--dark .bm-reports-kpi__label {
  color: var(--bm-ink-inverse-muted);
}

.bm-reports-kpi__value {
  margin-top: var(--bm-space-2);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-3xl);
  font-weight: 700;
  line-height: var(--bm-leading-tight);
  font-variant-numeric: tabular-nums;
  color: var(--bm-ink-primary);
}

.bm-reports-kpi--dark .bm-reports-kpi__value {
  color: var(--bm-ink-inverse);
}

.bm-reports-tables-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--bm-space-5);
  align-items: start;
}

.bm-reports-panel {
  background: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  padding: var(--bm-space-5);
  min-width: 0;
}

.bm-reports-panel__title {
  font-size: var(--bm-text-xl);
  line-height: var(--bm-leading-snug);
  margin-bottom: var(--bm-space-4);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-reports-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--bm-text-sm);
}

.bm-reports-table th {
  text-align: left;
  font-weight: 600;
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
  padding: 0 0 var(--bm-space-2);
  border-bottom: 1px solid var(--bm-border-subtle);
}

.bm-reports-table td {
  padding: var(--bm-space-3) 0;
  border-bottom: 1px solid var(--bm-border-hairline);
  color: var(--bm-ink-primary);
  font-weight: 500;
}

.bm-reports-table tbody tr:last-child td {
  border-bottom: 0;
}

.bm-reports-table__num {
  text-align: right;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.bm-reports-suppressed {
  display: inline-flex;
  align-items: center;
  padding: 0.1rem 0.5rem;
  border-radius: var(--bm-radius-pill);
  background: var(--bm-status-planned-soft);
  color: var(--bm-status-planned);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.bm-reports-month-label {
  white-space: nowrap;
  padding-right: var(--bm-space-3);
}

.bm-reports-bar-cell {
  width: 100%;
  padding-inline: var(--bm-space-2);
}

.bm-reports-bar-track {
  height: 0.75rem;
  width: 100%;
  border-radius: var(--bm-radius-sm);
  background: var(--bm-bg-inset);
  overflow: hidden;
}

.bm-reports-bar-track--suppressed {
  background: transparent;
  border: 1px dashed var(--bm-border-strong);
}

.bm-reports-bar-fill {
  height: 100%;
  border-radius: var(--bm-radius-sm);
  background: var(--bm-cta-gold);
}

.bm-reports-empty-months {
  font-size: var(--bm-text-sm);
  color: var(--bm-ink-secondary);
  padding: var(--bm-space-4) 0;
}

.bm-reports-panel__footnote {
  margin-top: var(--bm-space-4);
  padding-top: var(--bm-space-3);
  border-top: 1px solid var(--bm-border-hairline);
  font-size: var(--bm-text-xs);
  color: var(--bm-ink-muted);
  line-height: var(--bm-leading-normal);
}

.bm-reports-skeleton-card,
.bm-reports-skeleton-table {
  border-radius: var(--bm-radius-lg);
  background: var(--bm-bg-subtle);
  animation: bm-reports-pulse 1.4s ease-in-out infinite;
}

.bm-reports-skeleton-card {
  height: 6.5rem;
}

.bm-reports-skeleton-table {
  height: 18rem;
}

@keyframes bm-reports-pulse {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 0.95;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-reports-skeleton-card,
  .bm-reports-skeleton-table {
    animation: none;
    opacity: 0.75;
  }
}

@media (max-width: 1100px) {
  .bm-reports-tables-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .bm-reports-page {
    padding: var(--bm-space-6) var(--bm-space-4) var(--bm-space-10);
  }

  .bm-reports-kpi-grid,
  .bm-reports-kpi-grid--three,
  .bm-reports-tables-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
