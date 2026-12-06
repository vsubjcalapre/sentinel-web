<script setup lang="ts">
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'

useHead({
  title: 'Wildlife Observation & Privacy Center',
})

const route = useRoute()
const dismissedNotice = ref(false)
const showRestrictedNotice = computed(
  () => !dismissedNotice.value && route.query?.notice === 'restricted',
)
</script>

<template>
  <div class="bm-home">
    <div
      v-if="showRestrictedNotice"
      class="bm-restricted-banner"
      role="status"
      data-testid="restricted-access-notice"
    >
      <div class="bm-container bm-restricted-banner__inner">
        <p>Your account does not have permission to access that section.</p>
        <button
          type="button"
          class="bm-restricted-banner__dismiss"
          @click="dismissedNotice = true"
        >
          Dismiss
        </button>
      </div>
    </div>

    <section class="bm-hero-band" aria-labelledby="hero-heading">
      <div class="bm-container bm-hero">
        <div class="bm-hero__copy">
          <h1 id="hero-heading" class="bm-hero__title">
            Verified wildlife records.
            <span class="bm-hero__title-break">Thoughtful data care.</span>
          </h1>
          <p class="bm-hero__lead">
            Explore Reviewer-verified wildlife observations across Leyte on
            {{ COMPLIANCE_META.appName }}, with location protection for Sensitive Records and clear
            RA 10173 privacy disclosures.
          </p>
          <div class="bm-hero__actions">
            <NuxtLink to="/explore" class="bm-btn bm-btn--primary bm-hero__cta">
              <span>Explore observations</span>
            </NuxtLink>
            <NuxtLink to="/privacy" class="bm-btn bm-btn--secondary">
              <span>Read the privacy notice</span>
            </NuxtLink>
          </div>
        </div>

        <div class="bm-hero__visual">
          <div class="bm-emblem" aria-hidden="true">
            <svg
              class="bm-emblem__svg"
              viewBox="0 0 360 360"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="180" cy="180" r="174" fill="var(--bm-emblem-ring)" />
              <circle
                cx="180"
                cy="180"
                r="142"
                stroke="var(--bm-emblem-ring-stroke)"
                stroke-width="1.25"
              />
              <circle
                cx="180"
                cy="180"
                r="108"
                stroke="var(--bm-emblem-ring-stroke)"
                stroke-width="1.25"
              />
              <path
                d="M185 84C244 84 282 120 280 182C278 244 234 282 178 282C122 282 82 240 84 180C86 120 126 84 185 84Z"
                fill="var(--bm-brand-primary)"
              />
              <path
                d="M138 228C132 182 162 140 222 134C220 188 188 223 138 228Z"
                fill="var(--bm-emblem-leaf)"
              />
              <path
                d="M138 228C168 202 198 172 222 134C220 188 188 223 138 228Z"
                fill="var(--bm-emblem-leaf-shade)"
                fill-opacity="0.32"
              />
              <path
                d="M126 244C144 214 170 188 202 168"
                stroke="var(--bm-bg-surface)"
                stroke-width="7.5"
                stroke-linecap="round"
              />
            </svg>

            <span class="bm-emblem__pill">{{ COMPLIANCE_META.operatorName }}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="bm-policies-band" aria-labelledby="policies-heading">
      <div class="bm-container bm-policies">
        <div class="bm-policies__head">
          <div class="bm-policies__title-group">
            <h2 id="policies-heading" class="bm-policies__title">Choose a policy</h2>
          </div>

          <p class="bm-policies__note">
            These public pages are available without signing in. The legal information reflects the
            current site and distinguishes it from service features that are specified but not yet
            live.
          </p>
        </div>

        <div class="bm-policy-grid">
          <NuxtLink
            v-for="item in COMPLIANCE_LINKS"
            :key="item.to"
            :to="item.to"
            class="bm-policy-card"
          >
            <h3 class="bm-policy-card__title">{{ item.label }}</h3>
            <p class="bm-policy-card__desc">{{ item.description }}</p>
            <span class="bm-policy-card__cta">
              <span>Read policy</span>
            </span>
          </NuxtLink>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.bm-home {
  display: flex;
  flex-direction: column;
}

.bm-restricted-banner {
  background-color: var(--bm-brand-soft);
  border-bottom: 1px solid var(--bm-border-subtle);
  padding-block: var(--bm-space-3);
}

.bm-restricted-banner__inner {
  align-items: center;
  display: flex;
  gap: var(--bm-space-4);
  justify-content: space-between;
}

.bm-restricted-banner__inner p {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-sm);
  font-weight: 500;
}

.bm-restricted-banner__dismiss {
  background: transparent;
  border: 1px solid var(--bm-border-strong);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  cursor: pointer;
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-xs);
  font-weight: 600;
  padding: var(--bm-space-1) var(--bm-space-3);
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast),
    transform var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-restricted-banner__dismiss:hover {
  background-color: var(--bm-bg-surface);
  border-color: var(--bm-brand-primary);
}

.bm-restricted-banner__dismiss:active {
  transform: translateY(1px);
}

.bm-restricted-banner__dismiss:disabled {
  cursor: not-allowed;
  opacity: 0.55;
  transform: none;
}

.bm-hero-band {
  background-color: var(--bm-bg-canvas);
  padding-block: clamp(3rem, 7vw, 5.75rem) clamp(3.5rem, 8vw, 6.25rem);
}

.bm-hero {
  align-items: center;
  display: grid;
  gap: clamp(2.5rem, 5vw, 4.5rem);
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
}

.bm-hero__copy {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  max-width: 38rem;
}

.bm-hero__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-hero);
  font-weight: 500;
  letter-spacing: -0.025em;
  line-height: 1.06;
}

.bm-hero__title-break {
  display: block;
}

.bm-hero__lead {
  color: var(--bm-ink-secondary);
  font-size: clamp(1rem, 1.4vw, 1.125rem);
  line-height: var(--bm-leading-relaxed);
  max-width: 32rem;
}

.bm-hero__actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-2);
}

.bm-hero__cta {
  min-height: 3.125rem;
  padding: var(--bm-space-3) var(--bm-space-6);
}

.bm-hero__visual {
  display: flex;
  justify-content: center;
}

.bm-emblem {
  aspect-ratio: 1;
  max-width: 23rem;
  position: relative;
  width: 100%;
}

.bm-emblem__svg {
  display: block;
  height: 100%;
  width: 100%;
}

.bm-emblem__pill {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-hairline);
  border-radius: var(--bm-radius-pill);
  bottom: 13%;
  box-shadow: var(--bm-shadow-pill);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  padding: var(--bm-space-2) var(--bm-space-4);
  position: absolute;
  right: 4%;
}

.bm-policies-band {
  background-color: var(--bm-bg-surface);
  padding-block: clamp(3.25rem, 6.5vw, 5.25rem) clamp(3.5rem, 7vw, 6rem);
}

.bm-policies {
  display: flex;
  flex-direction: column;
  gap: clamp(2rem, 4vw, 3rem);
}

.bm-policies__head {
  align-items: end;
  display: grid;
  gap: var(--bm-space-6) var(--bm-space-10);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

.bm-policies__title-group {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
}

.bm-policies__title {
  font-size: var(--bm-text-2xl);
  font-weight: 500;
  line-height: var(--bm-leading-tight);
}

.bm-policies__note {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-relaxed);
  max-width: 34rem;
}

.bm-policy-grid {
  display: grid;
  gap: var(--bm-space-5);
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.bm-policy-card {
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-lg);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-3);
  min-height: 13.5rem;
  padding: var(--bm-space-6);
  text-decoration: none;
  transition: border-color var(--bm-transition-fast), background-color var(--bm-transition-fast);
}

.bm-policy-card:hover {
  background-color: var(--bm-bg-card-hover);
  border-color: var(--bm-brand-border);
}

.bm-policy-card__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: 1.25rem;
  font-weight: 500;
  line-height: var(--bm-leading-snug);
}

.bm-policy-card__desc {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-policy-card__cta {
  align-items: center;
  color: var(--bm-brand-primary);
  display: inline-flex;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  gap: var(--bm-space-2);
  margin-top: auto;
  padding-top: var(--bm-space-3);
}

@media (max-width: 1024px) {
  .bm-policy-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .bm-hero {
    grid-template-columns: 1fr;
    gap: var(--bm-space-10);
  }

  .bm-hero__copy {
    max-width: 100%;
  }

  .bm-emblem {
    max-width: 17.5rem;
  }

  .bm-policies__head {
    align-items: start;
    grid-template-columns: 1fr;
    gap: var(--bm-space-4);
  }
}

@media (max-width: 600px) {
  .bm-policy-grid {
    grid-template-columns: 1fr;
  }

  .bm-policy-card {
    min-height: auto;
  }

  .bm-emblem {
    max-width: 15rem;
  }

  .bm-hero__cta {
    width: 100%;
  }
}
</style>
