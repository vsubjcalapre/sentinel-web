<script setup lang="ts">
import { COMPLIANCE_META } from '~/data/compliance'
import type { AttributionPreference, UserProfile } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'

const props = defineProps<{
  policyVersion: string
  initialDisplayName?: string
  initialAttribution?: AttributionPreference
}>()

const emit = defineEmits<{
  consented: [profile: UserProfile]
}>()

const api = useApiClient()

const displayName = ref(props.initialDisplayName ?? '')
const attributionPreference = ref<AttributionPreference>(
  props.initialAttribution ?? 'display_name',
)
const accepted = ref(false)
const isSubmitting = ref(false)
const errorMessage = ref<string | null>(null)

async function onAcceptConsent() {
  errorMessage.value = null

  if (!displayName.value.trim()) {
    errorMessage.value = 'Enter a display name to continue.'
    return
  }

  if (!accepted.value) {
    errorMessage.value =
      'Please confirm that you accept the Privacy Notice and CC BY-NC 4.0 license.'
    return
  }

  isSubmitting.value = true
  try {
    const response = await api.post<UserProfile>('/v1/me/consent', {
      displayName: displayName.value.trim(),
      attributionPreference: attributionPreference.value,
      consentPolicyVersion: props.policyVersion,
    })
    emit('consented', response.data)
  } catch (error) {
    errorMessage.value =
      error instanceof ApiClientError
        ? error.message
        : 'Unable to record Contributor Consent right now. Please try again.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <section
    class="bm-card bm-consent-gate"
    aria-labelledby="contributor-consent-heading"
    data-testid="contributor-consent-gate"
  >
    <div class="bm-consent-gate__header">
      <h2 id="contributor-consent-heading" class="bm-consent-gate__title">
        Confirm Contributor Consent before submitting
      </h2>
      <p class="bm-consent-gate__lead">
        Under {{ COMPLIANCE_META.governingLaw }}, every Contributor must review and accept the
        current <NuxtLink to="/privacy">Privacy Notice</NuxtLink> (version
        <code class="bm-code">{{ policyVersion }}</code>) and the
        <NuxtLink to="/terms">{{ COMPLIANCE_META.contentLicense }}</NuxtLink> license before
        submitting wildlife Observations.
      </p>
    </div>

    <div v-if="errorMessage" class="bm-callout bm-callout--danger" role="alert" data-testid="consent-gate-error">
      <p>{{ errorMessage }}</p>
    </div>

    <form class="bm-consent-gate__form" @submit.prevent="onAcceptConsent">
      <label class="bm-field">
        <span class="bm-field__label">Display name</span>
        <input
          v-model="displayName"
          type="text"
          maxlength="80"
          required
          placeholder="How Reviewers and public records attribute you"
          data-testid="consent-display-name-input"
        />
        <span class="bm-field__hint">
          Reviewers see your display name only, never your email address or account ID.
        </span>
      </label>

      <fieldset class="bm-fieldset">
        <legend class="bm-field__label">Public attribution on approved Observations</legend>
        <label class="bm-radio-row">
          <input
            v-model="attributionPreference"
            type="radio"
            name="attributionPreference"
            value="display_name"
            data-testid="consent-attribution-display-name"
          />
          <span>Show my display name</span>
        </label>
        <label class="bm-radio-row">
          <input
            v-model="attributionPreference"
            type="radio"
            name="attributionPreference"
            value="anonymous"
            data-testid="consent-attribution-anonymous"
          />
          <span>Publish as &ldquo;Anonymous Contributor&rdquo;</span>
        </label>
      </fieldset>

      <label class="bm-checkbox-row">
        <input
          v-model="accepted"
          type="checkbox"
          data-testid="consent-accept-checkbox"
        />
        <span>
          I accept the BioMap Leyte <NuxtLink to="/privacy">Privacy Notice</NuxtLink> (v{{
            policyVersion
          }}) and agree to publish approved Observations under
          <strong>CC BY-NC 4.0</strong>.
        </span>
      </label>

      <div class="bm-consent-gate__actions">
        <button
          type="submit"
          class="bm-btn bm-btn--primary"
          :disabled="isSubmitting"
          data-testid="consent-submit-btn"
        >
          {{ isSubmitting ? 'Recording…' : 'Accept & continue' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.bm-consent-gate {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  max-width: 44rem;
}

.bm-consent-gate__header {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  align-items: flex-start;
}

.bm-consent-gate__title {
  font-size: clamp(1.375rem, 2.5vw, 1.75rem);
  line-height: 1.2;
}

.bm-consent-gate__lead {
  color: var(--bm-ink-secondary);
}

.bm-consent-gate__form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-field {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-field__label {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
}

.bm-field__hint {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-field input[type='text'] {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-base);
  min-height: 2.75rem;
  padding: var(--bm-space-2) var(--bm-space-3);
  transition: border-color var(--bm-transition-fast), background-color var(--bm-transition-fast);
}

.bm-field input[type='text']:hover:not(:disabled) {
  border-color: var(--bm-brand-primary);
}

.bm-field input[type='text']:focus-visible,
.bm-radio-row input:focus-visible,
.bm-checkbox-row input:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-field input[type='text']:disabled {
  background-color: var(--bm-bg-canvas);
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-consent-gate button:active:not(:disabled) {
  transform: translateY(1px);
}

.bm-fieldset {
  border: none;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  margin: 0;
  padding: 0;
}

.bm-radio-row,
.bm-checkbox-row {
  align-items: flex-start;
  color: var(--bm-ink-secondary);
  cursor: pointer;
  display: flex;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2);
}

.bm-radio-row input,
.bm-checkbox-row input {
  margin-top: 0.2rem;
}

.bm-consent-gate__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  padding-top: var(--bm-space-2);
}
</style>
