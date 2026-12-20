<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiCheckbox from '~/components/ui/Checkbox.vue'
import UiField from '~/components/ui/Field.vue'
import UiOwlMascot from '~/components/ui/OwlMascot.vue'
import UiRadioGroup from '~/components/ui/RadioGroup.vue'
import { COMPLIANCE_META } from '~/data/compliance'
import type { ApiUserProfile, AttributionPreference, PrivacyNotice } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import { sanitizeRedirectPath } from '~/utils/authGuard'
import {
  DISPLAY_NAME_MAX_LENGTH,
  buildConsentRequest,
  isConsentReprompt,
  previewAttribution,
  resolveInitialDisplayName,
  toUserProfile,
  validateConsentForm,
  type ConsentFormErrors,
} from '~/utils/contributorConsent'

useHead({ title: 'Contributor Consent' })

const route = useRoute()
const auth = useAuthSession()
const api = useApiClient()

const returnTo = computed(() => sanitizeRedirectPath(route.query.redirect, '/'))

const notice = ref<PrivacyNotice | null>(null)
const loadState = ref<'loading' | 'ready' | 'error'>('loading')
const loadError = ref<string | null>(null)

const isReprompt = computed(() => isConsentReprompt(auth.user.value))
const previousVersion = computed(() => auth.user.value?.consentNoticeVersion ?? null)

const displayName = ref('')
const attributionPreference = ref<AttributionPreference | null>(null)
const privacyNoticeAccepted = ref(false)
const licenseAccepted = ref(false)
const errors = ref<ConsentFormErrors>({})
const submitError = ref<string | null>(null)
const isSubmitting = ref(false)

const bothTicked = computed(() => privacyNoticeAccepted.value && licenseAccepted.value)
const creditPreview = computed(() =>
  previewAttribution(displayName.value, attributionPreference.value),
)

const attributionOptions = [
  {
    value: 'display_name' as const,
    label: 'Show my display name',
    testId: 'consent-attribution-display-name',
  },
  {
    value: 'anonymous' as const,
    label: 'Credit me as “Anonymous Contributor”',
    testId: 'consent-attribution-anonymous',
  },
]

async function loadOnboarding() {
  loadState.value = 'loading'
  loadError.value = null

  // Fail closed when `/v1/me` could not be loaded: retry profile before proceeding.
  if (!auth.user.value) {
    if (auth.accessToken.value) {
      await auth.refreshProfile()
    }
    if (!auth.user.value) {
      loadError.value =
        auth.authError.value ?? 'Your BioMap Leyte profile could not be loaded.'
      loadState.value = 'error'
      return
    }
  }

  if (!auth.needsConsent.value) {
    await navigateTo(returnTo.value, { replace: true })
    return
  }

  try {
    const response = await api.get<PrivacyNotice>('/v1/privacy-notice/current', { auth: false })
    notice.value = response.data
  } catch (error) {
    // Fail closed: without the current notice we cannot record valid consent.
    loadError.value =
      error instanceof ApiClientError
        ? error.message
        : 'The current Privacy Notice could not be loaded.'
    loadState.value = 'error'
    return
  }

  const user = auth.user.value
  displayName.value = resolveInitialDisplayName(user?.displayName, await auth.getGoogleMetadata())
  // A re-prompt keeps the previous choice; a first-time consent must choose actively.
  attributionPreference.value = isReprompt.value ? (user?.attributionPreference ?? null) : null
  loadState.value = 'ready'
}

async function onAgree() {
  submitError.value = null
  const input = {
    displayName: displayName.value,
    attributionPreference: attributionPreference.value,
    privacyNoticeAccepted: privacyNoticeAccepted.value,
    licenseAccepted: licenseAccepted.value,
  }
  errors.value = validateConsentForm(input)
  if (
    Object.keys(errors.value).length > 0 ||
    !notice.value ||
    !input.attributionPreference
  ) {
    return
  }

  isSubmitting.value = true
  try {
    await api.patch<ApiUserProfile>('/v1/me', {
      displayName: input.displayName.trim(),
    })
    const response = await api.post<ApiUserProfile>(
      '/v1/me/consent',
      buildConsentRequest(input.attributionPreference),
    )
    if (auth.accessToken.value) {
      auth.setSession(
        toUserProfile(response.data),
        auth.accessToken.value,
        auth.authProvider.value ?? 'supabase',
      )
    }
    await navigateTo(returnTo.value, { replace: true })
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 409) {
      submitError.value = error.message
      privacyNoticeAccepted.value = false
      licenseAccepted.value = false
      await loadOnboarding()
      return
    }
    submitError.value =
      error instanceof ApiClientError
        ? error.message
        : 'Contributor Consent was not recorded. Check your connection and try again.'
  } finally {
    isSubmitting.value = false
  }
}

async function onNotNow() {
  await navigateTo('/', { replace: true })
}

async function onSignOut() {
  await auth.signOut()
  await navigateTo('/', { replace: true })
}

onMounted(() => {
  void loadOnboarding()
})
</script>

<template>
  <section class="bm-onboard" aria-labelledby="onboard-heading">
    <div class="bm-container bm-onboard__wrap">
      <ol class="bm-onboard__steps" aria-label="Sign-up progress">
        <li class="bm-onboard__step bm-onboard__step--done">
          <span class="bm-onboard__marker" aria-hidden="true">✓</span>
          Signed in
        </li>
        <li class="bm-onboard__step-line" aria-hidden="true" />
        <li class="bm-onboard__step bm-onboard__step--current" aria-current="step">
          <span class="bm-onboard__marker" aria-hidden="true">2</span>
          Consent and display name
        </li>
      </ol>

      <div class="bm-onboard__mascot-row">
        <UiOwlMascot :size="44" />
        <p class="bm-onboard__bubble">
          <template v-if="isReprompt">
            Review what changed and agree again to keep adding observations. Your existing
            observations stay as they are.
          </template>
          <template v-else>One quick step before you can add observations.</template>
        </p>
      </div>

      <header class="bm-onboard__header">
        <h1 id="onboard-heading" class="bm-onboard__title">
          {{ isReprompt ? 'Our Privacy Notice changed' : 'Before you contribute' }}
        </h1>
      </header>

      <p v-if="loadState === 'loading'" class="bm-onboard__status" data-testid="consent-loading">
        Loading the current Privacy Notice…
      </p>

      <UiCallout
        v-else-if="loadState === 'error'"
        tone="danger"
        title="Couldn’t load the Privacy Notice"
        data-testid="consent-load-error"
      >
        <p>{{ loadError }} You can’t add observations until it loads.</p>
        <div class="bm-onboard__inline-actions">
          <UiButton variant="secondary" data-testid="consent-retry-btn" @click="loadOnboarding">
            Try again
          </UiButton>
          <UiButton variant="ghost" @click="onNotNow">Not now, just browse</UiButton>
        </div>
      </UiCallout>

      <form
        v-else
        class="bm-onboard__form"
        novalidate
        data-testid="contributor-consent-form"
        @submit.prevent="onAgree"
      >
        <UiCallout
          v-if="submitError"
          tone="danger"
          title="Consent not recorded"
          data-testid="consent-submit-error"
        >
          <p>{{ submitError }}</p>
        </UiCallout>

        <section class="bm-card bm-onboard__card" aria-labelledby="notice-heading">
          <div class="bm-onboard__card-head">
            <h2 id="notice-heading" class="bm-onboard__card-title">
              Privacy Notice, version {{ notice?.version }}
            </h2>
            <NuxtLink to="/privacy" target="_blank" class="bm-onboard__link">
              Read the full notice
            </NuxtLink>
          </div>

          <UiCallout
            v-if="isReprompt"
            tone="warning"
            data-testid="consent-reprompt-notice"
          >
            <p>
              Changed from version {{ previousVersion ?? 'earlier' }} to {{ notice?.version }}:
              {{ COMPLIANCE_META.policyChangeSummary }}
            </p>
          </UiCallout>

          <ul class="bm-onboard__summary">
            <li>Sensitive species are shown publicly only as a ~5 km area.</li>
            <li>The public sees your display name, never your email or account ID.</li>
            <li>Rejected and withdrawn observations are deleted after 90 days.</li>
            <li>
              Your data is never sold. You can ask to see, fix or erase it through our
              {{ COMPLIANCE_META.dataProtectionContactLabel }}.
            </li>
          </ul>

          <div class="bm-onboard__checks">
            <UiCheckbox
              v-model="privacyNoticeAccepted"
              :error="errors.privacyNoticeAccepted"
              test-id="consent-privacy-checkbox"
            >
              I have read Privacy Notice v{{ notice?.version }} and agree to BioMap Leyte
              processing my data as it describes (Data Privacy Act of 2012, RA 10173).
            </UiCheckbox>
            <UiCheckbox
              v-model="licenseAccepted"
              :error="errors.licenseAccepted"
              test-id="consent-license-checkbox"
            >
              I license my photos and notes under
              <NuxtLink to="/terms" target="_blank">CC BY-NC 4.0</NuxtLink>: others may reuse
              them with credit, but not for commercial use.
            </UiCheckbox>
          </div>
        </section>

        <section class="bm-card bm-onboard__card" aria-labelledby="appear-heading">
          <h2 id="appear-heading" class="bm-onboard__card-title">How you appear</h2>

          <UiField
            v-slot="{ id, describedBy, invalid }"
            label="Display name"
            hint="Filled in from your Google first name. You can change it any time in Profile."
            :error="errors.displayName"
          >
            <input
              :id="id"
              v-model="displayName"
              type="text"
              autocomplete="nickname"
              :maxlength="DISPLAY_NAME_MAX_LENGTH"
              :aria-describedby="describedBy"
              :aria-invalid="invalid || undefined"
              data-testid="consent-display-name-input"
            />
          </UiField>

          <UiRadioGroup
            v-model="attributionPreference"
            legend="Credit on approved observations"
            name="attributionPreference"
            :options="attributionOptions"
            :error="errors.attributionPreference"
          />

          <p class="bm-onboard__credit" aria-live="polite" data-testid="consent-credit-preview">
            <span class="bm-onboard__credit-label">Others will see</span>
            <span class="bm-onboard__credit-name">
              {{ attributionPreference ? creditPreview : 'Choose an option above' }}
            </span>
          </p>
        </section>

        <div class="bm-onboard__actions">
          <UiButton
            type="submit"
            :busy="isSubmitting"
            busy-label="Recording…"
            data-testid="consent-submit-btn"
          >
            Agree and continue
          </UiButton>
          <p v-if="!bothTicked" class="bm-onboard__hint">Tick both boxes to continue.</p>
          <div class="bm-onboard__secondary">
            <button
              type="button"
              class="bm-onboard__text-btn"
              data-testid="consent-not-now-btn"
              @click="onNotNow"
            >
              Not now, just browse
            </button>
            <button
              type="button"
              class="bm-onboard__text-btn"
              data-testid="consent-sign-out-btn"
              @click="onSignOut"
            >
              Sign out
            </button>
          </div>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.bm-onboard {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-10) var(--bm-space-16);
}

.bm-onboard__wrap {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
  max-width: 42rem;
}

.bm-onboard__steps {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  list-style: none;
  margin: 0;
  padding: 0;
}

.bm-onboard__step-line {
  background-color: var(--bm-border-strong);
  height: 2px;
  width: 2rem;
}

.bm-onboard__step {
  align-items: center;
  color: var(--bm-ink-muted);
  display: inline-flex;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2);
}

.bm-onboard__step--current {
  color: var(--bm-ink-primary);
  font-weight: 600;
}

.bm-onboard__marker {
  align-items: center;
  border-radius: 50%;
  display: inline-flex;
  font-size: var(--bm-text-xs);
  font-weight: 700;
  height: 1.5rem;
  justify-content: center;
  width: 1.5rem;
}

.bm-onboard__step--done .bm-onboard__marker {
  background-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-onboard__step--current .bm-onboard__marker {
  background-color: var(--bm-cta-gold);
  color: var(--bm-ink-primary);
}

.bm-onboard__mascot-row {
  align-items: center;
  display: flex;
  gap: var(--bm-space-3);
}

.bm-onboard__bubble {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  box-shadow: 0 2px 0 var(--bm-lip-card);
  color: var(--bm-ink-primary);
  flex: 1;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  padding: var(--bm-space-3) var(--bm-space-4);
}

.bm-onboard__header {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-onboard__title {
  font-size: var(--bm-text-3xl);
  line-height: var(--bm-leading-tight);
}

.bm-onboard__lead,
.bm-onboard__status {
  color: var(--bm-ink-secondary);
  max-width: 36rem;
}

.bm-onboard__form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-onboard__card {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-onboard__card-head {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2) var(--bm-space-4);
  justify-content: space-between;
}

.bm-onboard__card-title {
  font-size: var(--bm-text-xl);
  line-height: var(--bm-leading-snug);
}

.bm-onboard__link {
  font-size: var(--bm-text-sm);
  font-weight: 600;
}

.bm-onboard__summary {
  color: var(--bm-ink-secondary);
  display: flex;
  flex-direction: column;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-1);
  margin: 0;
  padding-left: var(--bm-space-5);
}

.bm-onboard__checks {
  border-top: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  padding-top: var(--bm-space-4);
}

/* The one memorable moment: the credit line, set like a published photo credit. */
.bm-onboard__credit {
  border-top: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding-top: var(--bm-space-4);
}

.bm-onboard__credit-label {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-onboard__credit-name {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xl);
  font-style: italic;
  overflow-wrap: anywhere;
}

.bm-onboard__actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3) var(--bm-space-4);
}

.bm-onboard__hint {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-onboard__secondary {
  display: flex;
  gap: var(--bm-space-4);
  margin-left: auto;
}

.bm-onboard__text-btn {
  background: none;
  border: none;
  color: var(--bm-brand-primary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  padding: var(--bm-space-2) 0;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.bm-onboard__text-btn:hover {
  color: var(--bm-brand-primary-hover);
}

.bm-onboard__inline-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
  margin-top: var(--bm-space-3);
}

@media (max-width: 480px) {
  .bm-onboard__secondary {
    margin-left: 0;
    width: 100%;
  }
}
</style>
