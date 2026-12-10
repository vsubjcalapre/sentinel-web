<script setup lang="ts">
/** Native-checkbox switch (role="switch") for on/off settings such as Sensitive Record. */
defineProps<{
  label: string
  description?: string
  disabled?: boolean
  testId?: string
}>()

const checked = defineModel<boolean>({ default: false })

const id = useId()
const descId = `${id}-desc`
</script>

<template>
  <div class="ui-switch">
    <div class="ui-switch__text">
      <label :for="id" class="ui-switch__label">{{ label }}<slot name="badge" /></label>
      <p v-if="description || $slots.default" :id="descId" class="ui-switch__desc">
        <slot>{{ description }}</slot>
      </p>
    </div>
    <input
      :id="id"
      v-model="checked"
      type="checkbox"
      role="switch"
      class="ui-switch__input"
      :aria-checked="checked"
      :aria-describedby="description || $slots.default ? descId : undefined"
      :disabled="disabled"
      :data-testid="testId"
    />
  </div>
</template>

<style scoped>
.ui-switch {
  align-items: flex-start;
  display: flex;
  gap: var(--bm-space-4);
  justify-content: space-between;
}

.ui-switch__text {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.ui-switch__label {
  align-items: center;
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  gap: var(--bm-space-2);
}

.ui-switch__desc {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
}

.ui-switch__input {
  appearance: none;
  background-color: var(--bm-switch-track-off);
  border-radius: var(--bm-radius-pill);
  cursor: pointer;
  flex-shrink: 0;
  height: 1.75rem;
  margin: 0;
  position: relative;
  transition: background-color var(--bm-transition-fast);
  width: 3.125rem;
}

.ui-switch__input::after {
  background-color: var(--bm-bg-surface);
  border-radius: 50%;
  box-shadow: var(--bm-shadow-control);
  content: '';
  height: 1.375rem;
  left: 0.1875rem;
  position: absolute;
  top: 0.1875rem;
  transition: transform var(--bm-transition-fast), background-color var(--bm-transition-fast);
  width: 1.375rem;
}

.ui-switch__input:checked {
  background-color: var(--bm-brand-primary);
}

.ui-switch__input:checked::after {
  background-color: var(--bm-cta-gold);
  transform: translateX(1.375rem);
}

.ui-switch__input:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.ui-switch__input:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>
