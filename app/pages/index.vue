<script setup lang="ts">
import heroBgPoster from '~/assets/bg-poster.jpg'
import heroBgVideo from '~/assets/bg.mp4'
import { COMPLIANCE_LINKS } from '~/data/compliance'

useHead({
  title: 'Wildlife Observation & Privacy Center',
})

const route = useRoute()
const dismissedNotice = ref(false)
const showRestrictedNotice = computed(
  () => !dismissedNotice.value && route.query?.notice === 'restricted',
)

const bgVideoRef = ref<HTMLVideoElement | null>(null)

const VERIFICATION_STEPS = [
  {
    number: '01',
    title: 'Submit from field or web',
    description:
      'Submit an Observation with photos, field notes, Exact Location, and an optional unverified AI Analysis hint.',
  },
  {
    number: '02',
    title: 'Reviewer checks taxonomy',
    description:
      'A vetted Reviewer claims the record, confirms its Taxon, and checks whether it is a Sensitive Record.',
  },
  {
    number: '03',
    title: 'Approved safely to Explore',
    description:
      'Approved Observations appear on the public map. Sensitive Records publish only a ~5 km grid centroid.',
  },
] as const

onMounted(() => {
  if (typeof window === 'undefined' || !window.matchMedia) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    bgVideoRef.value?.pause()
  }
})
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
      <video
        ref="bgVideoRef"
        class="bm-hero-band__video"
        :src="heroBgVideo"
        :poster="heroBgPoster"
        autoplay
        muted
        loop
        playsinline
        aria-hidden="true"
        tabindex="-1"
      />
      <img
        :src="heroBgPoster"
        alt=""
        aria-hidden="true"
        class="bm-hero-band__poster"
      />
      <div class="bm-hero-band__scrim" aria-hidden="true" />
      <div class="bm-container bm-hero">
        <div class="bm-hero__copy">
          <h1 id="hero-heading" class="bm-hero__title">
            Verified wildlife records.
            <span class="bm-hero__title-break">Thoughtful data care.</span>
          </h1>
          <p class="bm-hero__lead">
            Explore Reviewer-verified Leyte wildlife records with ~5 km Sensitive Record protection.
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
      </div>
    </section>

    <section
      class="bm-process-band"
      aria-labelledby="process-heading"
      data-testid="verification-steps"
    >
      <div class="bm-container bm-process">
        <div class="bm-process__head">
          <h2 id="process-heading" class="bm-process__title">
            How an Observation becomes Approved
          </h2>
          <p class="bm-process__lead">
            Every Observation passes human review before reaching the public Leyte map.
          </p>
        </div>

        <ol class="bm-process__list">
          <li v-for="step in VERIFICATION_STEPS" :key="step.number" class="bm-step">
            <span class="bm-step__num">{{ step.number }}</span>
            <h3 class="bm-step__title">{{ step.title }}</h3>
            <p class="bm-step__desc">{{ step.description }}</p>
          </li>
        </ol>
      </div>
    </section>

    <section
      class="bm-compliance-band"
      aria-labelledby="policies-heading"
      data-testid="compliance-strip"
    >
      <div class="bm-container bm-compliance">
        <div class="bm-compliance__copy">
          <h2 id="policies-heading" class="bm-compliance__title">
            Public privacy and compliance notices
          </h2>
          <p class="bm-compliance__note">
            Available without signing in. Covers RA 10173 data processing, CC BY-NC 4.0 licensing,
            cookies, and erasure requests.
          </p>
        </div>

        <nav class="bm-compliance__links" aria-label="Public compliance notices">
          <NuxtLink
            v-for="item in COMPLIANCE_LINKS"
            :key="item.to"
            :to="item.to"
            class="bm-compliance__link"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>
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
  overflow: hidden;
  padding-block: clamp(3rem, 7vw, 5.75rem) clamp(3.5rem, 8vw, 6.25rem);
  position: relative;
}

.bm-hero-band__video,
.bm-hero-band__poster {
  height: 100%;
  inset: 0;
  object-fit: cover;
  object-position: center;
  pointer-events: none;
  position: absolute;
  width: 100%;
  z-index: 0;
}

.bm-hero-band__poster {
  display: none;
}

.bm-hero-band__scrim {
  background: linear-gradient(
    90deg,
    var(--bm-bg-canvas) 0%,
    color-mix(in srgb, var(--bm-bg-canvas) 72%, transparent) 42%,
    color-mix(in srgb, var(--bm-bg-canvas) 10%, transparent) 100%
  );
  inset: 0;
  pointer-events: none;
  position: absolute;
  z-index: 0;
}

.bm-hero {
  align-items: center;
  display: grid;
  gap: clamp(2.5rem, 5vw, 4.5rem);
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  position: relative;
  z-index: 1;
}

@media (prefers-reduced-motion: reduce) {
  .bm-hero-band__video {
    display: none;
  }

  .bm-hero-band__poster {
    display: block;
  }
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

.bm-process-band {
  background-color: var(--bm-bg-surface);
  border-top: 1px solid var(--bm-border-hairline);
  padding-block: clamp(3rem, 6vw, 4.75rem);
}

.bm-process {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-8);
}

.bm-process__head {
  align-items: end;
  display: grid;
  gap: var(--bm-space-4) var(--bm-space-8);
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
}

.bm-process__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-2xl);
  font-weight: 500;
  line-height: var(--bm-leading-tight);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-process__lead {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-base);
  line-height: var(--bm-leading-normal);
  max-width: 30rem;
}

.bm-process__list {
  display: grid;
  gap: var(--bm-space-6);
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.bm-step {
  border-top: 1px solid var(--bm-border-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  min-width: 0;
  padding-top: var(--bm-space-5);
}

.bm-step__num {
  color: var(--bm-cta-gold);
  font-family: var(--bm-font-sans);
  font-size: var(--bm-text-sm);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.bm-step__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xl);
  font-weight: 500;
  line-height: var(--bm-leading-snug);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-step__desc {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-relaxed);
}

.bm-compliance-band {
  background-color: var(--bm-bg-canvas);
  border-top: 1px solid var(--bm-border-subtle);
  padding-block: var(--bm-space-8);
}

.bm-compliance {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-5) var(--bm-space-8);
  justify-content: space-between;
}

.bm-compliance__copy {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-1);
  max-width: 34rem;
  min-width: 0;
}

.bm-compliance__title {
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-display);
  font-size: var(--bm-text-xl);
  font-weight: 500;
  line-height: var(--bm-leading-snug);
  min-width: 0;
  overflow-wrap: break-word;
}

.bm-compliance__note {
  color: var(--bm-ink-secondary);
  font-size: var(--bm-text-sm);
  line-height: var(--bm-leading-normal);
}

.bm-compliance__links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-2);
}

.bm-compliance__link {
  align-items: center;
  background-color: var(--bm-bg-surface);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-pill);
  color: var(--bm-ink-primary);
  display: inline-flex;
  font-size: var(--bm-text-sm);
  font-weight: 600;
  min-height: 2.5rem;
  padding: 0 var(--bm-space-4);
  text-decoration: none;
  transition: background-color var(--bm-transition-fast), border-color var(--bm-transition-fast);
  white-space: nowrap;
}

.bm-compliance__link:hover {
  background-color: var(--bm-bg-subtle);
  border-color: var(--bm-border-strong);
  color: var(--bm-ink-primary);
}

.bm-compliance__link:focus-visible {
  outline: 2px solid var(--bm-focus-ring);
  outline-offset: 2px;
}

@media (max-width: 900px) {
  .bm-hero {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--bm-space-10);
  }

  .bm-hero__copy {
    max-width: 100%;
  }

  .bm-process__head,
  .bm-process__list {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .bm-hero__cta {
    width: 100%;
  }
}
</style>
