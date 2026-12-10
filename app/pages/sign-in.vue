<script setup lang="ts">
import UiOwlMascot from '~/components/ui/OwlMascot.vue'
import { COMPLIANCE_META } from '~/data/compliance'
import type { UserRole } from '~/types/api'
import { resolvePostSignInPath, sanitizeRedirectPath } from '~/utils/authGuard'

useHead({
  title: 'Sign in',
})

const route = useRoute()
const auth = useAuthSession()

const email = ref('')
const password = ref('')
const isSubmitting = ref(false)
const localError = ref<string | null>(null)

const redirectTarget = computed(() => sanitizeRedirectPath(route.query.redirect))
const postSignInPath = () => resolvePostSignInPath(auth.user.value, route.query.redirect)

const displayError = computed(() => localError.value ?? auth.authError.value)

async function runSubmit(action: () => Promise<void>) {
  localError.value = null
  isSubmitting.value = true
  try {
    await action()
  } finally {
    isSubmitting.value = false
  }
}

async function onGoogleSignIn() {
  await runSubmit(async () => {
    await auth.signInWithGoogle(redirectTarget.value)
  })
}

async function onPasswordSignIn() {
  if (!email.value.trim() || !password.value) {
    localError.value = 'Enter both email and password for your seeded test account.'
    return
  }

  await runSubmit(async () => {
    const ok = await auth.signInWithPassword(email.value, password.value)
    if (ok) {
      await navigateTo(postSignInPath(), { replace: true })
    }
  })
}

async function onMockRoleSignIn(role: UserRole) {
  await runSubmit(async () => {
    const ok = await auth.signInAsMockRole(role)
    if (ok) {
      await navigateTo(postSignInPath(), { replace: true })
    }
  })
}

async function onRetryProfile() {
  await runSubmit(async () => {
    const ok = await auth.refreshProfile()
    if (ok) {
      await navigateTo(postSignInPath(), { replace: true })
    }
  })
}

async function onSignOut() {
  await runSubmit(async () => {
    await auth.signOut()
    await navigateTo('/', { replace: true })
  })
}
</script>

<template>
  <section class="bm-auth-section" aria-labelledby="sign-in-heading">
    <div class="bm-container bm-auth-wrap">
      <div class="bm-auth-grid">
        <div class="bm-card bm-auth-card">
          <div class="bm-auth-brand">
            <UiOwlMascot :size="52" />
            <span class="bm-auth-eyebrow">{{ COMPLIANCE_META.operatorName }}</span>
          </div>
          <h1 id="sign-in-heading" class="bm-auth-title">
            Sign in to {{ COMPLIANCE_META.appName }}
          </h1>
          <p class="bm-auth-lead">
            Use the same Google account as the Android app. Your observations show up in both.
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
              class="bm-btn bm-btn--secondary bm-auth-google-btn"
              :disabled="isSubmitting"
              data-testid="google-sign-in-btn"
              @click="onGoogleSignIn"
            >
              <span>Continue with Google</span>
            </button>
            <NuxtLink to="/" class="bm-auth-browse-link">
              Browse the map without signing in
            </NuxtLink>
            <p class="bm-auth-hint">
              Google is the only way to create an account. Read the
              <NuxtLink to="/privacy">Privacy Notice</NuxtLink> before you sign in.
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

        <aside class="bm-card bm-card--dark bm-auth-android" aria-labelledby="android-promo-heading">
          <div class="bm-auth-android__copy">
            <h2 id="android-promo-heading" class="bm-auth-android__title">
              In the field? Use the Android app.
            </h2>
            <p>
              Take photos with no signal. They save as Drafts on your phone and sync on their own
              when you’re back online.
            </p>
          </div>
          <div class="bm-auth-phone" aria-hidden="true">
            <div class="bm-auth-phone__screen" />
            <div class="bm-auth-phone__bar">
              <span class="bm-auth-phone__dot" />
              <span class="bm-auth-phone__shutter" />
              <span class="bm-auth-phone__dot" />
            </div>
          </div>
          <NuxtLink to="/privacy" class="bm-btn bm-btn--primary bm-auth-android__cta">
            Learn about mobile privacy
          </NuxtLink>
        </aside>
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

.bm-auth-grid {
  align-items: stretch;
  display: grid;
  gap: var(--bm-space-6);
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  max-width: 58rem;
  width: 100%;
}

.bm-auth-card {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  padding: var(--bm-space-8);
  width: 100%;
}

.bm-auth-brand {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-auth-eyebrow {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.bm-auth-browse-link {
  align-self: center;
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
}

.bm-auth-android {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
  justify-content: space-between;
  padding: var(--bm-space-8);
}

.bm-auth-android__copy {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
}

.bm-auth-android__title {
  font-size: 1.5rem;
  line-height: 1.2;
}

.bm-auth-phone {
  align-self: center;
  background-color: var(--bm-bg-surface);
  border-radius: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  padding: var(--bm-space-3);
  width: 9.5rem;
}

.bm-auth-phone__screen {
  background-color: #c8b69e;
  border-radius: 0.75rem;
  height: 10rem;
}

.bm-auth-phone__bar {
  align-items: center;
  display: flex;
  justify-content: space-around;
  padding-bottom: var(--bm-space-1);
}

.bm-auth-phone__dot {
  background-color: var(--bm-border-strong);
  border-radius: var(--bm-radius-pill);
  height: 0.35rem;
  width: 1.1rem;
}

.bm-auth-phone__shutter {
  background-color: var(--bm-cta-gold);
  border-radius: 50%;
  height: 1.75rem;
  width: 1.75rem;
}

.bm-auth-android__cta {
  align-self: flex-start;
}

@media (max-width: 800px) {
  .bm-auth-grid {
    grid-template-columns: 1fr;
  }
}

.bm-auth-title {
  font-size: clamp(1.75rem, 3vw, 2.25rem);
  line-height: 1.15;
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-auth-lead {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-base);
}

.bm-auth-alert {
  background-color: var(--bm-bg-canvas);
  border-top: 1px solid var(--bm-border-strong);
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
  border-top: 1px solid var(--bm-border-subtle);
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
  min-height: 2.875rem;
  padding: var(--bm-space-3);
  transition: border-color var(--bm-transition-fast), background-color var(--bm-transition-fast);
}

.bm-auth-field input:hover:not(:disabled) {
  border-color: var(--bm-brand-primary);
}

.bm-auth-field input:disabled {
  background-color: var(--bm-bg-canvas);
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-auth-mock-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}
</style>
