<script setup lang="ts">
/**
 * Labelled form control wrapper. The slot receives `id`, `describedBy` and
 * `invalid` so any native control can wire up its own ARIA.
 */
const props = defineProps<{
  label: string
  hint?: string
  error?: string | null
  required?: boolean
}>()

const id = useId()
const hintId = `${id}-hint`
const errorId = `${id}-error`

const describedBy = computed(
  () =>
    [props.hint ? hintId : null, props.error ? errorId : null].filter(Boolean).join(' ') ||
    undefined,
)
</script>

<template>
  <div class="ui-field" :class="{ 'ui-field--invalid': Boolean(error) }">
    <label class="ui-field__label" :for="id">
      {{ label }}<span v-if="required" class="ui-field__required" aria-hidden="true"> *</span>
    </label>
    <slot :id="id" :described-by="describedBy" :invalid="Boolean(error)" />
    <p v-if="hint" :id="hintId" class="ui-field__hint">
      <slot name="hint">{{ hint }}</slot>
    </p>
    <p v-if="error" :id="errorId" class="ui-field__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.ui-field {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.ui-field__label {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
}

.ui-field__required {
  color: var(--bm-status-danger);
}

.ui-field__hint {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.ui-field__error {
  color: var(--bm-status-danger);
  font-size: var(--bm-text-sm);
  font-weight: 500;
}

.ui-field :slotted(input:not([type='checkbox']):not([type='radio'])),
.ui-field :slotted(select),
.ui-field :slotted(textarea) {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-base);
  min-height: 2.75rem;
  padding: var(--bm-space-2) var(--bm-space-3);
  transition: border-color var(--bm-transition-fast);
  width: 100%;
}

.ui-field :slotted(textarea) {
  min-height: 6.5rem;
  resize: vertical;
}

.ui-field :slotted(:is(input, select, textarea):hover:not(:disabled)) {
  border-color: var(--bm-brand-primary);
}

.ui-field :slotted(:is(input, select, textarea):focus-visible) {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.ui-field :slotted(:is(input, select, textarea):disabled) {
  background-color: var(--bm-bg-canvas);
  cursor: not-allowed;
  opacity: 0.55;
}

.ui-field--invalid :slotted(:is(input, select, textarea)) {
  border-color: var(--bm-status-danger);
}

@media (prefers-reduced-motion: reduce) {
  .ui-field :slotted(*) {
    transition-duration: 0.01ms;
  }
}
</style>
