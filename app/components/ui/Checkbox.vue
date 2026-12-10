<script setup lang="ts">
/** Native checkbox with a rich label slot and an optional inline error. */
defineProps<{
  error?: string | null
  disabled?: boolean
  testId?: string
}>()

const checked = defineModel<boolean>({ default: false })

const id = useId()
const errorId = `${id}-error`
</script>

<template>
  <div class="ui-checkbox" :class="{ 'ui-checkbox--invalid': Boolean(error) }">
    <input
      :id="id"
      v-model="checked"
      type="checkbox"
      class="ui-checkbox__input"
      :disabled="disabled"
      :aria-invalid="Boolean(error) || undefined"
      :aria-describedby="error ? errorId : undefined"
      :data-testid="testId"
    />
    <label :for="id" class="ui-checkbox__label"><slot /></label>
    <p v-if="error" :id="errorId" class="ui-checkbox__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.ui-checkbox {
  column-gap: var(--bm-space-3);
  display: grid;
  grid-template-columns: auto 1fr;
  row-gap: var(--bm-space-1);
}

.ui-checkbox__input {
  accent-color: var(--bm-brand-primary);
  cursor: pointer;
  height: 1.125rem;
  margin: 0.15rem 0 0;
  width: 1.125rem;
}

.ui-checkbox__input:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.ui-checkbox__input:disabled {
  cursor: not-allowed;
}

.ui-checkbox__label {
  color: var(--bm-ink-primary);
  cursor: pointer;
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.ui-checkbox__error {
  color: var(--bm-status-danger);
  font-size: var(--bm-text-xs);
  font-weight: 500;
  grid-column: 2;
}

.ui-checkbox--invalid .ui-checkbox__input {
  outline: 1px solid var(--bm-status-danger);
  outline-offset: 1px;
}
</style>
