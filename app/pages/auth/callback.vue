<script setup lang="ts">
import { sanitizeRedirectPath } from '~/utils/authGuard'

useHead({
  title: 'Completing sign in',
})

const route = useRoute()
const auth = useAuthSession()

const statusMessage = ref('Completing your Google Sign-In...')
const callbackError = ref<string | null>(null)
const isWorking = ref(true)

const redirectTarget = computed(() =>
  sanitizeRedirectPath(Array.isArray(route.query.redirect) ? route.query.redirect[0] : route.query.redirect),
)

async function finishCallback() {
  isWorking.value = true
  callbackError.value = null

  const errorParam = Array.isArray(route.query.error_description)
    ? route.query.error_description[0]
    : route.query.error_description ?? route.query.error
  if (typeof errorParam === 'string' && errorParam.trim()) {
    callbackError.value = errorParam.trim()
    isWorking.value = false
    return
  }

  const code = Array.isArray(route.query.code) ? route.query.code[0] : route.query.code
  if (typeof code !== 'string' || !code.trim()) {
    callbackError.value = 'Missing authorization code from Google Sign-In. Please try signing in again.'
    isWorking.value = false
    return
  }

  const ok = await auth.handleOAuthCallback(code)
  if (ok) {
    await navigateTo(redirectTarget.value, { replace: true })
    return
  }

  callbackError.value = auth.authError.value ?? 'Unable to complete sign-in.'
  isWorking.value = false
}

async function onRetryProfile() {
  isWorking.value = true
  callbackError.value = null
  const ok = await auth.refreshProfile()
  if (ok) {
    await navigateTo(redirectTarget.value, { replace: true })
    return
  }
  callbackError.value = auth.authError.value ?? 'Unable to load your BioMap Leyte profile.'
  isWorking.value = false
}

async function onSignOut() {
  isWorking.value = true
  await auth.signOut()
  await navigateTo('/sign-in', { replace: true })
}

onMounted(() => {
  void finishCallback()
})
</script>

<template>
  <section class="bm-callback-section" aria-labelledby="callback-heading">
    <div class="bm-container bm-callback-wrap">
      <div class="bm-callback-card">
        <h1 id="callback-heading" class="bm-callback-title">Signing you in</h1>

        <p v-if="isWorking" class="bm-callback-status" data-testid="callback-loading">
          {{ statusMessage }}
        </p>

        <div v-else-if="callbackError" class="bm-callback-error" role="alert" data-testid="callback-error">
          <p>{{ callbackError }}</p>
          <div class="bm-callback-actions">
            <button
              v-if="auth.accessToken.value"
              type="button"
              class="bm-btn bm-btn--primary"
              data-testid="callback-retry-btn"
              @click="onRetryProfile"
            >
              Retry profile check
            </button>
            <NuxtLink to="/sign-in" class="bm-btn bm-btn--secondary">
              Back to Sign in
            </NuxtLink>
            <button
              v-if="auth.accessToken.value"
              type="button"
              class="bm-btn bm-btn--ghost"
              data-testid="callback-sign-out-btn"
              @click="onSignOut"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bm-callback-section {
  background-color: var(--bm-bg-canvas);
  padding-block: var(--bm-space-12);
}

.bm-callback-wrap {
  display: flex;
  justify-content: center;
}

.bm-callback-card {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-sm);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  max-width: 30rem;
  padding: var(--bm-space-8);
  width: 100%;
}

.bm-callback-title {
  font-size: 1.75rem;
}

.bm-callback-status {
  color: var(--bm-ink-secondary);
}

.bm-callback-error {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-callback-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}
</style>
