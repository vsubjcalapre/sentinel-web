<script setup lang="ts">
import { formatObservationDate, isValidIsoDate } from '~/utils/explore'

const props = withDefaults(
  defineProps<{
    modelValue: string
    label: string
    placeholder?: string
    invalid?: boolean
    disabled?: boolean
    rangeStart?: string
    rangeEnd?: string
    testId?: string
  }>(),
  {
    placeholder: 'Any date',
    invalid: false,
    disabled: false,
    rangeStart: '',
    rangeEnd: '',
    testId: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

interface CalendarCell {
  iso: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
  isSelected: boolean
  isInRange: boolean
  ariaLabel: string
}

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const isOpen = ref(false)

function getLocalTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  if (!isValidIsoDate(iso)) return null
  const [y, m, d] = iso.split('-').map((part) => Number.parseInt(part, 10))
  return { year: y!, month: m! - 1, day: d! }
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const normalized = new Date(Date.UTC(year, monthIndex, day))
  const y = normalized.getUTCFullYear()
  const m = String(normalized.getUTCMonth() + 1).padStart(2, '0')
  const d = String(normalized.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const initialParts = parseIsoParts(props.modelValue) ?? parseIsoParts(getLocalTodayIso())!
const viewYear = ref(initialParts.year)
const viewMonth = ref(initialParts.month)

const todayIso = computed(() => getLocalTodayIso())

const displayValue = computed(() => {
  if (!props.modelValue || !isValidIsoDate(props.modelValue)) return ''
  return formatObservationDate(props.modelValue)
})

const monthHeading = computed(() => `${FULL_MONTHS[viewMonth.value]} ${viewYear.value}`)

const calendarCells = computed<CalendarCell[]>(() => {
  const firstDayOfMonth = new Date(Date.UTC(viewYear.value, viewMonth.value, 1))
  const startWeekday = firstDayOfMonth.getUTCDay()
  const cells: CalendarCell[] = []

  const hasValidRange =
    Boolean(props.rangeStart && props.rangeEnd) &&
    isValidIsoDate(props.rangeStart) &&
    isValidIsoDate(props.rangeEnd) &&
    props.rangeStart <= props.rangeEnd

  for (let i = 0; i < 42; i++) {
    const dayOffset = i - startWeekday + 1
    const dateObj = new Date(Date.UTC(viewYear.value, viewMonth.value, dayOffset))
    const cellYear = dateObj.getUTCFullYear()
    const cellMonth = dateObj.getUTCMonth()
    const cellDay = dateObj.getUTCDate()
    const iso = toIsoDate(cellYear, cellMonth, cellDay)
    const inCurrentMonth = cellYear === viewYear.value && cellMonth === viewMonth.value
    const isSelected = Boolean(props.modelValue) && iso === props.modelValue
    const isInRange =
      hasValidRange && iso > props.rangeStart && iso < props.rangeEnd

    cells.push({
      iso,
      day: cellDay,
      inCurrentMonth,
      isToday: iso === todayIso.value,
      isSelected,
      isInRange,
      ariaLabel: `${cellDay} ${FULL_MONTHS[cellMonth]} ${cellYear}`,
    })
  }

  return cells
})

function syncViewToDate(iso: string) {
  const parts = parseIsoParts(iso) ?? parseIsoParts(todayIso.value)
  if (!parts) return
  viewYear.value = parts.year
  viewMonth.value = parts.month
}

function openPopover() {
  if (props.disabled) return
  syncViewToDate(props.modelValue || props.rangeStart || props.rangeEnd || todayIso.value)
  isOpen.value = true
}

function closePopover(restoreFocus = false) {
  if (!isOpen.value) return
  isOpen.value = false
  if (restoreFocus) {
    triggerRef.value?.focus()
  }
}

function togglePopover() {
  if (isOpen.value) {
    closePopover(false)
  } else {
    openPopover()
  }
}

function stepMonth(delta: number) {
  const next = new Date(Date.UTC(viewYear.value, viewMonth.value + delta, 1))
  viewYear.value = next.getUTCFullYear()
  viewMonth.value = next.getUTCMonth()
}

function selectDate(iso: string) {
  emit('update:modelValue', iso)
  emit('change', iso)
  closePopover(true)
}

function onSelectToday() {
  selectDate(todayIso.value)
}

function onClearDate() {
  emit('update:modelValue', '')
  emit('change', '')
  closePopover(true)
}

function onDocumentPointerDown(event: MouseEvent) {
  if (!isOpen.value || !rootRef.value) return
  const target = event.target as Node | null
  if (target && !rootRef.value.contains(target)) {
    closePopover(false)
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (!isOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closePopover(true)
  }
}

watch(
  () => props.modelValue,
  (next) => {
    if (next && isValidIsoDate(next)) {
      syncViewToDate(next)
    }
  },
)

onMounted(() => {
  document.addEventListener('mousedown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeyDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeyDown)
})
</script>

<template>
  <div ref="rootRef" class="ui-datepicker">
    <span class="ui-datepicker__label">{{ label }}</span>

    <div class="ui-datepicker__anchor">
      <button
        ref="triggerRef"
        type="button"
        class="ui-datepicker__trigger"
        :class="{
          'ui-datepicker__trigger--open': isOpen,
          'ui-datepicker__trigger--invalid': invalid,
          'ui-datepicker__trigger--empty': !displayValue,
        }"
        :disabled="disabled"
        :aria-expanded="isOpen"
        aria-haspopup="dialog"
        :aria-invalid="invalid || undefined"
        :aria-label="displayValue ? `${label}: ${displayValue}` : `${label}: ${placeholder}`"
        :data-testid="testId"
        :data-value="modelValue"
        @click="togglePopover"
      >
        <span class="ui-datepicker__value">
          {{ displayValue || placeholder }}
        </span>
        <svg
          class="ui-datepicker__icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="M3 10h18" />
        </svg>
      </button>

      <div
        v-if="isOpen"
        class="ui-datepicker__popover"
        role="dialog"
        :aria-label="`Choose ${label.toLowerCase()} date`"
        :data-testid="testId ? `${testId}-popover` : 'datepicker-popover'"
      >
        <div class="ui-datepicker__header">
          <button
            type="button"
            class="ui-datepicker__nav"
            aria-label="Previous month"
            data-testid="datepicker-prev-month"
            @click="stepMonth(-1)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>

          <span class="ui-datepicker__month" data-testid="datepicker-month-label">
            {{ monthHeading }}
          </span>

          <button
            type="button"
            class="ui-datepicker__nav"
            aria-label="Next month"
            data-testid="datepicker-next-month"
            @click="stepMonth(1)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>

        <div class="ui-datepicker__weekdays" aria-hidden="true">
          <span v-for="day in WEEKDAYS" :key="day" class="ui-datepicker__weekday">
            {{ day }}
          </span>
        </div>

        <div class="ui-datepicker__grid" role="grid">
          <button
            v-for="cell in calendarCells"
            :key="cell.iso"
            type="button"
            class="ui-datepicker__day"
            :class="{
              'ui-datepicker__day--outside': !cell.inCurrentMonth,
              'ui-datepicker__day--today': cell.isToday,
              'ui-datepicker__day--selected': cell.isSelected,
              'ui-datepicker__day--in-range': cell.isInRange,
            }"
            :aria-label="cell.ariaLabel"
            :aria-pressed="cell.isSelected"
            :data-date="cell.iso"
            @click="selectDate(cell.iso)"
          >
            {{ cell.day }}
          </button>
        </div>

        <div class="ui-datepicker__footer">
          <button
            type="button"
            class="ui-datepicker__footer-btn"
            data-testid="datepicker-today-btn"
            @click="onSelectToday"
          >
            Today
          </button>
          <button
            v-if="modelValue"
            type="button"
            class="ui-datepicker__footer-btn ui-datepicker__footer-btn--muted"
            data-testid="datepicker-clear-btn"
            @click="onClearDate"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ui-datepicker {
  align-items: center;
  display: inline-flex;
  gap: var(--bm-space-2);
}

.ui-datepicker__label {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-xs);
  font-weight: 600;
}

.ui-datepicker__anchor {
  position: relative;
}

.ui-datepicker__trigger {
  align-items: center;
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  box-shadow: 0 1px 0 var(--bm-lip-card);
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-variant-numeric: tabular-nums;
  gap: var(--bm-space-3);
  justify-content: space-between;
  min-width: 9.25rem;
  padding: 0.45rem 0.75rem;
  transition: border-color var(--bm-transition-fast), background-color var(--bm-transition-fast),
    box-shadow var(--bm-transition-fast);
  white-space: nowrap;
}

.ui-datepicker__trigger:hover:not(:disabled) {
  background-color: var(--bm-bg-card-hover);
  border-color: var(--bm-border-strong);
}

.ui-datepicker__trigger--open,
.ui-datepicker__trigger:focus-visible {
  border-color: var(--bm-brand-primary);
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.ui-datepicker__trigger--invalid {
  border-color: var(--bm-status-danger);
}

.ui-datepicker__trigger--empty .ui-datepicker__value {
  color: var(--bm-ink-muted);
}

.ui-datepicker__value {
  white-space: nowrap;
}

.ui-datepicker__icon {
  color: var(--bm-ink-secondary);
  flex-shrink: 0;
  height: 1rem;
  width: 1rem;
}

.ui-datepicker__popover {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-floating);
  margin-top: var(--bm-space-2);
  padding: var(--bm-space-4);
  position: absolute;
  right: 0;
  top: 100%;
  width: 18.5rem;
  z-index: 500;
}

.ui-datepicker__header {
  align-items: center;
  display: flex;
  justify-content: space-between;
  margin-bottom: var(--bm-space-3);
}

.ui-datepicker__month {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-lg);
  font-weight: 500;
  letter-spacing: -0.01em;
}

.ui-datepicker__nav {
  align-items: center;
  background-color: transparent;
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-sm);
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  height: 1.875rem;
  justify-content: center;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast);
  width: 1.875rem;
}

.ui-datepicker__nav:hover {
  background-color: var(--bm-bg-subtle);
  border-color: var(--bm-border-strong);
}

.ui-datepicker__nav:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.ui-datepicker__nav svg {
  height: 0.95rem;
  width: 0.95rem;
}

.ui-datepicker__weekdays {
  display: grid;
  gap: 0.125rem;
  grid-template-columns: repeat(7, 1fr);
  margin-bottom: var(--bm-space-1);
}

.ui-datepicker__weekday {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  padding-block: var(--bm-space-1);
  text-align: center;
}

.ui-datepicker__grid {
  display: grid;
  gap: 0.125rem;
  grid-template-columns: repeat(7, 1fr);
}

.ui-datepicker__day {
  align-items: center;
  background-color: transparent;
  border: 1.5px solid transparent;
  border-radius: var(--bm-radius-sm);
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  height: 2.125rem;
  justify-content: center;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast),
    color var(--bm-transition-fast);
}

.ui-datepicker__day:hover {
  background-color: var(--bm-bg-subtle);
}

.ui-datepicker__day:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: -2px;
}

.ui-datepicker__day--outside {
  color: var(--bm-ink-muted);
  opacity: 0.5;
}

.ui-datepicker__day--in-range {
  background-color: var(--bm-bg-subtle);
}

.ui-datepicker__day--today {
  border-color: var(--bm-cta-gold);
  font-weight: 700;
}

.ui-datepicker__day--selected,
.ui-datepicker__day--selected:hover {
  background-color: var(--bm-brand-primary);
  border-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
  font-weight: 600;
}

.ui-datepicker__footer {
  align-items: center;
  border-top: 1px solid var(--bm-border-hairline);
  display: flex;
  justify-content: space-between;
  margin-top: var(--bm-space-3);
  padding-top: var(--bm-space-2);
}

.ui-datepicker__footer-btn {
  background: transparent;
  border: none;
  border-radius: var(--bm-radius-sm);
  color: var(--bm-brand-primary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  padding: var(--bm-space-1) var(--bm-space-2);
  transition: background-color var(--bm-transition-fast);
}

.ui-datepicker__footer-btn:hover {
  background-color: var(--bm-bg-subtle);
}

.ui-datepicker__footer-btn--muted {
  color: var(--bm-ink-secondary);
}

@media (max-width: 600px) {
  .ui-datepicker__popover {
    left: 0;
    right: auto;
    width: 17rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-datepicker__trigger,
  .ui-datepicker__nav,
  .ui-datepicker__day,
  .ui-datepicker__footer-btn {
    transition-duration: 0.01ms;
  }
}
</style>
