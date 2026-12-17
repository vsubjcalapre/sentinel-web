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

const avatarUrl = computed(() => auth.avatarUrl?.value ?? null)
const avatarLoadFailed = ref(false)

watch(avatarUrl, () => {
  avatarLoadFailed.value = false
})

const showAvatarImage = computed(() => Boolean(avatarUrl.value) && !avatarLoadFailed.value)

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

const trimmedNameLength = computed(() => displayName.value.trim().length)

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
    <div class="bm-profile__shell">
      <div class="bm-profile__wrap">
        <header class="bm-profile__header">
          <div class="bm-profile__avatar" aria-hidden="true">
            <img
              v-if="showAvatarImage"
              :src="avatarUrl!"
              alt=""
              class="bm-profile__avatar-img"
              referrerpolicy="no-referrer"
              decoding="async"
              data-testid="profile-avatar-image"
              @error="avatarLoadFailed = true"
            />
            <span v-else data-testid="profile-avatar-initial">{{ avatarInitial }}</span>
          </div>
          <div class="bm-profile__identity">
            <div class="bm-profile__title-row">
              <h1 id="profile-heading" class="bm-profile__title">Profile</h1>
              <span
                v-if="roleBadgeLabel"
                class="bm-profile__role-badge"
                data-testid="profile-role-badge"
              >
                {{ roleBadgeLabel }}
              </span>
            </div>
            <p
              v-if="signInMethodLabel"
              class="bm-profile__signin"
              data-testid="profile-signin-method"
            >
              {{ signInMethodLabel }}
            </p>
          </div>
        </header>

        <section class="bm-card bm-profile__card" aria-labelledby="appear-heading">
          <div class="bm-profile__card-head">
            <h2 id="appear-heading" class="bm-profile__card-title">How you appear</h2>
            <span class="bm-profile__counter" aria-hidden="true">
              {{ trimmedNameLength }} / {{ DISPLAY_NAME_MAX_LENGTH }}
            </span>
          </div>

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
                class="bm-profile__input"
                :maxlength="DISPLAY_NAME_MAX_LENGTH"
                :disabled="isSaving"
                :aria-describedby="describedBy"
                :aria-invalid="invalid || undefined"
                data-testid="profile-display-name-input"
                @input="onFormInput"
              />
            </UiField>

            <div class="bm-profile__divider" aria-hidden="true" />

            <UiSwitch
              :model-value="showDisplayName"
              label="Show my name on approved observations"
              description="Applies retroactively to all of your approved observations on Explore."
              :disabled="isSaving"
              test-id="profile-attribution-switch"
              @update:model-value="onAttributionToggle"
            />

            <div
              class="bm-profile__credit-plate"
              :class="{ 'bm-profile__credit-plate--anonymous': !showDisplayName }"
              aria-live="polite"
              data-testid="profile-attribution-preview"
            >
              <span class="bm-profile__credit-label">Others see</span>
              <strong class="bm-profile__credit-value">{{ creditPreview }}</strong>
            </div>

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
            :data-testid="
              consentState === 'current' ? 'profile-consent-current' : 'profile-consent-reprompt'
            "
          >
            {{ consentState === 'current' ? 'You agreed to' : 'You last agreed to' }}
            <NuxtLink class="bm-profile__link" to="/privacy">
              Privacy Notice v{{ auth.user.value?.consentNoticeVersion }}
            </NuxtLink>
            and the
            <NuxtLink class="bm-profile__link" to="/terms">
              {{ COMPLIANCE_META.contentLicense }}
            </NuxtLink>
            license<template v-if="formattedConsentDate"> on {{ formattedConsentDate }}</template>.
            <template v-if="consentState === 'reprompt'">
              A newer Privacy Notice is in effect.
              <NuxtLink
                class="bm-profile__link"
                :to="`${CONSENT_ONBOARDING_PATH}?redirect=/profile`"
              >
                Review and accept the current Privacy Notice
              </NuxtLink>
              before submitting new observations.
            </template>
          </p>

          <p v-else class="bm-profile__copy" data-testid="profile-consent-none">
            You have not recorded Contributor Consent yet. You can review the
            <NuxtLink class="bm-profile__link" to="/privacy">Privacy Notice</NuxtLink>
            and
            <NuxtLink
              class="bm-profile__link"
              :to="`${CONSENT_ONBOARDING_PATH}?redirect=/profile`"
            >
              give Contributor Consent
            </NuxtLink>
            whenever you plan to submit observations.
          </p>

          <div class="bm-profile__divider" aria-hidden="true" />

          <p class="bm-profile__copy">
            To request access, correction, or Erasure of your personal data under RA 10173, email
            our {{ COMPLIANCE_META.dataProtectionContactLabel }} at
            <a class="bm-profile__link" :href="`mailto:${COMPLIANCE_META.contactEmail}`">
              {{ COMPLIANCE_META.contactEmail }}
            </a>
            or follow our
            <NuxtLink class="bm-profile__link" to="/data-deletion">
              Data deletion &amp; request instructions
            </NuxtLink>.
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
            <svg
              class="bm-profile__signout-icon"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12.5 5.5V4.5C12.5 3.67 11.83 3 11 3H5.5C4.67 3 4 3.67 4 4.5V15.5C4 16.33 4.67 17 5.5 17H11C11.83 17 12.5 16.33 12.5 15.5V14.5M8.5 10H16.5M16.5 10L14 7.5M16.5 10L14 12.5"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            Sign out
          </UiButton>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Hallmark · checked: 2026-12-17 · genre: editorial · scope: app · copy: verbatim
 * floor: 0 FAIL · built: the project · redesign: polish · v2.0.0 */
.bm-profile {
  background-color: var(--bm-bg-canvas);
  width: 100%;
}

.bm-profile__shell {
  margin-inline: auto;
  max-width: var(--bm-container-max);
  padding: var(--bm-space-8) var(--bm-space-6) var(--bm-space-12);
  width: 100%;
}

.bm-profile__wrap {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
  max-width: 42rem;
}

.bm-profile__header {
  align-items: center;
  display: flex;
  gap: var(--bm-space-4);
}

.bm-profile__avatar {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border: 2px solid var(--bm-emblem-ring);
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--bm-emblem-ring-stroke);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  flex-shrink: 0;
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-2xl);
  font-weight: 600;
  height: 3.75rem;
  justify-content: center;
  overflow: hidden;
  width: 3.75rem;
}

.bm-profile__avatar-img {
  display: block;
  height: 100%;
  object-fit: cover;
  width: 100%;
}

.bm-profile__identity {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  min-width: 0;
}

.bm-profile__title-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-profile__title {
  font-size: var(--bm-text-3xl);
  line-height: var(--bm-leading-tight);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-profile__signin {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-profile__role-badge {
  background-color: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  line-height: 1.2;
  padding: 0.25rem var(--bm-space-3);
}

.bm-profile__card {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-profile__card-head {
  align-items: baseline;
  display: flex;
  gap: var(--bm-space-3);
  justify-content: space-between;
}

.bm-profile__card-title {
  font-size: var(--bm-text-xl);
  line-height: var(--bm-leading-snug);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-profile__counter {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  font-variant-numeric: tabular-nums;
}

.bm-profile__form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
}

.bm-profile__input:focus-visible {
  border-color: var(--bm-brand-primary);
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 1px;
}

.bm-profile__input:disabled {
  background-color: var(--bm-bg-inset);
  color: var(--bm-ink-muted);
  cursor: not-allowed;
}

.bm-profile__divider {
  border-top: 1px solid var(--bm-border-subtle);
}

/* Signature moment: published field-journal photo-credit specimen plate */
.bm-profile__credit-plate {
  background-color: var(--bm-bg-inset);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  padding: var(--bm-space-3) var(--bm-space-4);
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast);
}

.bm-profile__credit-plate--anonymous {
  background-color: var(--bm-bg-canvas);
  border-color: var(--bm-border-subtle);
}

.bm-profile__credit-label {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-profile__credit-value {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xl);
  font-style: italic;
  font-weight: 500;
  line-height: var(--bm-leading-snug);
  overflow-wrap: anywhere;
}

.bm-profile__actions {
  display: flex;
  justify-content: flex-start;
}

.bm-profile__copy {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-relaxed);
}

.bm-profile__link {
  color: var(--bm-brand-primary);
  font-weight: 600;
}

.bm-profile__link:hover {
  color: var(--bm-brand-primary-hover);
}

.bm-profile__link:active {
  color: var(--bm-ink-primary);
}

.bm-profile__link:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

.bm-profile__signout {
  display: flex;
  justify-content: flex-start;
}

.bm-profile__signout-icon {
  flex-shrink: 0;
  height: 1.05rem;
  width: 1.05rem;
}

@media (max-width: 640px) {
  .bm-profile__shell {
    padding: var(--bm-space-6) var(--bm-space-4) var(--bm-space-10);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-profile__credit-plate {
    transition: none;
  }
}
</style>
