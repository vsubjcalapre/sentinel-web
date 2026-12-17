<script setup lang="ts">
import UiOwlMascot from '~/components/ui/OwlMascot.vue'
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'
import {
  getAccountNavLink,
  getHeaderWorkspaceLink,
  getRoleLabel,
  getUserInitials,
  isNavLinkActive,
} from '~/utils/navigation'

const route = useRoute()
const { user, role, isAuthenticated, signOut } = useAuthSession()

const isMenuOpen = ref(false)
const isAccountMenuOpen = ref(false)
const isSigningOut = ref(false)
const isScrolled = ref(false)

const accountMenuRef = ref<HTMLElement | null>(null)
const accountTriggerRef = ref<HTMLButtonElement | null>(null)

function updateScrollState() {
  if (typeof window === 'undefined') return
  isScrolled.value = window.scrollY > 12
}

const workspaceLink = computed(() => getHeaderWorkspaceLink(role.value))
const accountLink = computed(() => getAccountNavLink(role.value))
const displayName = computed(() => user.value?.displayName?.trim() || 'Account')
const userInitials = computed(() => getUserInitials(user.value?.displayName))
const roleLabel = computed(() => (role.value ? getRoleLabel(role.value) : ''))

function toggleAccountMenu() {
  isAccountMenuOpen.value = !isAccountMenuOpen.value
}

function closeAccountMenu() {
  isAccountMenuOpen.value = false
}

async function onSignOut() {
  if (isSigningOut.value) return
  isSigningOut.value = true
  isMenuOpen.value = false
  isAccountMenuOpen.value = false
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
    isAccountMenuOpen.value = false
  },
)

const onKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (isAccountMenuOpen.value) {
    isAccountMenuOpen.value = false
    accountTriggerRef.value?.focus()
  }
  if (isMenuOpen.value) {
    isMenuOpen.value = false
  }
}

const onDocumentPointerDown = (event: PointerEvent) => {
  if (!isAccountMenuOpen.value) return
  const target = event.target as Node | null
  if (target && accountMenuRef.value && !accountMenuRef.value.contains(target)) {
    isAccountMenuOpen.value = false
  }
}

onMounted(() => {
  updateScrollState()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', updateScrollState, { passive: true })
  document.addEventListener('pointerdown', onDocumentPointerDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', updateScrollState)
  document.removeEventListener('pointerdown', onDocumentPointerDown)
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
          to="/privacy"
          class="bm-nav__link"
          :class="{ 'bm-nav__link--active': route.path === '/privacy' }"
        >
          Privacy
        </NuxtLink>

        <NuxtLink
          v-if="!isAuthenticated"
          :to="accountLink.to"
          class="bm-nav__signin"
          :class="{ 'bm-nav__signin--active': isNavLinkActive(route.path, accountLink) }"
          data-testid="nav-account-link"
        >
          {{ accountLink.label }}
        </NuxtLink>

        <NuxtLink
          :to="workspaceLink.to"
          class="bm-nav__workspace"
          data-testid="nav-workspace-cta"
        >
          <svg
            class="bm-nav__workspace-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          <span>{{ workspaceLink.label }}</span>
        </NuxtLink>

        <div v-if="isAuthenticated" ref="accountMenuRef" class="bm-account-menu">
          <button
            ref="accountTriggerRef"
            type="button"
            class="bm-account-trigger"
            :class="{ 'bm-account-trigger--open': isAccountMenuOpen }"
            aria-haspopup="menu"
            :aria-expanded="isAccountMenuOpen"
            aria-controls="site-account-menu"
            :aria-label="`Account menu for ${displayName}`"
            data-testid="nav-account-trigger"
            @click="toggleAccountMenu"
          >
            <span class="bm-account-avatar" aria-hidden="true">{{ userInitials }}</span>
            <svg
              class="bm-account-chevron"
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>

          <div
            v-if="isAccountMenuOpen"
            id="site-account-menu"
            class="bm-account-popover"
            role="menu"
            data-testid="nav-account-menu"
          >
            <div class="bm-account-popover__identity">
              <span class="bm-account-popover__name">{{ displayName }}</span>
              <span v-if="roleLabel" class="bm-account-popover__role">{{ roleLabel }}</span>
            </div>

            <hr class="bm-account-popover__divider" />

            <NuxtLink
              :to="accountLink.to"
              class="bm-account-popover__item"
              :class="{ 'bm-account-popover__item--active': isNavLinkActive(route.path, accountLink) }"
              role="menuitem"
              data-testid="nav-account-link"
              @click="closeAccountMenu"
            >
              <svg
                class="bm-account-popover__icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>{{ accountLink.label }}</span>
            </NuxtLink>

            <button
              type="button"
              class="bm-account-popover__item bm-account-popover__signout"
              role="menuitem"
              :disabled="isSigningOut"
              data-testid="nav-sign-out-btn"
              @click="onSignOut"
            >
              <svg
                class="bm-account-popover__icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Sign out</span>
            </button>
          </div>
        </div>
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
          :to="workspaceLink.to"
          class="bm-mobile-nav__workspace"
          @click="isMenuOpen = false"
        >
          <svg
            class="bm-nav__workspace-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          <span>{{ workspaceLink.label }}</span>
        </NuxtLink>

        <div v-if="isAuthenticated" class="bm-mobile-nav__identity">
          <span class="bm-account-avatar" aria-hidden="true">{{ userInitials }}</span>
          <div class="bm-mobile-nav__identity-text">
            <span class="bm-account-popover__name">{{ displayName }}</span>
            <span v-if="roleLabel" class="bm-account-popover__role">{{ roleLabel }}</span>
          </div>
        </div>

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
  background-color: color-mix(in srgb, var(--bm-bg-surface) 78%, transparent);
  backdrop-filter: blur(16px) saturate(145%);
  -webkit-backdrop-filter: blur(16px) saturate(145%);
  border-bottom-color: var(--bm-border-subtle);
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--bm-bg-surface) 92%, transparent),
    var(--bm-shadow-md);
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
  flex-wrap: nowrap;
  gap: var(--bm-space-3);
}

.bm-nav__link {
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  padding: var(--bm-space-2) var(--bm-space-3);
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

.bm-nav__signin {
  align-items: center;
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-size: var(--bm-text-sm);
  font-weight: 500;
  min-height: 2.375rem;
  padding: 0 var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-nav__signin:hover,
.bm-nav__signin--active {
  background-color: var(--bm-bg-surface);
  border-color: var(--bm-brand-primary);
}

.bm-nav__workspace,
.bm-mobile-nav__workspace {
  align-items: center;
  background-color: var(--bm-cta-gold);
  border: 1px solid var(--bm-lip-gold);
  border-radius: var(--bm-radius-md);
  box-shadow: 0 3px 0 var(--bm-lip-gold);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 700;
  gap: var(--bm-space-2);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), transform var(--bm-transition-fast),
    box-shadow var(--bm-transition-fast);
}

.bm-nav__workspace {
  display: inline-flex;
  min-height: 2.375rem;
  padding: 0 var(--bm-space-4);
  white-space: nowrap;
}

.bm-nav__workspace:hover,
.bm-mobile-nav__workspace:hover {
  background-color: var(--bm-cta-gold-hover);
}

.bm-nav__workspace:active,
.bm-mobile-nav__workspace:active {
  box-shadow: 0 1px 0 var(--bm-lip-gold);
  transform: translateY(2px);
}

.bm-nav__workspace-icon {
  flex-shrink: 0;
  height: 1rem;
  width: 1rem;
}

.bm-account-menu {
  position: relative;
}

.bm-account-trigger {
  align-items: center;
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-secondary);
  cursor: pointer;
  display: inline-flex;
  gap: var(--bm-space-1);
  min-height: 2.375rem;
  padding: var(--bm-space-1) var(--bm-space-2) var(--bm-space-1) var(--bm-space-1);
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast),
    color var(--bm-transition-fast);
}

.bm-account-trigger:hover,
.bm-account-trigger--open {
  border-color: var(--bm-border-strong);
  color: var(--bm-ink-primary);
}

.bm-account-avatar {
  align-items: center;
  background-color: var(--bm-brand-primary);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-inverse);
  display: inline-flex;
  flex-shrink: 0;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 700;
  height: 1.75rem;
  justify-content: center;
  letter-spacing: 0.02em;
  width: 1.75rem;
}

.bm-account-chevron {
  transition: transform var(--bm-transition-fast);
}

.bm-account-trigger--open .bm-account-chevron {
  transform: rotate(180deg);
}

.bm-account-popover {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  box-shadow: var(--bm-shadow-md);
  display: flex;
  flex-direction: column;
  min-width: 13.5rem;
  padding: var(--bm-space-2);
  position: absolute;
  right: 0;
  top: calc(100% + var(--bm-space-2));
  z-index: var(--bm-z-banner);
}

.bm-account-popover__identity {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: var(--bm-space-2) var(--bm-space-3);
}

.bm-account-popover__name {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  line-height: var(--bm-leading-snug);
  overflow-wrap: anywhere;
}

.bm-account-popover__role {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
  font-weight: 500;
  line-height: var(--bm-leading-snug);
}

.bm-account-popover__divider {
  border: 0;
  border-top: 1px solid var(--bm-border-hairline);
  margin: var(--bm-space-1) 0;
}

.bm-account-popover__item {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: var(--bm-radius-sm);
  color: var(--bm-ink-secondary);
  cursor: pointer;
  display: flex;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  gap: var(--bm-space-2);
  padding: var(--bm-space-2) var(--bm-space-3);
  text-align: left;
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
  width: 100%;
}

.bm-account-popover__item:hover,
.bm-account-popover__item--active {
  background-color: var(--bm-bg-nav-hover);
  color: var(--bm-ink-primary);
}

.bm-account-popover__signout:hover {
  background-color: var(--bm-status-danger-soft);
  color: var(--bm-status-danger);
}

.bm-account-popover__signout:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-account-popover__icon {
  flex-shrink: 0;
  height: 1rem;
  width: 1rem;
}

.bm-brand:focus-visible,
.bm-nav__link:focus-visible,
.bm-nav__signin:focus-visible,
.bm-nav__workspace:focus-visible,
.bm-account-trigger:focus-visible,
.bm-account-popover__item:focus-visible,
.bm-menu-btn:focus-visible,
.bm-mobile-nav__workspace:focus-visible,
.bm-mobile-nav__link:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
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

.bm-mobile-nav {
  background-color: var(--bm-bg-surface);
  border-top: 1px solid var(--bm-border-subtle);
  box-shadow: var(--bm-shadow-md);
}

.bm-mobile-nav__inner {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  padding-block: var(--bm-space-4);
}

.bm-mobile-nav__workspace {
  display: flex;
  justify-content: center;
  min-height: 2.75rem;
  padding: var(--bm-space-2) var(--bm-space-4);
}

.bm-mobile-nav__identity {
  align-items: center;
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  display: flex;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-1);
  padding: var(--bm-space-3);
}

.bm-mobile-nav__identity-text {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-width: 0;
}

.bm-mobile-nav__section-label {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  margin: var(--bm-space-2) 0 0;
  padding-inline: var(--bm-space-3);
}

.bm-mobile-nav__link {
  align-items: center;
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-secondary);
  display: flex;
  font-size: var(--bm-text-base);
  font-weight: 500;
  justify-content: space-between;
  padding: var(--bm-space-2) var(--bm-space-3);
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

.bm-mobile-nav__signout {
  background: transparent;
  border: 0;
  cursor: pointer;
  font-family: var(--bm-font-sans);
  text-align: left;
  width: 100%;
}

@media (max-width: 768px) {
  .bm-nav--desktop {
    display: none;
  }

  .bm-menu-btn {
    display: inline-flex;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-header,
  .bm-nav__link,
  .bm-nav__signin,
  .bm-nav__workspace,
  .bm-account-trigger,
  .bm-account-chevron,
  .bm-account-popover__item,
  .bm-menu-btn,
  .bm-mobile-nav__link {
    transition: none;
  }
}
</style>
