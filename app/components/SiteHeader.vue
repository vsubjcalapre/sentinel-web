<script setup lang="ts">
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'

const route = useRoute()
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
          <rect width="36" height="36" rx="9" fill="var(--bm-brand-primary)" />
          <path
            d="M18 7.5C12.75 7.5 8.5 11.75 8.5 17C8.5 23.4 16.35 28.45 17.48 29.14C17.8 29.33 18.2 29.33 18.52 29.14C19.65 28.45 27.5 23.4 27.5 17C27.5 11.75 23.25 7.5 18 7.5Z"
            fill="var(--bm-bg-canvas)"
            fill-opacity="0.18"
            stroke="var(--bm-ink-inverse)"
            stroke-width="1.6"
          />
          <path
            d="M18 22.5C18 17.6 20.3 14.3 23.2 12.6C18.6 12.6 14.8 14.8 14.2 19.2C14.0 20.6 15.2 22.5 18 22.5Z"
            fill="var(--bm-ink-inverse)"
          />
          <path
            d="M18 22.5V16.8"
            stroke="var(--bm-brand-primary)"
            stroke-width="1.5"
            stroke-linecap="round"
          />
        </svg>
        <span class="bm-brand__text">
          <span class="bm-brand__name">{{ COMPLIANCE_META.appName }}</span>
          <span class="bm-brand__sub">by {{ COMPLIANCE_META.operatorName }}</span>
        </span>
      </NuxtLink>

      <nav class="bm-nav" aria-label="Compliance navigation">
        <NuxtLink
          v-for="item in COMPLIANCE_LINKS"
          :key="item.to"
          :to="item.to"
          class="bm-nav__link"
          :class="{ 'bm-nav__link--active': route.path === item.to }"
        >
          {{ item.shortLabel }}
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.bm-header {
  background-color: var(--bm-bg-surface);
  border-bottom: 1px solid var(--bm-border-subtle);
  position: sticky;
  top: 0;
  z-index: var(--bm-z-header);
}

.bm-header__inner {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  justify-content: space-between;
  min-height: var(--bm-nav-height);
  padding-block: var(--bm-space-2);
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
  font-size: var(--bm-text-lg);
  font-weight: 700;
}

.bm-brand__sub {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

.bm-nav {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-1);
}

.bm-nav__link {
  border-radius: var(--bm-radius-sm);
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  padding: var(--bm-space-2) var(--bm-space-3);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-nav__link:hover {
  background-color: var(--bm-bg-subtle);
  color: var(--bm-ink-primary);
}

.bm-nav__link--active {
  background-color: var(--bm-brand-soft);
  color: var(--bm-brand-primary);
  font-weight: 600;
}
</style>
