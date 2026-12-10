<script setup lang="ts" generic="T extends string">
/**
 * Accessible radio group built on native inputs. `modelValue` may be null so a
 * required choice starts unanswered (e.g. first-time Attribution Preference).
 */
defineProps<{
  legend: string
  name: string
  options: readonly { value: T; label: string; description?: string; testId?: string }[]
  error?: string | null
  disabled?: boolean
  layout?: 'stack' | 'inline'
}>()

const selected = defineModel<T | null>({ default: null })

const id = useId()
const errorId = `${id}-error`
</script>

<template>
  <fieldset
    class="ui-radio-group"
    :class="[`ui-radio-group--${layout ?? 'stack'}`, { 'ui-radio-group--invalid': Boolean(error) }]"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend class="ui-radio-group__legend">{{ legend }}</legend>
    <div class="ui-radio-group__options">
      <label
        v-for="option in options"
        :key="option.value"
        class="ui-radio-group__option"
        :class="{ 'ui-radio-group__option--checked': selected === option.value }"
      >
        <input
          v-model="selected"
          type="radio"
          class="ui-radio-group__input"
          :name="name"
          :value="option.value"
          :disabled="disabled"
          :data-testid="option.testId"
        />
        <span class="ui-radio-group__text">
          <span class="ui-radio-group__label">{{ option.label }}</span>
          <span v-if="option.description" class="ui-radio-group__desc">{{ option.description }}</span>
        </span>
      </label>
    </div>
    <p v-if="error" :id="errorId" class="ui-radio-group__error" role="alert">{{ error }}</p>
  </fieldset>
</template>

<style scoped>
.ui-radio-group {
  border: none;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  margin: 0;
  min-width: 0;
  padding: 0;
}

.ui-radio-group__legend {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  margin-bottom: var(--bm-space-2);
  padding: 0;
}

.ui-radio-group__options {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.ui-radio-group--inline .ui-radio-group__options {
  flex-flow: row wrap;
  gap: var(--bm-space-4);
}

.ui-radio-group__option {
  align-items: flex-start;
  cursor: pointer;
  display: flex;
  gap: var(--bm-space-2);
}

.ui-radio-group__input {
  accent-color: var(--bm-brand-primary);
  cursor: pointer;
  height: 1rem;
  margin: 0.2rem 0 0;
  width: 1rem;
}

.ui-radio-group__input:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.ui-radio-group__input:disabled {
  cursor: not-allowed;
}

.ui-radio-group__text {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.ui-radio-group__label {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
}

.ui-radio-group__option--checked .ui-radio-group__label {
  font-weight: 600;
}

.ui-radio-group__desc {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.ui-radio-group__error {
  color: var(--bm-status-danger);
  font-size: var(--bm-text-xs);
  font-weight: 500;
}
</style>
