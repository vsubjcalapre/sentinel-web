<script setup lang="ts">
import {
  buildDataDeletionEmailBody,
  buildDataDeletionMailto,
  COMPLIANCE_META,
  ERASURE_OUTCOMES,
} from '~/data/compliance'

definePageMeta({
  layout: 'compliance',
})

useHead({
  title: 'Data Deletion',
})

const mailtoHref = computed(() => buildDataDeletionMailto(COMPLIANCE_META))
const emailTemplate = computed(() => buildDataDeletionEmailBody(COMPLIANCE_META))
const copied = ref(false)

const copyTemplate = async () => {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return
  }
  try {
    await navigator.clipboard.writeText(emailTemplate.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2500)
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <div class="bm-prose">
    <section>
      <h2>1. How to Request Account &amp; Data Erasure</h2>
      <p>
        Under {{ COMPLIANCE_META.governingLaw }}, you may request the erasure of your personal data
        held by <strong>{{ COMPLIANCE_META.appName }}</strong>. In this release, erasure requests
        are fulfilled manually by our System Administrator through the
        <strong>{{ COMPLIANCE_META.dataProtectionContactLabel }}</strong>.
      </p>

      <div class="bm-callout">
        <p class="bm-callout__title">Send a Prefilled Erasure Request</p>
        <p>
          Click the button below to open your email client with a prefilled request addressed to
          <code class="bm-code">{{ COMPLIANCE_META.contactEmail }}</code>. Please replace the
          bracketed placeholders with your Google Sign-In email and display name so we can verify
          and locate your account.
        </p>
        <div class="bm-deletion-actions">
          <a
            :href="mailtoHref"
            class="bm-btn bm-btn--primary"
            data-testid="deletion-mailto-btn"
          >
            Email deletion request
          </a>
          <button
            type="button"
            class="bm-btn bm-btn--secondary"
            data-testid="deletion-copy-template"
            @click="copyTemplate"
          >
            {{ copied ? 'Copied' : 'Copy template' }}
          </button>
        </div>
      </div>
    </section>

    <section>
      <h2>2. What Is Hard-Deleted vs. Anonymized &amp; Retained</h2>
      <p>
        Our database erasure procedure (<code class="bm-code">erase_contributor</code> in
        <code class="bm-code">v1.0.0.sql</code>) permanently removes your personal account and
        unapproved submissions while preserving already-approved public wildlife records anonymously
        under {{ COMPLIANCE_META.contentLicense }}:
      </p>

      <div class="bm-table-wrap">
        <table class="bm-table">
          <thead>
            <tr>
              <th>Data Group</th>
              <th>Outcome</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in ERASURE_OUTCOMES" :key="item.dataGroup">
              <td><strong>{{ item.dataGroup }}</strong></td>
              <td>
                <span
                  class="bm-badge"
                  :class="item.action === 'Hard-deleted' ? 'bm-badge--danger' : 'bm-badge--planned'"
                >
                  {{ item.action }}
                </span>
              </td>
              <td>{{ item.details }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>3. Plain-Text Email Fallback</h2>
      <p>
        If your device does not open a mail application automatically, email
        <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>
        with subject <code class="bm-code">Data Deletion Request &mdash; {{ COMPLIANCE_META.appName }}</code>
        and the template below:
      </p>
      <pre class="bm-template-box" data-testid="deletion-template-text">{{ emailTemplate }}</pre>
    </section>

    <section>
      <h2>4. Clearing Local Browser Storage</h2>
      <p>
        Because your Cookie Consent choice (<code class="bm-code">biomap_cookie_consent</code>) is
        currently stored only in your browser&rsquo;s <code class="bm-code">localStorage</code>,
        you can remove it immediately at any time by clearing site data for
        <code class="bm-code">{{ COMPLIANCE_META.appUrl }}</code> in your browser settings.
      </p>
    </section>
  </div>
</template>

<style scoped>
.bm-deletion-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--bm-space-3);
  margin-top: var(--bm-space-4);
}

.bm-deletion-actions .bm-btn {
  white-space: nowrap;
}

.bm-template-box {
  background-color: var(--bm-bg-subtle);
  border: 1px solid var(--bm-border-subtle);
  border-radius: var(--bm-radius-md);
  color: var(--bm-ink-primary);
  font-family: var(--bm-font-mono);
  font-size: var(--bm-text-xs);
  line-height: var(--bm-leading-normal);
  margin: 0;
  overflow-x: auto;
  padding: var(--bm-space-4);
  white-space: pre-wrap;
}
</style>
