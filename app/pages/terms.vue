<script setup lang="ts">
import { COMPLIANCE_META, THIRD_PARTY_PROCESSORS } from '~/data/compliance'

definePageMeta({
  layout: 'compliance',
})

useHead({
  title: 'Terms of Use',
})
</script>

<template>
  <div class="bm-prose">
    <section>
      <h2>1. Acceptance of These Terms</h2>
      <p>
        By accessing or using <strong>{{ COMPLIANCE_META.appName }}</strong>
        (<code class="bm-code">{{ COMPLIANCE_META.appUrl }}</code>), operated by
        <strong>{{ COMPLIANCE_META.operatorName }}</strong>, you agree to these Terms of Use and our
        <NuxtLink to="/privacy">Privacy Notice</NuxtLink>. Public Visitors may browse approved
        records and compliance documentation without creating an account.
      </p>
    </section>

    <section>
      <h2>2. Accounts &amp; Contributor Consent</h2>
      <p>
        When Contributor sign-in launches, public registration will use Google Sign-In only. Before
        submitting any wildlife Observation, every Contributor must provide explicit
        <strong>Contributor Consent</strong> by accepting the current Privacy Notice version and the
        {{ COMPLIANCE_META.contentLicense }} license, and choosing a display name and public
        attribution preference.
      </p>
      <p>
        Whenever a material update to the Privacy Notice is published, Contributors must re-confirm
        Contributor Consent before submitting new records.
      </p>
    </section>

    <section>
      <h2>3. Open Biodiversity Licensing (CC BY-NC 4.0)</h2>
      <div class="bm-callout">
        <p class="bm-callout__title">Non-Commercial Conservation License</p>
        <p>
          Approved Observations are published under
          <strong>{{ COMPLIANCE_META.contentLicense }}</strong>. Third parties may share and adapt
          approved records for non-commercial conservation, research, and education with attribution
          (the Contributor&rsquo;s display name or &ldquo;Anonymous Contributor&rdquo;), and may not
          use them for commercial purposes.
        </p>
      </div>
      <p>
        Because approved Observations form part of an open scientific record, fulfilling a future
        <NuxtLink to="/data-deletion">Data Deletion</NuxtLink> request removes your personal account
        and anonymizes already-approved Observations as &ldquo;Anonymous Contributor&rdquo; rather
        than erasing validated biodiversity data.
      </p>
    </section>

    <section>
      <h2>4. Human Validation &amp; AI Assistance Disclaimer</h2>
      <p>
        Every Observation is reviewed by a human <strong>Reviewer</strong> before publication. Once
        the AI worker launches, Google <strong>Gemini 2.5 Flash</strong> may generate an unverified
        species suggestion visible only to the submitting Contributor and Reviewers.
      </p>
      <ul>
        <li>
          AI output is always labeled
          <code class="bm-code">AI-assisted suggestion &mdash; not verified</code>.
        </li>
        <li>AI output is never published publicly and never approves or rejects an Observation.</li>
        <li>AI unavailability or errors never block submission or human review.</li>
      </ul>
    </section>

    <section>
      <h2>5. Responsible Use &amp; Wildlife Protection</h2>
      <p>You agree not to:</p>
      <ul>
        <li>
          Submit fabricated, stolen, or unlawful wildlife records, or upload photos containing
          personal information of bystanders without permission.
        </li>
        <li>
          Attempt to re-identify Contributors, circumvent the ~5 km grid masking on Sensitive
          Records, or use biodiversity locations for poaching, wildlife trafficking, or habitat
          disturbance.
        </li>
        <li>Resell or commercially exploit approved records in violation of CC BY-NC 4.0.</li>
        <li>Attempt unauthorized access to Reviewer, Administrator, or database resources.</li>
      </ul>
    </section>

    <section>
      <h2>6. Third-Party Services &amp; Availability</h2>
      <p>
        {{ COMPLIANCE_META.appName }} relies on third-party infrastructure providers listed in our
        <NuxtLink to="/privacy">Privacy Notice</NuxtLink> ({{
          THIRD_PARTY_PROCESSORS.map((p) => p.name).join(', ')
        }}). The service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
        basis without warranty of uninterrupted availability.
      </p>
    </section>

    <section>
      <h2>7. Governing Law &amp; Contact</h2>
      <p>
        These Terms are governed by the laws of the Republic of the Philippines, including
        {{ COMPLIANCE_META.governingLaw }}. Questions regarding these Terms may be sent to
        <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>.
      </p>
    </section>
  </div>
</template>
