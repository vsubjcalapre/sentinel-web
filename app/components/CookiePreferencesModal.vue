<script setup lang="ts">
import { COOKIE_CONSENT_STORAGE_KEY } from '~/utils/cookieConsent'

const { consent, isModalOpen, closeModal, acceptAll, acceptEssentialOnly, savePreferences } =
  useCookieConsent()

const preferencesEnabled = ref(false)

watch(
  isModalOpen,
  (open) => {
    if (open) {
      preferencesEnabled.value = consent.value?.preferences ?? false
    }
  },
  { immediate: true },
)

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && isModalOpen.value) {
    closeModal()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})

const handleSave = async () => {
  await savePreferences(preferencesEnabled.value)
}
</script>

<template>
  <div
    v-if="isModalOpen"
    class="bm-modal-backdrop"
    data-testid="cookie-modal-backdrop"
    @click.self="closeModal"
  >
    <div
      class="bm-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-modal-title"
      data-testid="cookie-modal"
    >
      <div class="bm-modal__header">
        <div>
          <p class="bm-eyebrow">Browser Storage</p>
          <h2 id="cookie-modal-title" class="bm-modal__title">Manage Cookie Preferences</h2>
        </div>
        <button
          type="button"
          class="bm-btn bm-btn--ghost bm-modal__close"
          aria-label="Close cookie preferences"
          data-testid="modal-close"
          @click="closeModal"
        >
          Close
        </button>
      </div>

      <p class="bm-modal__intro">
        BioMap Leyte does not run advertising, analytics, or cross-site tracking. Your choice is
        saved locally in your browser under
        <code class="bm-code">{{ COOKIE_CONSENT_STORAGE_KEY }}</code>
        and will sync to a dedicated <code class="bm-code">cookie_consent</code> record once the
        backend service launches.
      </p>

      <div class="bm-modal__categories">
        <div class="bm-category">
          <div class="bm-category__head">
            <div>
              <h3 class="bm-category__name">Strictly Necessary</h3>
              <p class="bm-category__desc">
                Required to remember your Cookie Consent choice and, once sign-in launches, to keep
                authenticated Contributor, Reviewer, and Administrator sessions secure.
              </p>
            </div>
            <span class="bm-badge bm-badge--active">Always Active</span>
          </div>
        </div>

        <div class="bm-category">
          <div class="bm-category__head">
            <div>
              <h3 class="bm-category__name">Preferences</h3>
              <p class="bm-category__desc">
                Optional non-essential UI and map display preferences (such as saved map filters) as
                interactive features roll out. Currently no optional preference keys are written.
              </p>
            </div>
            <label class="bm-toggle">
              <input
                v-model="preferencesEnabled"
                type="checkbox"
                data-testid="modal-preferences-toggle"
              />
              <span>{{ preferencesEnabled ? 'Enabled' : 'Disabled' }}</span>
            </label>
          </div>
        </div>
      </div>

      <p v-if="consent" class="bm-modal__status" data-testid="modal-saved-status">
        Last saved: {{ consent.preferences ? 'All categories' : 'Essential only' }} (v{{ consent.version }})
      </p>

      <div class="bm-modal__actions">
        <button
          type="button"
          class="bm-btn bm-btn--secondary"
          data-testid="modal-essential-only"
          @click="acceptEssentialOnly"
        >
          Essential Only
        </button>
        <button
          type="button"
          class="bm-btn bm-btn--secondary"
          data-testid="modal-accept-all"
          @click="acceptAll"
        >
          Accept All
        </button>
        <button
          type="button"
          class="bm-btn bm-btn--primary"
          data-testid="modal-save-preferences"
          @click="handleSave"
        >
          Save Preferences
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bm-modal-backdrop {
  align-items: center;
  background-color: rgba(22, 45, 38, 0.45);
  backdrop-filter: blur(4px);
  display: flex;
  inset: 0;
  justify-content: center;
  padding: var(--bm-space-4);
  position: fixed;
  z-index: var(--bm-z-modal);
}

.bm-modal {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-xl);
  box-shadow: var(--bm-shadow-lg);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  max-height: 90vh;
  max-width: 38rem;
  overflow-y: auto;
  padding: var(--bm-space-8);
  width: 100%;
}

.bm-modal__header {
  align-items: flex-start;
  display: flex;
  gap: var(--bm-space-4);
  justify-content: space-between;
}

.bm-modal__title {
  font-size: clamp(1.375rem, 2.5vw, 1.625rem);
  margin-top: var(--bm-space-1);
}

.bm-modal__close {
  min-height: 2.25rem;
  padding: 0.4rem 0.9rem;
}

.bm-modal__intro {
  font-size: var(--bm-text-sm);
}

.bm-modal__categories {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-category {
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  padding: var(--bm-space-4) var(--bm-space-5);
}

.bm-category__head {
  align-items: flex-start;
  display: flex;
  gap: var(--bm-space-4);
  justify-content: space-between;
}

.bm-category__name {
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-base);
  font-weight: 700;
  margin-bottom: var(--bm-space-1);
}

.bm-category__desc {
  font-size: var(--bm-text-sm);
}

.bm-toggle {
  align-items: center;
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  flex-shrink: 0;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  gap: var(--bm-space-2);
}

.bm-toggle input {
  accent-color: var(--bm-brand-primary);
  height: 1.125rem;
  width: 1.125rem;
}

.bm-modal__status {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-modal__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
  justify-content: flex-end;
}

@media (max-width: 560px) {
  .bm-modal {
    padding: var(--bm-space-5);
  }

  .bm-category__head {
    flex-direction: column;
    gap: var(--bm-space-3);
  }

  .bm-modal__actions {
    flex-direction: column-reverse;
  }

  .bm-modal__actions .bm-btn {
    width: 100%;
  }
}
</style>
