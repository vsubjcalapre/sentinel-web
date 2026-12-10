<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'

const props = defineProps<{
  open: boolean
  observationTitle: string
  isSubmitting: boolean
  errorMessage: string | null
}>()

const emit = defineEmits<{
  close: []
  confirm: []
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !props.isSubmitting) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div
    v-if="open"
    class="bm-modal-backdrop"
    data-testid="withdraw-modal-backdrop"
    @click.self="!isSubmitting && emit('close')"
  >
    <div
      class="bm-modal bm-withdraw-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-modal-title"
      data-testid="withdraw-modal"
    >
      <div class="bm-modal__header">
        <div>
          <h2 id="withdraw-modal-title" class="bm-modal__title">Withdraw this observation?</h2>
          <p class="bm-withdraw-modal__subtitle">
            <strong>{{ observationTitle }}</strong> will be removed from the Review Queue and will
            not be reviewed or published.
          </p>
        </div>
        <button
          type="button"
          class="bm-withdraw-modal__close"
          aria-label="Close confirmation dialog"
          :disabled="isSubmitting"
          @click="emit('close')"
        >
          ×
        </button>
      </div>

      <div class="bm-withdraw-modal__body">
        <p class="bm-withdraw-modal__retention">
          Withdrawn observations cannot be resubmitted and are permanently deleted 90 days after
          withdrawal, along with their photos and AI Analysis.
        </p>

        <UiCallout
          v-if="errorMessage"
          tone="danger"
          title="Could not withdraw observation"
          data-testid="withdraw-modal-error"
        >
          {{ errorMessage }}
        </UiCallout>
      </div>

      <div class="bm-withdraw-modal__actions">
        <UiButton
          variant="secondary"
          :disabled="isSubmitting"
          data-testid="withdraw-cancel-btn"
          @click="emit('close')"
        >
          Keep observation
        </UiButton>
        <UiButton
          variant="bark"
          class="bm-withdraw-modal__confirm-btn"
          :loading="isSubmitting"
          data-testid="withdraw-confirm-btn"
          @click="emit('confirm')"
        >
          Withdraw observation
        </UiButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bm-withdraw-modal {
  max-width: 480px;
}

.bm-withdraw-modal__subtitle {
  margin: 0.45rem 0 0;
  color: var(--bm-ink-muted);
  font-size: 0.92rem;
  line-height: 1.5;
}

.bm-withdraw-modal__close {
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-surface);
  color: var(--bm-ink-muted);
  width: 2rem;
  height: 2rem;
  border-radius: var(--bm-radius-sm);
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}

.bm-withdraw-modal__close:hover:not(:disabled) {
  color: var(--bm-ink-primary);
  border-color: var(--bm-border-strong);
}

.bm-withdraw-modal__close:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-withdraw-modal__close:active:not(:disabled) {
  transform: translateY(1px);
}

.bm-withdraw-modal__body {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-top: 1rem;
}

.bm-withdraw-modal__retention {
  margin: 0;
  padding: 0.75rem 0.9rem;
  border-radius: var(--bm-radius-sm);
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  font-size: 0.86rem;
  line-height: 1.5;
}

.bm-withdraw-modal__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 0.65rem;
  margin-top: 1.25rem;
}

.bm-withdraw-modal__confirm-btn {
  background: var(--bm-status-danger);
  border-color: var(--bm-status-danger);
}

.bm-withdraw-modal__confirm-btn:hover:not(:disabled) {
  background: var(--bm-status-danger-hover);
  border-color: var(--bm-status-danger-hover);
}
</style>
