<script setup lang="ts">
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'

const { openModal } = useCookieConsent()
</script>

<template>
  <footer class="bm-footer">
    <div class="bm-container bm-footer__inner">
      <div class="bm-footer__brand">
        <p class="bm-footer__title">{{ COMPLIANCE_META.appName }}</p>
        <p class="bm-footer__desc">
          Privacy-first wildlife observation platform for Leyte, operated by
          {{ COMPLIANCE_META.operatorName }} under {{ COMPLIANCE_META.governingLaw }}.
        </p>
        <p class="bm-footer__contact">
          {{ COMPLIANCE_META.dataProtectionContactLabel }}:
          <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>
        </p>
      </div>

      <div class="bm-footer__links-col">
        <p class="bm-footer__heading">Public Information</p>
        <ul class="bm-footer__list">
          <li v-for="item in COMPLIANCE_LINKS" :key="item.to">
            <NuxtLink :to="item.to" class="bm-footer__link">{{ item.label }}</NuxtLink>
          </li>
          <li>
            <button
              type="button"
              class="bm-footer__manage-btn"
              data-testid="footer-manage-cookies"
              @click="openModal"
            >
              Manage Cookies
            </button>
          </li>
        </ul>
      </div>
    </div>

    <div class="bm-footer__bar">
      <div class="bm-container bm-footer__bar-inner">
        <p class="bm-footer__copy">
          &copy; 2026 {{ COMPLIANCE_META.operatorName }}. {{ COMPLIANCE_META.appName }}. All rights reserved.
        </p>
        <p class="bm-footer__meta">
          Policy v{{ COMPLIANCE_META.policyVersion }} &middot; Effective {{ COMPLIANCE_META.policyEffectiveDate }}
        </p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.bm-footer {
  background-color: var(--bm-bg-canvas);
  border-top: 1px solid var(--bm-border-subtle);
  margin-top: var(--bm-space-16);
}

.bm-footer__inner {
  display: grid;
  gap: var(--bm-space-10);
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  padding-block: var(--bm-space-12);
}

.bm-footer__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: 1.375rem;
  font-weight: 500;
  letter-spacing: -0.015em;
  margin-bottom: var(--bm-space-3);
}

.bm-footer__desc,
.bm-footer__contact {
  font-size: var(--bm-text-sm);
  margin-bottom: var(--bm-space-2);
  max-width: 34rem;
}

.bm-footer__heading {
  color: var(--bm-brand-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  margin-bottom: var(--bm-space-3);
}

.bm-footer__list {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  list-style: none;
  margin: 0;
  padding: 0;
}

.bm-footer__link,
.bm-footer__manage-btn {
  background: none;
  border: 0;
  color: var(--bm-ink-secondary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  padding: 0;
  text-align: left;
  text-decoration: underline;
  text-decoration-color: var(--bm-border-strong);
  text-underline-offset: 0.2em;
  transition: color var(--bm-transition-fast), text-decoration-color var(--bm-transition-fast);
}

.bm-footer__link:hover,
.bm-footer__manage-btn:hover {
  color: var(--bm-brand-primary);
  text-decoration-color: var(--bm-brand-primary);
}

.bm-footer__manage-btn:active {
  opacity: 0.75;
}

.bm-footer__manage-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-footer__bar {
  border-top: 1px solid var(--bm-border-subtle);
}

.bm-footer__bar-inner {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  justify-content: space-between;
  padding-block: var(--bm-space-5);
}

.bm-footer__copy,
.bm-footer__meta {
  color: var(--bm-ink-muted);
  font-size: var(--bm-text-xs);
}

@media (max-width: 720px) {
  .bm-footer__inner {
    grid-template-columns: 1fr;
    gap: var(--bm-space-8);
    padding-block: var(--bm-space-10);
  }
}
</style>
