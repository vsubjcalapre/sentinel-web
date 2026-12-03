<script setup lang="ts">
const { showBanner, acceptAll, acceptEssentialOnly, openModal } = useCookieConsent()
</script>

<template>
  <aside
    v-if="showBanner"
    class="bm-cookie-banner"
    role="region"
    aria-label="Cookie notice"
    data-testid="cookie-notice"
  >
    <div class="bm-container bm-cookie-banner__inner">
      <div class="bm-cookie-banner__copy">
        <p class="bm-cookie-banner__title">Browser storage &amp; Cookie Consent</p>
        <p class="bm-cookie-banner__text">
          BioMap Leyte uses strictly necessary browser storage to remember this choice — with no ads,
          no analytics, and no tracking. See our
          <NuxtLink to="/cookies">Cookie Policy</NuxtLink>
          for the complete key inventory.
        </p>
      </div>

      <div class="bm-cookie-banner__actions">
        <button
          type="button"
          class="bm-btn bm-btn--ghost"
          data-testid="banner-manage-cookies"
          @click="openModal"
        >
          Manage Cookies
        </button>
        <button
          type="button"
          class="bm-btn bm-btn--secondary"
          data-testid="banner-essential-only"
          @click="acceptEssentialOnly"
        >
          Essential Only
        </button>
        <button
          type="button"
          class="bm-btn bm-btn--primary"
          data-testid="banner-accept-all"
          @click="acceptAll"
        >
          Accept All
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.bm-cookie-banner {
  background-color: var(--bm-bg-surface);
  border-top: 2px solid var(--bm-brand-primary);
  bottom: 0;
  box-shadow: var(--bm-shadow-lg);
  left: 0;
  position: fixed;
  right: 0;
  z-index: var(--bm-z-banner);
}

.bm-cookie-banner__inner {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-4);
  justify-content: space-between;
  padding-block: var(--bm-space-4);
}

.bm-cookie-banner__copy {
  flex: 1 1 22rem;
}

.bm-cookie-banner__title {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 700;
  margin-bottom: var(--bm-space-1);
}

.bm-cookie-banner__text {
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-cookie-banner__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}
</style>
