<script setup lang="ts">
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'
import { getAccountNavLink, getPrimaryNavLinks, isNavLinkActive } from '~/utils/navigation'

const route = useRoute()
const { role, isAuthenticated, signOut } = useAuthSession()
const isMenuOpen = ref(false)
const isSigningOut = ref(false)

const primaryLinks = computed(() => getPrimaryNavLinks(role.value))
const accountLink = computed(() => getAccountNavLink(role.value))

async function onSignOut() {
  if (isSigningOut.value) return
  isSigningOut.value = true
  isMenuOpen.value = false
  try {
    await signOut()
    await navigateTo('/', { replace: true })
  } finally {
    isSigningOut.value = false
  }
}

watch(
  () => route.path,
  () => {
    isMenuOpen.value = false
  },
)

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && isMenuOpen.value) {
    isMenuOpen.value = false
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
  <header class="bm-header">
    <div class="bm-container bm-header__inner">
      <NuxtLink to="/" class="bm-brand" aria-label="BioMap Leyte — Home">
        <svg
          class="bm-brand__icon"
          viewBox="0 0 36 36"
          width="32"
          height="32"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M18.6 3.5C27.2 3.5 32.5 8.8 32.2 17.8C31.9 26.8 25.8 32.5 17.6 32.5C9.4 32.5 3.6 26.4 3.8 17.6C4 8.8 10 3.5 18.6 3.5Z"
            fill="var(--bm-brand-primary)"
          />
          <path
            d="M12.2 24.4C11.4 17.5 15.8 11.4 24.5 10.6C24.2 18.4 19.6 23.6 12.2 24.4Z"
            fill="var(--bm-emblem-leaf)"
          />
          <path
            d="M10.8 26.4C13.4 22.2 17.2 18.5 21.8 15.6"
            stroke="var(--bm-bg-surface)"
            stroke-width="1.8"
            stroke-linecap="round"
          />
        </svg>
        <span class="bm-brand__text">
          <span class="bm-brand__name">{{ COMPLIANCE_META.appName }}</span>
          <span class="bm-brand__sub">by {{ COMPLIANCE_META.operatorName }}</span>
        </span>
      </NuxtLink>

      <nav class="bm-nav bm-nav--desktop" aria-label="Primary navigation">
        <NuxtLink
          v-for="item in primaryLinks"
          :key="item.to"
          :to="item.to"
          class="bm-nav__link"
          :class="{ 'bm-nav__link--active': isNavLinkActive(route.path, item) }"
        >
          {{ item.label }}
        </NuxtLink>

        <span class="bm-nav__divider" aria-hidden="true" />

        <NuxtLink
          to="/privacy"
          class="bm-nav__link"
          :class="{ 'bm-nav__link--active': route.path === '/privacy' }"
        >
          Privacy
        </NuxtLink>

        <NuxtLink
          :to="accountLink.to"
          class="bm-nav__account"
          :class="{ 'bm-nav__account--active': isNavLinkActive(route.path, accountLink) }"
          data-testid="nav-account-link"
        >
          {{ accountLink.label }}
        </NuxtLink>

        <button
          v-if="isAuthenticated"
          type="button"
          class="bm-nav__signout"
          :disabled="isSigningOut"
          data-testid="nav-sign-out-btn"
          @click="onSignOut"
        >
          Sign out
        </button>
      </nav>

      <button
        type="button"
        class="bm-menu-btn"
        :aria-expanded="isMenuOpen"
        aria-controls="site-mobile-nav"
        aria-label="Toggle navigation menu"
        data-testid="mobile-menu-toggle"
        @click="isMenuOpen = !isMenuOpen"
      >
        <svg v-if="!isMenuOpen" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
        <svg v-else width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <nav
      v-if="isMenuOpen"
      id="site-mobile-nav"
      class="bm-mobile-nav"
      aria-label="Mobile navigation"
      data-testid="mobile-nav"
    >
      <div class="bm-container bm-mobile-nav__inner">
        <NuxtLink
          v-for="item in primaryLinks"
          :key="item.to"
          :to="item.to"
          class="bm-mobile-nav__link"
          :class="{ 'bm-mobile-nav__link--active': isNavLinkActive(route.path, item) }"
          @click="isMenuOpen = false"
        >
          <span>{{ item.label }}</span>
        </NuxtLink>

        <NuxtLink
          :to="accountLink.to"
          class="bm-mobile-nav__link"
          :class="{ 'bm-mobile-nav__link--active': isNavLinkActive(route.path, accountLink) }"
          @click="isMenuOpen = false"
        >
          <span>{{ accountLink.label }}</span>
        </NuxtLink>

        <button
          v-if="isAuthenticated"
          type="button"
          class="bm-mobile-nav__link bm-mobile-nav__signout"
          :disabled="isSigningOut"
          data-testid="mobile-sign-out-btn"
          @click="onSignOut"
        >
          <span>Sign out</span>
        </button>

        <p class="bm-mobile-nav__section-label">Policies &amp; Privacy</p>

        <NuxtLink
          v-for="item in COMPLIANCE_LINKS"
          :key="item.to"
          :to="item.to"
          class="bm-mobile-nav__link"
          :class="{ 'bm-mobile-nav__link--active': route.path === item.to }"
          @click="isMenuOpen = false"
        >
          <span>{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.bm-header {
  background-color: var(--bm-bg-canvas);
  border-bottom: 1px solid var(--bm-border-hairline);
  position: sticky;
  top: 0;
  z-index: var(--bm-z-header);
}

.bm-header__inner {
  align-items: center;
  display: flex;
  gap: var(--bm-space-4);
  justify-content: space-between;
  min-height: var(--bm-nav-height);
}

.bm-brand {
  align-items: center;
  color: var(--bm-ink-primary);
  display: inline-flex;
  gap: var(--bm-space-3);
  text-decoration: none;
}

.bm-brand:hover {
  color: var(--bm-brand-primary);
}

.bm-brand__icon {
  flex-shrink: 0;
}

.bm-brand__text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.bm-brand__name {
  font-family: var(--bm-font-display);
  font-size: 1.1875rem;
  font-weight: 500;
  letter-spacing: -0.015em;
}

.bm-brand__sub {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-nav--desktop {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-1);
}

.bm-nav__link {
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  padding: var(--bm-space-2) var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-nav__link:hover {
  background-color: var(--bm-bg-nav-hover);
  color: var(--bm-ink-primary);
}

.bm-nav__link--active {
  background-color: var(--bm-brand-soft);
  color: var(--bm-brand-primary);
  font-weight: 600;
}

.bm-nav__divider {
  background-color: var(--bm-border-subtle);
  height: var(--bm-space-5);
  margin-inline: var(--bm-space-1);
  width: 1px;
}

.bm-nav__account {
  align-items: center;
  border: 1px solid var(--bm-brand-primary);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-brand-primary);
  display: inline-flex;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  margin-left: var(--bm-space-1);
  min-height: 2.5rem;
  padding: var(--bm-space-2) var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-nav__account:hover,
.bm-nav__account--active {
  background-color: var(--bm-brand-primary);
  color: var(--bm-ink-inverse);
}

.bm-nav__signout {
  background-color: transparent;
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-secondary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  min-height: 2.5rem;
  padding: var(--bm-space-2) var(--bm-space-4);
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast),
    border-color var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-nav__signout:hover {
  background-color: var(--bm-bg-nav-hover);
  border-color: var(--bm-border-strong);
  color: var(--bm-ink-primary);
}

.bm-nav__signout:active {
  transform: translateY(1px);
}

.bm-nav__signout:disabled {
  cursor: not-allowed;
  opacity: 0.55;
  transform: none;
}

.bm-mobile-nav__signout {
  background: transparent;
  border: 0;
  cursor: pointer;
  font-family: var(--bm-font-sans);
  text-align: left;
  width: 100%;
}

.bm-menu-btn {
  align-items: center;
  background-color: transparent;
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  cursor: pointer;
  display: none;
  height: 2.5rem;
  justify-content: center;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast);
  width: 2.5rem;
}

.bm-menu-btn:hover {
  background-color: var(--bm-bg-surface);
  border-color: var(--bm-border-strong);
}

.bm-menu-btn:active {
  transform: translateY(1px);
}

.bm-menu-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
  transform: none;
}

.bm-mobile-nav {
  background-color: var(--bm-bg-surface);
  border-top: 1px solid var(--bm-border-subtle);
  box-shadow: var(--bm-shadow-md);
}

.bm-mobile-nav__inner {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  padding-block: var(--bm-space-3);
}

.bm-mobile-nav__section-label {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  margin: var(--bm-space-3) 0 var(--bm-space-1);
  padding-inline: var(--bm-space-4);
}

.bm-mobile-nav__link {
  align-items: center;
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-secondary);
  display: flex;
  font-size: var(--bm-text-base);
  font-weight: 500;
  justify-content: space-between;
  padding: var(--bm-space-3) var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-mobile-nav__link:hover {
  background-color: var(--bm-bg-canvas);
  color: var(--bm-ink-primary);
}

.bm-mobile-nav__link--active {
  background-color: var(--bm-brand-soft);
  color: var(--bm-brand-primary);
  font-weight: 600;
}

@media (max-width: 768px) {
  .bm-nav--desktop {
    display: none;
  }

  .bm-menu-btn {
    display: inline-flex;
  }
}
</style>
