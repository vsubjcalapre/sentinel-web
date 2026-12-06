<script setup lang="ts">
const { showBanner, acceptEssentialOnly, openModal } = useCookieConsent()
</script>

<template>
  <aside
    v-if="showBanner"
    class="bm-cookie-wrap"
    role="region"
    aria-label="Cookie notice"
    data-testid="cookie-notice"
  >
    <div class="bm-cookie-card">
      <div class="bm-cookie-card__copy">
        <p class="bm-cookie-card__title">Your privacy matters</p>
        <p class="bm-cookie-card__text">
          BioMap Leyte uses essential browser storage to remember this choice. We do not use
          optional analytics or advertising cookies on this site.
          <span class="bm-cookie-card__links">
            <NuxtLink to="/cookies" class="bm-cookie-card__link">Cookie Policy</NuxtLink>
            <span aria-hidden="true">&middot;</span>
            <button
              type="button"
              class="bm-cookie-card__link-btn"
              data-testid="banner-manage-cookies"
              @click="openModal"
            >
              Manage preferences
            </button>
          </span>
        </p>
      </div>

      <div class="bm-cookie-card__actions">
        <button
          type="button"
          class="bm-btn bm-btn--primary bm-cookie-card__cta"
          data-testid="banner-essential-only"
          @click="acceptEssentialOnly"
        >
          Essential storage only
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.bm-cookie-wrap {
  bottom: var(--bm-space-5);
  left: 0;
  padding-inline: var(--bm-space-6);
  pointer-events: none;
  position: fixed;
  right: 0;
  z-index: var(--bm-z-banner);
}

.bm-cookie-card {
  align-items: center;
  background-color: var(--bm-bg-surface);
  border-radius: var(--bm-radius-xl);
  box-shadow: var(--bm-shadow-floating);
  display: flex;
  gap: var(--bm-space-6);
  justify-content: space-between;
  margin-inline: auto;
  max-width: var(--bm-container-max);
  padding: var(--bm-space-6) var(--bm-space-8);
  pointer-events: auto;
}

.bm-cookie-card__copy {
  display: flex;
  flex: 1 1 28rem;
  flex-direction: column;
  gap: var(--bm-space-2);
  max-width: 44rem;
}

.bm-cookie-card__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: 1.1875rem;
  font-weight: 500;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.bm-cookie-card__text {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-cookie-card__links {
  display: inline-flex;
  gap: var(--bm-space-2);
  margin-left: var(--bm-space-2);
  white-space: nowrap;
}

.bm-cookie-card__link,
.bm-cookie-card__link-btn {
  background: none;
  border: 0;
  color: var(--bm-brand-primary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 500;
  padding: 0;
  text-decoration: underline;
  text-decoration-color: var(--bm-brand-border);
  text-underline-offset: 0.2em;
}

.bm-cookie-card__link:hover,
.bm-cookie-card__link-btn:hover {
  color: var(--bm-brand-primary-hover);
  text-decoration-color: var(--bm-brand-primary-hover);
}

.bm-cookie-card__link-btn:active {
  opacity: 0.75;
}

.bm-cookie-card__link-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bm-cookie-card__actions {
  flex-shrink: 0;
}

.bm-cookie-card__cta {
  min-height: 3.125rem;
  padding-inline: var(--bm-space-6);
}

@media (max-width: 820px) {
  .bm-cookie-wrap {
    bottom: var(--bm-space-4);
    padding-inline: var(--bm-space-4);
  }

  .bm-cookie-card {
    align-items: stretch;
    flex-direction: column;
    gap: var(--bm-space-4);
    padding: var(--bm-space-5);
  }

  .bm-cookie-card__copy {
    flex-basis: auto;
  }

  .bm-cookie-card__links {
    display: inline-flex;
    margin-left: 0;
    margin-top: var(--bm-space-1);
  }

  .bm-cookie-card__cta {
    width: 100%;
  }
}
</style>
