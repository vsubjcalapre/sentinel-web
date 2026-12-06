<script setup lang="ts">
import { COMPLIANCE_META } from '~/data/compliance'
import type { UserRole } from '~/types/api'
import { sanitizeRedirectPath } from '~/utils/authGuard'

useHead({
  title: 'Sign in',
})

const route = useRoute()
const auth = useAuthSession()

const email = ref('')
const password = ref('')
const isSubmitting = ref(false)
const localError = ref<string | null>(null)

const redirectTarget = computed(() =>
  sanitizeRedirectPath(Array.isArray(route.query.redirect) ? route.query.redirect[0] : route.query.redirect),
)

const displayError = computed(() => localError.value ?? auth.authError.value)

async function onGoogleSignIn() {
  localError.value = null
  isSubmitting.value = true
  try {
    await auth.signInWithGoogle(redirectTarget.value)
  } finally {
    isSubmitting.value = false
  }
}

async function onPasswordSignIn() {
  localError.value = null
  if (!email.value.trim() || !password.value) {
    localError.value = 'Enter both email and password for your seeded test account.'
    return
  }

  isSubmitting.value = true
  try {
    const ok = await auth.signInWithPassword(email.value, password.value)
    if (ok) {
      await navigateTo(redirectTarget.value, { replace: true })
    }
  } finally {
    isSubmitting.value = false
  }
}

async function onMockRoleSignIn(role: UserRole) {
  localError.value = null
  isSubmitting.value = true
  try {
    const ok = await auth.signInAsMockRole(role)
    if (ok) {
      await navigateTo(redirectTarget.value, { replace: true })
    }
  } finally {
    isSubmitting.value = false
  }
}

async function onRetryProfile() {
  localError.value = null
  isSubmitting.value = true
  try {
    const ok = await auth.refreshProfile()
    if (ok) {
      await navigateTo(redirectTarget.value, { replace: true })
    }
  } finally {
    isSubmitting.value = false
  }
}

async function onSignOut() {
  localError.value = null
  isSubmitting.value = true
  try {
    await auth.signOut()
    await navigateTo('/', { replace: true })
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <section class="bm-auth-section" aria-labelledby="sign-in-heading">
    <div class="bm-container bm-auth-wrap">
      <div class="bm-auth-card">
        <p class="bm-auth-eyebrow">Contributor &amp; Reviewer Access</p>
        <h1 id="sign-in-heading" class="bm-auth-title">
          Sign in to {{ COMPLIANCE_META.appName }}
        </h1>
        <p class="bm-auth-lead">
          Public Visitors can explore approved Observations and read our
          <NuxtLink to="/privacy">Privacy Notice</NuxtLink> without signing in. Sign in with Google
          to submit Observations, track your records, or access Reviewer and Administrator tools.
        </p>

        <div
          v-if="displayError"
          class="bm-auth-alert"
          role="alert"
          data-testid="auth-error-alert"
        >
          <p>{{ displayError }}</p>
          <div v-if="auth.accessToken.value && !auth.isAuthenticated.value" class="bm-auth-alert__actions">
            <button
              type="button"
              class="bm-btn bm-btn--secondary"
              :disabled="isSubmitting"
              data-testid="retry-profile-btn"
              @click="onRetryProfile"
            >
              Retry profile check
            </button>
            <button
              type="button"
              class="bm-btn bm-btn--ghost"
              :disabled="isSubmitting"
              data-testid="error-sign-out-btn"
              @click="onSignOut"
            >
              Sign out
            </button>
          </div>
        </div>

        <div v-if="auth.isAuthenticated.value && auth.user.value" class="bm-auth-signed-in" data-testid="signed-in-panel">
          <p class="bm-auth-signed-in__summary">
            Signed in as <strong>{{ auth.user.value.displayName }}</strong>
            (<span class="bm-auth-role">{{ auth.user.value.role }}</span>).
          </p>
          <div class="bm-auth-signed-in__actions">
            <NuxtLink to="/explore" class="bm-btn bm-btn--primary">
              Explore observations
            </NuxtLink>
            <button
              type="button"
              class="bm-btn bm-btn--secondary"
              :disabled="isSubmitting"
              data-testid="sign-in-page-sign-out-btn"
              @click="onSignOut"
            >
              Sign out
            </button>
          </div>
        </div>

        <template v-else>
          <div class="bm-auth-primary">
            <button
              type="button"
              class="bm-btn bm-btn--primary bm-auth-google-btn"
              :disabled="isSubmitting"
              data-testid="google-sign-in-btn"
              @click="onGoogleSignIn"
            >
              <span>Continue with Google</span>
            </button>
            <p class="bm-auth-hint">
              Public registration is strictly Google-only. Your email stays in Supabase Auth and is
              never shown publicly or to Reviewers.
            </p>
          </div>

          <section
            v-if="auth.canUseTestPasswordAuth.value"
            class="bm-auth-dev-panel"
            aria-labelledby="test-password-heading"
            data-testid="test-password-form-section"
          >
            <h2 id="test-password-heading" class="bm-auth-dev-panel__title">
              Seeded Test Account Sign-In (Non-Production Only)
            </h2>
            <p class="bm-auth-dev-panel__note">
              Enabled only outside production for seeded test accounts.
            </p>
            <form class="bm-auth-form" @submit.prevent="onPasswordSignIn">
              <label class="bm-auth-field">
                <span>Email</span>
                <input
                  v-model="email"
                  type="email"
                  autocomplete="username"
                  required
                  data-testid="test-email-input"
                />
              </label>
              <label class="bm-auth-field">
                <span>Password</span>
                <input
                  v-model="password"
                  type="password"
                  autocomplete="current-password"
                  required
                  data-testid="test-password-input"
                />
              </label>
              <button
                type="submit"
                class="bm-btn bm-btn--secondary"
                :disabled="isSubmitting"
                data-testid="test-password-submit-btn"
              >
                Sign in with test account
              </button>
            </form>
          </section>

          <section
            v-if="auth.canUseMockAuth.value"
            class="bm-auth-dev-panel"
            aria-labelledby="mock-auth-heading"
            data-testid="mock-auth-section"
          >
            <h2 id="mock-auth-heading" class="bm-auth-dev-panel__title">
              Local Mock Session (Development Only)
            </h2>
            <p class="bm-auth-dev-panel__note">
              Uses in-memory fixture tokens against the mock API transport.
            </p>
            <div class="bm-auth-mock-actions">
              <button
                type="button"
                class="bm-btn bm-btn--secondary"
                :disabled="isSubmitting"
                data-testid="mock-signin-contributor"
                @click="onMockRoleSignIn('contributor')"
              >
                Contributor
              </button>
              <button
                type="button"
                class="bm-btn bm-btn--secondary"
                :disabled="isSubmitting"
                data-testid="mock-signin-reviewer"
                @click="onMockRoleSignIn('reviewer')"
              >
                Reviewer
              </button>
              <button
                type="button"
                class="bm-btn bm-btn--secondary"
                :disabled="isSubmitting"
                data-testid="mock-signin-administrator"
                @click="onMockRoleSignIn('administrator')"
              >
                Administrator
              </button>
            </div>
          </section>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bm-auth-section {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-12);
}

.bm-auth-wrap {
  display: flex;
  justify-content: center;
}

.bm-auth-card {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  max-width: 34rem;
  padding: var(--bm-space-8);
  width: 100%;
}

.bm-auth-eyebrow {
  color: var(--bm-brand-primary);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.bm-auth-title {
  font-size: clamp(1.75rem, 3vw, 2.25rem);
  line-height: 1.15;
}

.bm-auth-lead {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-base);
}

.bm-auth-alert {
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-primary);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  padding: var(--bm-space-4);
}

.bm-auth-alert__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-auth-primary {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-auth-google-btn {
  width: 100%;
}

.bm-auth-hint {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-auth-signed-in {
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  padding: var(--bm-space-5);
}

.bm-auth-signed-in__summary {
  color: var(--bm-ink-primary);
}

.bm-auth-role {
  text-transform: capitalize;
}

.bm-auth-signed-in__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-auth-dev-panel {
  border-top: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  padding-top: var(--bm-space-5);
}

.bm-auth-dev-panel__title {
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  letter-spacing: 0;
}

.bm-auth-dev-panel__note {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
}

.bm-auth-form {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-auth-field {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  font-size: var(--bm-text-sm);
  font-weight: 500;
}

.bm-auth-field input {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-base);
  padding: var(--bm-space-3);
}

.bm-auth-mock-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}
</style>
