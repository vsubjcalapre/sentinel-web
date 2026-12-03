<script setup lang="ts">
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'

const route = useRoute()
const { initConsent } = useCookieConsent()

onMounted(() => {
  initConsent()
})

const currentDoc = computed(
  () => COMPLIANCE_LINKS.find((item) => item.to === route.path) ?? COMPLIANCE_LINKS[0],
)
</script>

<template>
  <div class="bm-shell">
    <SiteHeader />
    <main class="bm-main">
      <div class="bm-container bm-compliance-grid">
        <aside class="bm-compliance-sidebar" aria-label="Legal documents">
          <p class="bm-eyebrow">Compliance Center</p>
          <ul class="bm-compliance-nav">
            <li v-for="item in COMPLIANCE_LINKS" :key="item.to">
              <NuxtLink
                :to="item.to"
                class="bm-compliance-nav__link"
                :class="{ 'bm-compliance-nav__link--active': route.path === item.to }"
              >
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>

          <div class="bm-compliance-meta">
            <p class="bm-compliance-meta__row">
              <strong>Policy version:</strong>
              <code class="bm-code">v{{ COMPLIANCE_META.policyVersion }}</code>
            </p>
            <p class="bm-compliance-meta__row">
              <strong>Effective:</strong> {{ COMPLIANCE_META.policyEffectiveDate }}
            </p>
            <p class="bm-compliance-meta__row">
              <strong>Public access:</strong> Open without signing in
            </p>
            <p class="bm-compliance-meta__row">
              <strong>Contact:</strong>
              <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>
            </p>
          </div>
        </aside>

        <article class="bm-card bm-compliance-paper">
          <header class="bm-compliance-header">
            <p class="bm-eyebrow">{{ COMPLIANCE_META.appName }} &middot; Legal &amp; Privacy</p>
            <h1 class="bm-compliance-title">{{ currentDoc?.label }}</h1>
            <p class="bm-compliance-subtitle">
              Effective {{ COMPLIANCE_META.policyEffectiveDate }} &middot; Version
              {{ COMPLIANCE_META.policyVersion }} &middot; Operated by {{ COMPLIANCE_META.operatorName }}
            </p>
          </header>

          <div class="bm-prose">
            <slot />
          </div>
        </article>
      </div>
    </main>
    <SiteFooter />
    <CookieNotice />
    <CookiePreferencesModal />
  </div>
</template>

<style scoped>
.bm-compliance-grid {
  align-items: start;
  display: grid;
  gap: var(--bm-space-8);
  grid-template-columns: 15.5rem minmax(0, 1fr);
  padding-top: var(--bm-space-10);
}

.bm-compliance-sidebar {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  position: sticky;
  top: calc(var(--bm-nav-height) + var(--bm-space-6));
}

.bm-compliance-nav {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  list-style: none;
  margin: 0;
  padding: 0;
}

.bm-compliance-nav__link {
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-secondary);
  display: block;
  font-size: var(--bm-text-sm);
  font-weight: 500;
  padding: var(--bm-space-2) var(--bm-space-3);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-compliance-nav__link:hover {
  background-color: var(--bm-bg-subtle);
  color: var(--bm-ink-primary);
}

.bm-compliance-nav__link--active {
  background-color: var(--bm-brand-soft);
  color: var(--bm-brand-primary);
  font-weight: 700;
}

.bm-compliance-meta {
  background-color: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  padding: var(--bm-space-4);
}

.bm-compliance-meta__row {
  font-size: var(--bm-text-xs);
  line-height: var(--bm-leading-normal);
  overflow-wrap: anywhere;
}

.bm-compliance-paper {
  padding: var(--bm-space-8);
}

.bm-compliance-header {
  border-bottom: 1px solid var(--bm-border-subtle);
  margin-bottom: var(--bm-space-6);
  padding-bottom: var(--bm-space-5);
}

.bm-compliance-title {
  font-size: var(--bm-text-2xl);
  line-height: var(--bm-leading-tight);
  margin-top: var(--bm-space-2);
}

.bm-compliance-subtitle {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-sm);
  margin-top: var(--bm-space-2);
}

@media (max-width: 900px) {
  .bm-compliance-grid {
    grid-template-columns: 1fr;
    padding-top: var(--bm-space-6);
  }

  .bm-compliance-sidebar {
    position: static;
  }

  .bm-compliance-nav {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .bm-compliance-paper {
    padding: var(--bm-space-5);
  }
}
</style>
