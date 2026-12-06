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
      <section class="bm-doc-hero">
        <div class="bm-container bm-doc-hero__inner">
          <h1 class="bm-doc-hero__title">{{ currentDoc?.label }}</h1>
          <p class="bm-doc-hero__subtitle">
            <span>Effective {{ COMPLIANCE_META.policyEffectiveDate }}</span>
            <span>Version {{ COMPLIANCE_META.policyVersion }}</span>
            <span>Operated by {{ COMPLIANCE_META.operatorName }}</span>
          </p>
        </div>
      </section>

      <section class="bm-doc-body">
        <div class="bm-container bm-compliance-grid">
          <aside class="bm-compliance-sidebar" aria-label="Legal documents">
            <p class="bm-compliance-sidebar__label">Policies</p>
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

          <article class="bm-compliance-paper">
            <div class="bm-prose">
              <slot />
            </div>
          </article>
        </div>
      </section>
    </main>
    <SiteFooter />
    <CookieNotice />
    <CookiePreferencesModal />
  </div>
</template>

<style scoped>
.bm-doc-hero {
  background-color: var(--bm-bg-canvas);
  border-bottom: 1px solid var(--bm-border-subtle);
  padding-block: clamp(2.25rem, 5vw, 3.75rem);
}

.bm-doc-hero__inner {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-doc-hero__title {
  font-size: var(--bm-text-3xl);
  font-weight: 500;
  line-height: var(--bm-leading-tight);
}

.bm-doc-hero__subtitle {
  color: var(--bm-ink-muted);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--bm-text-sm);
  gap: var(--bm-space-2) var(--bm-space-5);
}

.bm-doc-body {
  background-color: var(--bm-bg-surface);
  padding-block: clamp(2.25rem, 5vw, 3.75rem);
}

.bm-compliance-grid {
  align-items: start;
  display: grid;
  gap: var(--bm-space-10);
  grid-template-columns: 15.5rem minmax(0, 1fr);
}

.bm-compliance-sidebar {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-4);
  position: sticky;
  top: calc(var(--bm-nav-height) + var(--bm-space-6));
}

.bm-compliance-sidebar__label {
  color: var(--bm-brand-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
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
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-secondary);
  display: block;
  font-size: var(--bm-text-sm);
  font-weight: 500;
  padding: var(--bm-space-2) var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), color var(--bm-transition-fast);
}

.bm-compliance-nav__link:hover {
  background-color: var(--bm-bg-canvas);
  color: var(--bm-ink-primary);
}

.bm-compliance-nav__link--active {
  background-color: var(--bm-brand-soft);
  color: var(--bm-brand-primary);
  font-weight: 600;
}

.bm-compliance-meta {
  background-color: var(--bm-bg-canvas);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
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
  min-width: 0;
}

@media (max-width: 900px) {
  .bm-compliance-grid {
    gap: var(--bm-space-8);
    grid-template-columns: 1fr;
  }

  .bm-compliance-sidebar {
    position: static;
  }

  .bm-compliance-nav {
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--bm-space-2);
  }

  .bm-compliance-nav__link {
    border: 1px solid var(--bm-border-subtle);
  }

  .bm-compliance-nav__link--active {
    border-color: transparent;
  }
}
</style>
