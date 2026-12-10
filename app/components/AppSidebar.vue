<script setup lang="ts">
import UiOwlMascot from '~/components/ui/OwlMascot.vue'
import { COMPLIANCE_META } from '~/data/compliance'
import { getAccountNavLink, isNavLinkActive } from '~/utils/navigation'

const route = useRoute()
const { role, isAuthenticated, signOut } = useAuthSession()

const isDrawerOpen = ref(false)
const isSigningOut = ref(false)

const accountLink = computed(() => getAccountNavLink(role.value))
const canReview = computed(() => role.value === 'reviewer' || role.value === 'administrator')
const canViewReports = computed(() => role.value === 'administrator')

async function onSignOut() {
  if (isSigningOut.value) return
  isSigningOut.value = true
  isDrawerOpen.value = false
  try {
    await signOut()
    await navigateTo('/', { replace: true })
  } finally {
    isSigningOut.value = false
  }
}

function closeDrawer() {
  isDrawerOpen.value = false
}

watch(
  () => route.path,
  () => {
    isDrawerOpen.value = false
  },
)

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isDrawerOpen.value) {
    isDrawerOpen.value = false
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
  <!-- Mobile top bar (shown <= 900px) -->
  <header class="bm-sidebar-mobile-bar">
    <NuxtLink to="/" class="bm-sidebar-brand" aria-label="BioMap Leyte — Home">
      <UiOwlMascot :size="36" />
      <span class="bm-sidebar-brand__name">{{ COMPLIANCE_META.appName }}</span>
    </NuxtLink>

    <button
      type="button"
      class="bm-sidebar-menu-btn"
      :aria-expanded="isDrawerOpen"
      aria-controls="workspace-sidebar-nav"
      aria-label="Toggle workspace navigation"
      data-testid="sidebar-mobile-toggle"
      @click="isDrawerOpen = !isDrawerOpen"
    >
      <svg v-if="!isDrawerOpen" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
      <svg v-else width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    </button>
  </header>

  <div
    v-if="isDrawerOpen"
    class="bm-sidebar-backdrop"
    aria-hidden="true"
    @click="closeDrawer"
  />

  <aside
    id="workspace-sidebar-nav"
    class="bm-sidebar"
    :class="{ 'bm-sidebar--open': isDrawerOpen }"
    aria-label="Workspace navigation"
    data-testid="app-sidebar"
  >
    <div class="bm-sidebar__top">
      <NuxtLink to="/" class="bm-sidebar-brand bm-sidebar-brand--desktop" aria-label="BioMap Leyte — Home">
        <UiOwlMascot :size="40" />
        <span class="bm-sidebar-brand__name">{{ COMPLIANCE_META.appName }}</span>
      </NuxtLink>

      <NuxtLink
        to="/submit"
        class="bm-sidebar-cta"
        data-testid="sidebar-new-observation-cta"
        @click="closeDrawer"
      >
        <svg class="bm-sidebar-cta__plus" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span>New observation</span>
      </NuxtLink>

      <nav class="bm-sidebar-nav" aria-label="Primary workspace links">
        <NuxtLink
          to="/explore"
          class="bm-sidebar-link"
          :class="{ 'bm-sidebar-link--active': isNavLinkActive(route.path, { to: '/explore', label: 'Explore' }) }"
          @click="closeDrawer"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
              <line x1="9" y1="3" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="21" />
            </svg>
            <span>Explore</span>
          </span>
        </NuxtLink>

        <NuxtLink
          v-if="isAuthenticated"
          to="/my-observations"
          class="bm-sidebar-link"
          :class="{ 'bm-sidebar-link--active': isNavLinkActive(route.path, { to: '/my-observations', label: 'My Observations' }) }"
          @click="closeDrawer"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="13" y2="17" />
            </svg>
            <span>My Observations</span>
          </span>
        </NuxtLink>

        <NuxtLink
          v-if="canReview"
          to="/review"
          class="bm-sidebar-link"
          :class="{ 'bm-sidebar-link--active': isNavLinkActive(route.path, { to: '/review', label: 'Review Queue' }) }"
          @click="closeDrawer"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>Review queue</span>
          </span>
          <span class="bm-sidebar-role-pill">Reviewer</span>
        </NuxtLink>

        <NuxtLink
          v-if="canViewReports"
          to="/reports"
          class="bm-sidebar-link"
          :class="{ 'bm-sidebar-link--active': isNavLinkActive(route.path, { to: '/reports', label: 'Reports' }) }"
          @click="closeDrawer"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
            <span>Reports</span>
          </span>
          <span class="bm-sidebar-role-pill">Admin</span>
        </NuxtLink>

        <NuxtLink
          :to="accountLink.to"
          class="bm-sidebar-link"
          :class="{ 'bm-sidebar-link--active': isNavLinkActive(route.path, accountLink) }"
          data-testid="sidebar-account-link"
          @click="closeDrawer"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>{{ accountLink.label }}</span>
          </span>
        </NuxtLink>
      </nav>

      <hr class="bm-sidebar-divider" />

      <nav class="bm-sidebar-nav" aria-label="Privacy and compliance">
        <NuxtLink
          to="/privacy"
          class="bm-sidebar-link"
          :class="{ 'bm-sidebar-link--active': route.path === '/privacy' }"
          data-testid="sidebar-privacy-link"
          @click="closeDrawer"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span>Privacy Notice</span>
          </span>
        </NuxtLink>

        <button
          v-if="isAuthenticated"
          type="button"
          class="bm-sidebar-link bm-sidebar-signout"
          :disabled="isSigningOut"
          data-testid="sidebar-sign-out-btn"
          @click="onSignOut"
        >
          <span class="bm-sidebar-link__lead">
            <svg class="bm-sidebar-link__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Sign out</span>
          </span>
        </button>
      </nav>
    </div>
  </aside>
</template>

<style scoped>
.bm-sidebar-mobile-bar {
  align-items: center;
  background-color: var(--bm-bg-surface);
  border-bottom: 1px solid var(--bm-border-subtle);
  display: none;
  justify-content: space-between;
  padding: var(--bm-space-3) var(--bm-space-4);
  position: relative;
  z-index: var(--bm-z-header);
}

.bm-sidebar-backdrop {
  background-color: var(--bm-bg-backdrop);
  inset: 0;
  position: fixed;
  z-index: 45;
}

.bm-sidebar {
  background-color: var(--bm-bg-surface);
  border-right: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  height: 100vh;
  padding: var(--bm-space-5) var(--bm-space-4);
  width: 15.5rem;
  z-index: 30;
}

@media (min-width: 901px) {
  .bm-sidebar {
    position: sticky;
    top: 0;
  }
}

.bm-sidebar__top {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
}

.bm-sidebar-brand {
  align-items: center;
  color: var(--bm-ink-wordmark);
  display: inline-flex;
  gap: var(--bm-space-2);
  padding-inline: var(--bm-space-1);
  text-decoration: none;
}

.bm-sidebar-brand:hover {
  color: var(--bm-brand-primary);
}

.bm-sidebar-brand__name {
  font-family: var(--bm-font-wordmark);
  font-size: 1.25rem;
  font-weight: 400;
  letter-spacing: 0.01em;
  line-height: 1;
  white-space: nowrap;
}

.bm-sidebar-cta {
  align-items: center;
  background-color: var(--bm-cta-gold);
  border: 1px solid var(--bm-lip-gold);
  border-radius: var(--bm-radius-md);
  box-shadow: 0 3px 0 var(--bm-lip-gold);
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 700;
  gap: var(--bm-space-2);
  justify-content: center;
  min-height: 2.75rem;
  padding: var(--bm-space-2) var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), transform var(--bm-transition-fast),
    box-shadow var(--bm-transition-fast);
}

.bm-sidebar-cta:hover {
  background-color: var(--bm-cta-gold-hover);
}

.bm-sidebar-cta:active {
  box-shadow: 0 1px 0 var(--bm-lip-gold);
  transform: translateY(2px);
}

.bm-sidebar-cta__plus {
  height: 1rem;
  width: 1rem;
}

.bm-sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
}

.bm-sidebar-link {
  align-items: center;
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-secondary);
  display: flex;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  gap: var(--bm-space-2);
  justify-content: space-between;
  padding: 0.6rem var(--bm-space-3);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-sidebar-link:hover {
  background-color: var(--bm-bg-nav-hover);
  color: var(--bm-ink-primary);
}

.bm-sidebar-link--active {
  background-color: var(--bm-bg-subtle);
  color: var(--bm-ink-primary);
  font-weight: 600;
}

.bm-sidebar-link__lead {
  align-items: center;
  display: inline-flex;
  gap: var(--bm-space-3);
  min-width: 0;
}

.bm-sidebar-link__icon {
  color: var(--bm-ink-muted);
  flex-shrink: 0;
  height: 1.125rem;
  width: 1.125rem;
}

.bm-sidebar-link--active .bm-sidebar-link__icon,
.bm-sidebar-link:hover .bm-sidebar-link__icon {
  color: var(--bm-brand-primary);
}

.bm-sidebar-role-pill {
  background-color: var(--bm-bg-inset);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-muted);
  font-size: 0.6875rem;
  font-weight: 600;
  padding: 0.1rem 0.45rem;
  white-space: nowrap;
}

.bm-sidebar-divider {
  border: 0;
  border-top: 1px solid var(--bm-border-hairline);
  margin: var(--bm-space-1) 0;
}

.bm-sidebar-signout {
  background: transparent;
  border: 0;
  cursor: pointer;
  text-align: left;
  width: 100%;
}

.bm-sidebar-signout:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-sidebar-menu-btn {
  align-items: center;
  background-color: transparent;
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: inline-flex;
  height: 2.375rem;
  justify-content: center;
  width: 2.375rem;
}

@media (max-width: 900px) {
  .bm-sidebar-mobile-bar {
    display: flex;
  }

  .bm-sidebar {
    bottom: 0;
    box-shadow: var(--bm-shadow-lg);
    left: 0;
    position: fixed;
    top: 0;
    transform: translateX(-100%);
    transition: transform 180ms ease;
    z-index: 50;
  }

  .bm-sidebar--open {
    transform: translateX(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-sidebar,
  .bm-sidebar-cta,
  .bm-sidebar-link {
    transition-duration: 0.01ms;
  }
}
</style>
