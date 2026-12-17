<script setup lang="ts">
import { BROWSER_STORAGE_INVENTORY, COMPLIANCE_META } from '~/data/compliance'
import { COOKIE_CONSENT_STORAGE_KEY } from '~/utils/cookieConsent'

definePageMeta({
  layout: 'compliance',
})

useHead({
  title: 'Cookie Policy',
})

const { consent, openModal } = useCookieConsent()
</script>

<template>
  <div class="bm-prose">
    <section>
      <h2>1. Minimal, Privacy-First Browser Storage</h2>
      <p>
        <strong>{{ COMPLIANCE_META.appName }}</strong> is designed with zero advertising cookies,
        zero third-party analytics trackers, and zero external web-font CDNs. Interactive map pages
        (such as the clustered wildlife map on <code class="bm-code">/explore</code>, approved
        Observation previews on <code class="bm-code">/observations/[id]</code>, the
        Observation location picker on <code class="bm-code">/submit</code>, and the Reviewer
        Exact Location map on <code class="bm-code">/review/[id]</code>) load
        raster map tiles directly from OpenStreetMap, which receives your browser&rsquo;s IP address
        without setting cookies or writing browser storage keys. We distinguish
        <strong>Cookie Consent</strong> (your browser-storage preferences described on this page)
        from <strong>Contributor Consent</strong> (accepting the Privacy Notice and CC BY-NC 4.0
        license when signing in to submit Observations).
      </p>
    </section>

    <section>
      <h2>2. Complete Inventory of Browser Storage Keys</h2>
      <p>
        Below is every browser storage key used by {{ COMPLIANCE_META.appName }} for Cookie Consent
        and Contributor, Reviewer, and Administrator authentication:
      </p>

      <div class="bm-table-wrap">
        <table class="bm-table">
          <thead>
            <tr>
              <th>Key</th>
              <th>Mechanism</th>
              <th>Category</th>
              <th>Status</th>
              <th>Purpose &amp; Retention</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in BROWSER_STORAGE_INVENTORY" :key="item.key">
              <td><code class="bm-code">{{ item.key }}</code></td>
              <td>{{ item.mechanism }}</td>
              <td>{{ item.category }}</td>
              <td>
                <span
                  class="bm-badge"
                  :class="item.status === 'active' ? 'bm-badge--active' : 'bm-badge--planned'"
                >
                  {{ item.status === 'active' ? 'Active now' : 'Planned' }}
                </span>
              </td>
              <td>
                <p>{{ item.purpose }}</p>
                <p><strong>Retention:</strong> {{ item.retention }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>3. Storage Categories</h2>
      <ul>
        <li>
          <strong>Strictly Necessary (always active):</strong> Essential for remembering your
          one-time Cookie Consent choice (<code class="bm-code">{{ COOKIE_CONSENT_STORAGE_KEY }}</code>)
          and maintaining authenticated Supabase Auth (Google Sign-In PKCE) sessions securely.
        </li>
        <li>
          <strong>Preferences (optional, off by default):</strong> Reserved for future optional UI
          and map display settings (such as remembered map filters). No optional preference keys are
          written today.
        </li>
      </ul>
    </section>

    <section>
      <h2>4. How Your Choice Is Stored</h2>
      <p>
        Because a server-side cookie consent endpoint is not yet active, your Cookie Consent choice
        is stored exclusively in your browser&rsquo;s <code class="bm-code">localStorage</code>
        under <code class="bm-code">{{ COOKIE_CONSENT_STORAGE_KEY }}</code> through a single
        persistence function (with its own Cookie Consent version, updated only when browser storage
        categories change). When a backend endpoint is added, that same function will be updated to
        record consent in a dedicated <code class="bm-code">cookie_consent</code> table, and this
        policy will be updated accordingly.
      </p>
    </section>

    <section>
      <h2>5. Manage Your Cookie Preferences</h2>
      <div class="bm-callout">
        <p class="bm-callout__title">Current Browser Setting</p>
        <p>
          <template v-if="consent">
            Saved choice:
            <strong>{{ consent.preferences ? 'Strictly Necessary + Preferences' : 'Essential Only' }}</strong>
            (version <code class="bm-code">{{ consent.version }}</code>).
          </template>
          <template v-else>
            No Cookie Consent choice has been saved in this browser yet.
          </template>
        </p>
        <div class="bm-cookies-action">
          <button
            type="button"
            class="bm-btn bm-btn--primary"
            data-testid="cookies-page-manage-btn"
            @click="openModal"
          >
            Manage Cookies
          </button>
        </div>
      </div>
      <p>
        You can also reopen the Manage Cookies popup at any time from the footer on every page, or
        clear site data in your browser settings.
      </p>
    </section>
  </div>
</template>

<style scoped>
.bm-cookies-action {
  margin-top: var(--bm-space-3);
}
</style>
