<script setup lang="ts">
import UiOwlMascot from '~/components/ui/OwlMascot.vue'
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'
import { getAccountNavLink, getPrimaryNavLinks, isNavLinkActive } from '~/utils/navigation'

const route = useRoute()
const { role, isAuthenticated, signOut } = useAuthSession()
const isMenuOpen = ref(false)
const isSigningOut = ref(false)
const isScrolled = ref(false)

function updateScrollState() {
  if (typeof window === 'undefined') return
  isScrolled.value = window.scrollY > 12
}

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
  updateScrollState()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', updateScrollState, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', updateScrollState)
})
</script>

<template>
  <header class="bm-header" :class="{ 'bm-header--scrolled': isScrolled }">
    <div class="bm-container bm-header__inner">
      <NuxtLink to="/" class="bm-brand" aria-label="BioMap Leyte — Home">
        <UiOwlMascot :size="44" />
        <span class="bm-brand__name">{{ COMPLIANCE_META.appName }}</span>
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
  transition: background-color 220ms ease, border-color 220ms ease, box-shadow 220ms ease,
    backdrop-filter 220ms ease;
  z-index: var(--bm-z-header);
}

.bm-header--scrolled {
  background-color: color-mix(in srgb, var(--bm-bg-surface) 74%, transparent);
  backdrop-filter: blur(16px) saturate(145%);
  -webkit-backdrop-filter: blur(16px) saturate(145%);
  border-bottom-color: var(--bm-border-subtle);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--bm-bg-surface) 92%, transparent),
    var(--bm-shadow-md);
}

@media (prefers-reduced-motion: reduce) {
  .bm-header {
    transition: none;
  }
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
  color: var(--bm-ink-wordmark);
  display: inline-flex;
  gap: var(--bm-space-3);
  text-decoration: none;
}

.bm-brand:hover {
  color: var(--bm-brand-primary);
}

.bm-brand__name {
  font-family: var(--bm-font-wordmark);
  font-size: 1.375rem;
  font-weight: 400;
  letter-spacing: 0.01em;
  line-height: 1;
  white-space: nowrap;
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
