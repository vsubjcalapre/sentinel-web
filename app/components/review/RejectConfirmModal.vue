<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'

const props = defineProps<{
  open: boolean
  observationTitle: string
  reason: string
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
    data-testid="reject-modal-backdrop"
    @click.self="!isSubmitting && emit('close')"
  >
    <div
      class="bm-modal bm-reject-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reject-modal-title"
      data-testid="reject-modal"
    >
      <div class="bm-modal__header">
        <div class="bm-reject-modal__heading">
          <h2 id="reject-modal-title" class="bm-modal__title">Reject this Observation?</h2>
          <p class="bm-reject-modal__subtitle">
            <strong>{{ observationTitle }}</strong> will not be published to public Explore.
          </p>
        </div>
        <button
          type="button"
          class="bm-reject-modal__close"
          aria-label="Close rejection confirmation"
          :disabled="isSubmitting"
          @click="emit('close')"
        >
          ×
        </button>
      </div>

      <div class="bm-reject-modal__body">
        <p class="bm-reject-modal__note">
          Rejected observations are scheduled for permanent deletion after 90 days. The Contributor
          will see the reason below in their observation history.
        </p>

        <div class="bm-reject-modal__reason" data-testid="reject-modal-reason">
          <span class="bm-reject-modal__reason-label">Reason to record</span>
          <p class="bm-reject-modal__reason-text">{{ reason }}</p>
        </div>

        <UiCallout
          v-if="errorMessage"
          tone="danger"
          title="Could not reject Observation"
          data-testid="reject-modal-error"
        >
          {{ errorMessage }}
        </UiCallout>
      </div>

      <div class="bm-reject-modal__actions">
        <UiButton
          variant="secondary"
          :disabled="isSubmitting"
          data-testid="reject-cancel-btn"
          @click="emit('close')"
        >
          Cancel
        </UiButton>
        <UiButton
          variant="bark"
          class="bm-reject-modal__confirm-btn"
          :busy="isSubmitting"
          busy-label="Rejecting…"
          data-testid="reject-confirm-btn"
          @click="emit('confirm')"
        >
          Confirm rejection
        </UiButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bm-reject-modal {
  max-width: 31rem;
}

.bm-reject-modal__heading {
  min-width: 0;
}

.bm-reject-modal__subtitle {
  margin: var(--bm-space-2) 0 0;
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-reject-modal__close {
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

.bm-reject-modal__close:hover:not(:disabled) {
  color: var(--bm-ink-primary);
  border-color: var(--bm-border-strong);
}

.bm-reject-modal__close:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-reject-modal__body {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-4);
}

.bm-reject-modal__note {
  margin: 0;
  padding: var(--bm-space-3) var(--bm-space-4);
  border-radius: var(--bm-radius-sm);
  background: var(--bm-bg-subtle);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-reject-modal__reason {
  padding: var(--bm-space-3) var(--bm-space-4);
  border-radius: var(--bm-radius-sm);
  border: 1px solid var(--bm-border-subtle);
  background: var(--bm-bg-surface);
}

.bm-reject-modal__reason-label {
  display: block;
  font-size: var(--bm-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--bm-ink-muted);
  margin-bottom: var(--bm-space-1);
}

.bm-reject-modal__reason-text {
  margin: 0;
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
  word-break: break-word;
}

.bm-reject-modal__actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-5);
}

.bm-reject-modal__confirm-btn {
  background: var(--bm-status-danger);
  border-color: var(--bm-status-danger);
}

.bm-reject-modal__confirm-btn:hover:not(:disabled) {
  background: var(--bm-status-danger-hover);
  border-color: var(--bm-status-danger-hover);
}
</style>
