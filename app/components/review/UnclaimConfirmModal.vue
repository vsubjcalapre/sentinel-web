<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'

const props = defineProps<{
  open: boolean
  observationTitle: string
  claimedByLabel: string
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
    data-testid="unclaim-modal-backdrop"
    @click.self="!isSubmitting && emit('close')"
  >
    <div
      class="bm-modal bm-unclaim-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unclaim-modal-title"
      data-testid="unclaim-modal"
    >
      <div class="bm-modal__header">
        <div class="bm-unclaim-modal__heading">
          <h2 id="unclaim-modal-title" class="bm-modal__title">Release this Claim?</h2>
          <p class="bm-unclaim-modal__subtitle">
            <strong>{{ observationTitle }}</strong> is currently held by
            <strong>{{ claimedByLabel }}</strong>.
          </p>
        </div>
        <button
          type="button"
          class="bm-unclaim-modal__close"
          aria-label="Close confirmation dialog"
          :disabled="isSubmitting"
          @click="emit('close')"
        >
          ×
        </button>
      </div>

      <div class="bm-unclaim-modal__body">
        <p class="bm-unclaim-modal__note">
          Releasing the Claim returns this observation to Submitted in the Review Queue so another
          Reviewer can claim it. This action is recorded in the review history.
        </p>

        <UiCallout
          v-if="errorMessage"
          tone="danger"
          title="Could not release Claim"
          data-testid="unclaim-modal-error"
        >
          {{ errorMessage }}
        </UiCallout>
      </div>

      <div class="bm-unclaim-modal__actions">
        <UiButton
          variant="secondary"
          :disabled="isSubmitting"
          data-testid="unclaim-cancel-btn"
          @click="emit('close')"
        >
          Keep Claim
        </UiButton>
        <UiButton
          variant="bark"
          class="bm-unclaim-modal__confirm-btn"
          :loading="isSubmitting"
          data-testid="unclaim-confirm-btn"
          @click="emit('confirm')"
        >
          Release Claim
        </UiButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bm-unclaim-modal {
  max-width: 30rem;
}

.bm-unclaim-modal__heading {
  min-width: 0;
}

.bm-unclaim-modal__subtitle {
  margin: var(--bm-space-2) 0 0;
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-unclaim-modal__close {
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-surface);
  color: var(--bm-ink-muted);
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--bm-radius-sm);
  font-size: var(--bm-text-lg);
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}

.bm-unclaim-modal__close:hover:not(:disabled) {
  color: var(--bm-ink-primary);
  border-color: var(--bm-border-strong);
}

.bm-unclaim-modal__close:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-unclaim-modal__close:active:not(:disabled) {
  transform: translateY(1px);
}

.bm-unclaim-modal__body {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-4);
}

.bm-unclaim-modal__note {
  margin: 0;
  padding: var(--bm-space-3) var(--bm-space-4);
  border-radius: var(--bm-radius-sm);
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-unclaim-modal__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-5);
}

.bm-unclaim-modal__confirm-btn {
  background: var(--bm-status-danger);
  border-color: var(--bm-status-danger);
}

.bm-unclaim-modal__confirm-btn:hover:not(:disabled) {
  background: var(--bm-status-danger-hover);
  border-color: var(--bm-status-danger-hover);
}
</style>
