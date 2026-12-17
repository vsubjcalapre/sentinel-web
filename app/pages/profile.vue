<script setup lang="ts">
import UiButton from '~/components/ui/Button.vue'
import UiCallout from '~/components/ui/Callout.vue'
import UiField from '~/components/ui/Field.vue'
import UiSwitch from '~/components/ui/Switch.vue'
import { COMPLIANCE_META } from '~/data/compliance'
import type { ApiUserProfile, AttributionPreference } from '~/types/api'
import { ApiClientError } from '~/utils/apiClient'
import {
  ANONYMOUS_ATTRIBUTION_LABEL,
  CONSENT_ONBOARDING_PATH,
  DISPLAY_NAME_MAX_LENGTH,
  isConsentReprompt,
  previewAttribution,
  toUserProfile,
} from '~/utils/contributorConsent'
import { buildProfilePatch, validateDisplayName } from '~/utils/profileSettings'

definePageMeta({
  layout: 'workspace',
})

useHead({
  title: 'Profile',
})

const auth = useAuthSession()
const api = useApiClient()

const displayName = ref(auth.user.value?.displayName ?? '')
const showDisplayName = ref(auth.user.value?.attributionPreference !== 'anonymous')
const hasUserEdited = ref(false)
const fieldError = ref<string | null>(null)
const saveBanner = ref<{ tone: 'info' | 'danger'; title: string; message: string } | null>(null)
const isSaving = ref(false)
const isSigningOut = ref(false)

function syncFromProfile() {
  const current = auth.user.value
  if (!current) return
  displayName.value = current.displayName
  showDisplayName.value = current.attributionPreference === 'display_name'
}

watch(
  () => auth.user.value,
  (next) => {
    if (next && !hasUserEdited.value) {
      syncFromProfile()
    }
  },
)

onMounted(async () => {
  const refreshed = await auth.refreshProfile()
  if (!refreshed && !auth.user.value && !auth.accessToken.value) {
    await navigateTo('/sign-in?redirect=/profile', { replace: true })
    return
  }
  if (!hasUserEdited.value) {
    syncFromProfile()
  }
})

const attributionPreference = computed<AttributionPreference>(() =>
  showDisplayName.value ? 'display_name' : 'anonymous',
)

const avatarInitial = computed(() => {
  const source = (auth.user.value?.displayName || displayName.value).trim()
  return source ? source.charAt(0).toUpperCase() : '?'
})

const roleBadgeLabel = computed<string | null>(() => {
  const role = auth.user.value?.role
  if (role === 'reviewer') return 'Reviewer'
  if (role === 'administrator') return 'Administrator'
  return null
})

const signInMethodLabel = computed<string | null>(() => {
  const method = auth.signInMethod?.value ?? null
  if (method === 'google') return 'Signed in with Google'
  if (method === 'email') return 'Signed in with email'
  return null
})

const creditPreview = computed(() =>
  previewAttribution(displayName.value, attributionPreference.value),
)

const pendingPatch = computed(() => {
  const current = auth.user.value
  if (!current) return null
  return buildProfilePatch(
    {
      displayName: current.displayName,
      attributionPreference: current.attributionPreference,
    },
    {
      displayName: displayName.value,
      attributionPreference: attributionPreference.value,
    },
  )
})

const displayNameValidationError = computed(() => validateDisplayName(displayName.value))

const isSaveDisabled = computed(
  () =>
    !auth.user.value ||
    isSaving.value ||
    pendingPatch.value === null ||
    displayNameValidationError.value !== null,
)

const consentState = computed<'current' | 'reprompt' | 'none'>(() => {
  const current = auth.user.value
  if (!current) return 'none'
  if (!current.consentRequired) return 'current'
  if (isConsentReprompt(current)) return 'reprompt'
  return 'none'
})

const formattedConsentDate = computed(() => {
  const raw = auth.user.value?.consentGivenAt
  if (!raw) return null
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed)
})

function onFormInput() {
  hasUserEdited.value = true
  saveBanner.value = null
  fieldError.value = validateDisplayName(displayName.value)
}

function onAttributionToggle(nextValue: boolean) {
  showDisplayName.value = nextValue
  hasUserEdited.value = true
  saveBanner.value = null
}

async function onSaveChanges() {
  saveBanner.value = null
  const validationError = validateDisplayName(displayName.value)
  fieldError.value = validationError
  if (validationError || !pendingPatch.value) return

  isSaving.value = true
  try {
    const response = await api.patch<ApiUserProfile>('/v1/me', pendingPatch.value)
    const updated = toUserProfile(response.data)
    if (auth.accessToken.value) {
      auth.setSession(updated, auth.accessToken.value, auth.authProvider.value ?? 'supabase')
    }
    hasUserEdited.value = false
    syncFromProfile()

    const creditText =
      updated.attributionPreference === 'anonymous'
        ? ANONYMOUS_ATTRIBUTION_LABEL
        : updated.displayName
    saveBanner.value = {
      tone: 'info',
      title: 'Profile updated',
      message: `Approved observations now credit you as "${creditText}". This applies to all of your approved observations.`,
    }
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 401) {
      auth.clearSession('Your session has expired. Please sign in again.')
      await navigateTo('/sign-in?redirect=/profile', { replace: true })
      return
    }
    saveBanner.value = {
      tone: 'danger',
      title: 'Could not save changes',
      message:
        error instanceof ApiClientError
          ? error.message
          : 'Unable to update your profile. Check your connection and try again.',
    }
  } finally {
    isSaving.value = false
  }
}

async function onSignOut() {
  isSigningOut.value = true
  try {
    await auth.signOut()
    await navigateTo('/', { replace: true })
  } finally {
    isSigningOut.value = false
  }
}
</script>

<template>
  <section class="bm-profile" aria-labelledby="profile-heading">
    <div class="bm-profile__wrap">
      <header class="bm-profile__header">
        <div class="bm-profile__avatar" aria-hidden="true">{{ avatarInitial }}</div>
        <div class="bm-profile__identity">
          <h1 id="profile-heading" class="bm-profile__title">Profile</h1>
          <div v-if="signInMethodLabel || roleBadgeLabel" class="bm-profile__meta">
            <span
              v-if="signInMethodLabel"
              class="bm-profile__signin"
              data-testid="profile-signin-method"
            >
              {{ signInMethodLabel }}
            </span>
            <span v-if="signInMethodLabel && roleBadgeLabel" aria-hidden="true">·</span>
            <span
              v-if="roleBadgeLabel"
              class="bm-profile__role-badge"
              data-testid="profile-role-badge"
            >
              {{ roleBadgeLabel }}
            </span>
          </div>
        </div>
      </header>

      <section class="bm-card bm-profile__card" aria-labelledby="appear-heading">
        <h2 id="appear-heading" class="bm-profile__card-title">How you appear</h2>

        <UiCallout
          v-if="saveBanner"
          :tone="saveBanner.tone"
          :title="saveBanner.title"
          live
          data-testid="profile-save-feedback"
        >
          <p>{{ saveBanner.message }}</p>
        </UiCallout>

        <form class="bm-profile__form" novalidate @submit.prevent="onSaveChanges">
          <UiField
            v-slot="{ id, describedBy, invalid }"
            label="Display name"
            :hint="`Up to ${DISPLAY_NAME_MAX_LENGTH} characters. Changes apply to all of your approved observations.`"
            :error="fieldError ?? (hasUserEdited ? displayNameValidationError : null)"
          >
            <input
              :id="id"
              v-model="displayName"
              type="text"
              autocomplete="nickname"
              :maxlength="DISPLAY_NAME_MAX_LENGTH"
              :aria-describedby="describedBy"
              :aria-invalid="invalid || undefined"
              data-testid="profile-display-name-input"
              @input="onFormInput"
            />
          </UiField>

          <UiSwitch
            :model-value="showDisplayName"
            label="Show my name on approved observations"
            description="Applies retroactively to all of your approved observations on Explore."
            test-id="profile-attribution-switch"
            @update:model-value="onAttributionToggle"
          />

          <p
            class="bm-profile__preview"
            aria-live="polite"
            data-testid="profile-attribution-preview"
          >
            Others see: <strong>{{ creditPreview }}</strong>
          </p>

          <div class="bm-profile__actions">
            <UiButton
              type="submit"
              :disabled="isSaveDisabled"
              :busy="isSaving"
              busy-label="Saving…"
              data-testid="profile-save-btn"
            >
              Save changes
            </UiButton>
          </div>
        </form>
      </section>

      <section
        class="bm-card bm-profile__card"
        aria-labelledby="privacy-heading"
        data-testid="profile-privacy-card"
      >
        <h2 id="privacy-heading" class="bm-profile__card-title">Your privacy</h2>

        <p
          v-if="consentState === 'current' || consentState === 'reprompt'"
          class="bm-profile__copy"
          :data-testid="consentState === 'current' ? 'profile-consent-current' : 'profile-consent-reprompt'"
        >
          {{ consentState === 'current' ? 'You agreed to' : 'You last agreed to' }}
          <NuxtLink to="/privacy">Privacy Notice v{{ auth.user.value?.consentNoticeVersion }}</NuxtLink>
          and the
          <NuxtLink to="/terms">{{ COMPLIANCE_META.contentLicense }}</NuxtLink>
          license<template v-if="formattedConsentDate"> on {{ formattedConsentDate }}</template>.
          <template v-if="consentState === 'reprompt'">
            A newer Privacy Notice is in effect —
            <NuxtLink :to="`${CONSENT_ONBOARDING_PATH}?redirect=/profile`">
              review and accept the current Privacy Notice
            </NuxtLink>
            before submitting new observations.
          </template>
        </p>

        <p v-else class="bm-profile__copy" data-testid="profile-consent-none">
          You have not recorded Contributor Consent yet. You can review the
          <NuxtLink to="/privacy">Privacy Notice</NuxtLink>
          and
          <NuxtLink :to="`${CONSENT_ONBOARDING_PATH}?redirect=/profile`">
            give Contributor Consent
          </NuxtLink>
          whenever you plan to submit observations.
        </p>

        <p class="bm-profile__copy">
          To request access, correction, or Erasure of your personal data under RA 10173, email our
          {{ COMPLIANCE_META.dataProtectionContactLabel }} at
          <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>
          or follow our
          <NuxtLink to="/data-deletion">Data deletion &amp; request instructions</NuxtLink>.
          If you ask to erase your data, your approved observations stay public as
          “{{ ANONYMOUS_ATTRIBUTION_LABEL }}” and everything else is deleted.
        </p>
      </section>

      <div class="bm-profile__signout">
        <UiButton
          variant="secondary"
          :busy="isSigningOut"
          busy-label="Signing out…"
          data-testid="profile-sign-out-btn"
          @click="onSignOut"
        >
          Sign out
        </UiButton>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bm-profile {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-8) var(--bm-space-12);
}

.bm-profile__wrap {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
  max-width: 40rem;
}

.bm-profile__header {
  align-items: center;
  display: flex;
  gap: var(--bm-space-4);
}

.bm-profile__avatar {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border-radius: 50%;
  color: var(--bm-ink-inverse);
  display: inline-flex;
  flex-shrink: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-2xl);
  font-weight: 600;
  height: 3.5rem;
  justify-content: center;
  width: 3.5rem;
}

.bm-profile__identity {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-profile__title {
  font-size: var(--bm-text-3xl);
  line-height: var(--bm-leading-tight);
}

.bm-profile__meta {
  align-items: center;
  color: var(--bm-ink-secondary);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2);
}

.bm-profile__role-badge {
  background-color: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 0.125rem var(--bm-space-2);
  text-transform: uppercase;
}

.bm-profile__card {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-profile__card-title {
  font-size: var(--bm-text-xl);
  line-height: var(--bm-leading-snug);
}

.bm-profile__form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-profile__preview {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
}

.bm-profile__preview strong {
  color: var(--bm-ink-primary);
}

.bm-profile__actions {
  display: flex;
  justify-content: flex-start;
  padding-top: var(--bm-space-1);
}

.bm-profile__copy {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-relaxed);
}

.bm-profile__signout {
  display: flex;
  justify-content: flex-start;
}
</style>
