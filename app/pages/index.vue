<script setup lang="ts">
import { COMPLIANCE_LINKS, COMPLIANCE_META } from '~/data/compliance'

useHead({
  title: 'Privacy-First Wildlife Observation Map for Leyte',
})
</script>

<template>
  <div class="bm-container bm-home">
    <section class="bm-hero">
      <span class="bm-badge bm-badge--planned">Field Map &amp; Sign-In Launching Soon</span>
      <h1 class="bm-hero__title">
        Community wildlife observations for Leyte, built with privacy by default.
      </h1>
      <p class="bm-hero__lead">
        {{ COMPLIANCE_META.appName }} (operated by {{ COMPLIANCE_META.operatorName }}) enables
        students, local guides, and researchers in Leyte to record wildlife observations with
        Reviewer validation, automatic <strong>~5 km grid masking</strong> for Sensitive Records,
        and full transparency under {{ COMPLIANCE_META.governingLaw }}.
      </p>
      <div class="bm-hero__actions">
        <NuxtLink to="/privacy" class="bm-btn bm-btn--primary">Read Privacy Notice</NuxtLink>
        <NuxtLink to="/data-deletion" class="bm-btn bm-btn--secondary">Data Deletion Guide</NuxtLink>
      </div>
    </section>

    <section class="bm-pillars" aria-label="Privacy and conservation principles">
      <div class="bm-card">
        <p class="bm-eyebrow">Location Protection</p>
        <h2 class="bm-pillar__title">~5 km Grid for Sensitive Species</h2>
        <p>
          Sensitive Records never expose their Exact Location publicly. Coordinates snap to a
          deterministic ~5 km grid centroid, EXIF/GPS metadata is stripped server-side, and photos
          are served through short-lived signed URLs.
        </p>
      </div>

      <div class="bm-card">
        <p class="bm-eyebrow">Human Validation</p>
        <h2 class="bm-pillar__title">AI Assists, Reviewers Decide</h2>
        <p>
          Gemini 2.5 Flash offers an unverified species suggestion visible only to the submitting
          Contributor and Reviewers. Every public observation is validated by a human Reviewer
          against a curated taxon list.
        </p>
      </div>

      <div class="bm-card">
        <p class="bm-eyebrow">Zero Tracking</p>
        <h2 class="bm-pillar__title">No Per-User Trails or Data Resale</h2>
        <p>
          Public records show only a display name or &ldquo;Anonymous Contributor&rdquo; with
          date-only timestamps. No data is sold, and approved records are shared under CC BY-NC 4.0.
        </p>
      </div>
    </section>

    <section class="bm-compliance-hub" aria-labelledby="compliance-hub-heading">
      <div class="bm-section-head">
        <p class="bm-eyebrow">Regulatory Compliance</p>
        <h2 id="compliance-hub-heading" class="bm-section-title">Public Legal &amp; Privacy Center</h2>
        <p>
          Every policy opens without signing in and reflects the exact database schema, retention
          rules, browser storage keys, and third-party processors in our codebase and specifications.
        </p>
      </div>

      <div class="bm-link-grid">
        <NuxtLink
          v-for="item in COMPLIANCE_LINKS"
          :key="item.to"
          :to="item.to"
          class="bm-card bm-link-card"
        >
          <h3 class="bm-link-card__title">{{ item.label }}</h3>
          <p class="bm-link-card__desc">{{ item.description }}</p>
          <span class="bm-link-card__cta">Read policy &rarr;</span>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.bm-home {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-12);
  padding-top: var(--bm-space-12);
}

.bm-hero {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-5);
  max-width: 48rem;
}

.bm-hero .bm-badge {
  align-self: flex-start;
}

.bm-hero__title {
  font-size: var(--bm-text-3xl);
  line-height: var(--bm-leading-tight);
}

.bm-hero__lead {
  font-size: var(--bm-text-lg);
  line-height: var(--bm-leading-relaxed);
}

.bm-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
}

.bm-pillars {
  display: grid;
  gap: var(--bm-space-5);
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.bm-pillar__title {
  font-size: var(--bm-text-lg);
  margin-block: var(--bm-space-2);
}

.bm-compliance-hub {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-6);
}

.bm-section-head {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  max-width: 44rem;
}

.bm-section-title {
  font-size: var(--bm-text-2xl);
}

.bm-link-grid {
  display: grid;
  gap: var(--bm-space-4);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.bm-link-card {
  display: flex;
  flex-direction: column;
  gap: var(--bm-space-2);
  text-decoration: none;
  transition: border-color var(--bm-transition-fast), box-shadow var(--bm-transition-fast);
}

.bm-link-card:hover {
  border-color: var(--bm-brand-border);
  box-shadow: var(--bm-shadow-md);
}

.bm-link-card__title {
  color: var(--bm-ink-primary);
  font-size: var(--bm-text-lg);
}

.bm-link-card__desc {
  font-size: var(--bm-text-sm);
}

.bm-link-card__cta {
  color: var(--bm-brand-primary);
  font-size: var(--bm-text-sm);
  font-weight: 600;
  margin-top: auto;
  padding-top: var(--bm-space-2);
}

@media (max-width: 900px) {
  .bm-pillars,
  .bm-link-grid {
    grid-template-columns: 1fr;
  }
}
</style>
