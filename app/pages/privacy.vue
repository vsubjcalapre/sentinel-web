<script setup lang="ts">
import {
  BROWSER_STORAGE_INVENTORY,
  COMPLIANCE_META,
  SERVER_RECORDED_DATA,
  THIRD_PARTY_PROCESSORS,
} from '~/data/compliance'

definePageMeta({
  layout: 'compliance',
})

useHead({
  title: 'Privacy Notice',
})
</script>

<template>
  <div class="bm-prose">
    <div class="bm-callout">
      <p class="bm-callout__title">Truthful Scope of This Notice</p>
      <p>
        This Privacy Notice applies to <strong>{{ COMPLIANCE_META.appName }}</strong>
        (<code class="bm-code">{{ COMPLIANCE_META.appUrl }}</code>), operated by
        <strong>{{ COMPLIANCE_META.operatorName }}</strong> under
        {{ COMPLIANCE_META.governingLaw }}. Items labeled
        <span class="bm-badge bm-badge--active">Active now</span> operate in the live web
        application today; items labeled
        <span class="bm-badge bm-badge--planned">On launch</span> reflect our verified database
        schema (<code class="bm-code">v1.0.0.sql</code>) and business logic and will activate as
        observation submissions and backend endpoints go live.
      </p>
    </div>

    <section>
      <h2>1. Who We Are &amp; Data Protection Contact</h2>
      <p>
        {{ COMPLIANCE_META.appName }} is a privacy-first wildlife observation platform for Leyte.
        You can browse public pages — including <NuxtLink to="/explore">/explore</NuxtLink> and this
        Privacy Notice — as a Public Visitor without signing in.
      </p>
      <p>
        For questions or data-subject requests (access, correction, or erasure), contact our
        <strong>{{ COMPLIANCE_META.dataProtectionContactLabel }}</strong> at
        <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>.
      </p>
    </section>

    <section>
      <h2>2. What the Server Records</h2>
      <p>
        Every server-side dataset below is derived directly from the
        <code class="bm-code">sentinel-web</code> runtime, <code class="bm-code">sentinel-api</code>,
        and the <code class="bm-code">v1.0.0.sql</code> database schema:
      </p>

      <div class="bm-table-wrap">
        <table class="bm-table">
          <thead>
            <tr>
              <th>Table / Source</th>
              <th>Status</th>
              <th>Data Recorded</th>
              <th>Purpose &amp; Retention</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in SERVER_RECORDED_DATA" :key="entry.tableOrSource">
              <td><code class="bm-code">{{ entry.tableOrSource }}</code></td>
              <td>
                <span
                  class="bm-badge"
                  :class="entry.status === 'active' ? 'bm-badge--active' : 'bm-badge--planned'"
                >
                  {{ entry.status === 'active' ? 'Active now' : 'On launch' }}
                </span>
              </td>
              <td>{{ entry.fieldsRecorded }}</td>
              <td>
                <p>{{ entry.purpose }}</p>
                <p><strong>Retention:</strong> {{ entry.retention }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>3. Browser Storage Keys</h2>
      <p>
        We do not use advertising cookies, analytics trackers, or third-party font CDNs. The
        complete list of browser storage keys is also maintained on our
        <NuxtLink to="/cookies">Cookie Policy</NuxtLink>:
      </p>

      <div class="bm-table-wrap">
        <table class="bm-table">
          <thead>
            <tr>
              <th>Key</th>
              <th>Mechanism</th>
              <th>Status</th>
              <th>Purpose</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in BROWSER_STORAGE_INVENTORY" :key="item.key">
              <td><code class="bm-code">{{ item.key }}</code></td>
              <td>{{ item.mechanism }}</td>
              <td>
                <span
                  class="bm-badge"
                  :class="item.status === 'active' ? 'bm-badge--active' : 'bm-badge--planned'"
                >
                  {{ item.status === 'active' ? 'Active now' : 'On launch' }}
                </span>
              </td>
              <td>{{ item.purpose }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>4. Privacy &amp; Location Protection by Design</h2>
      <ul>
        <li>
          <strong>Sensitive Records (~5 km grid):</strong> Any Observation marked sensitive by a
          Contributor, Reviewer, or taxon default publishes only a deterministic
          <code class="bm-code">0.045&deg;</code> (~5 km) grid centroid as its Public Location.
          Public endpoints never return the Exact Location or AI Analysis output.
        </li>
        <li>
          <strong>EXIF/GPS Stripping &amp; Signed Media URLs:</strong> Uploaded photos have EXIF and
          GPS metadata stripped server-side, are stored in a private bucket under uploader-anonymous
          paths (<code class="bm-code">observations/&lt;media uuid&gt;</code>), and are served only
          through short-lived signed URLs.
        </li>
        <li>
          <strong>No Per-User Trails:</strong> Public records display only a Contributor&rsquo;s
          chosen display name (or &ldquo;Anonymous Contributor&rdquo;), never an account ID, email,
          or per-person profile. Observation timestamps are published at date-only precision.
          Reviewers see Contributors by display name only.
        </li>
        <li>
          <strong>Small-Count Suppression:</strong> There are no public aggregate statistics. In
          Administrator reports and CSV exports, any breakdown count below 5 is suppressed as
          <code class="bm-code">&lt;5</code>.
        </li>
        <li>
          <strong>Foreground Capture Only (Android):</strong> When the Android field app launches,
          GPS location is read only at observation capture time — never in the background.
        </li>
        <li>
          <strong>No Data Resale:</strong> Personal data and wildlife records are never sold.
          Approved Observations are published under {{ COMPLIANCE_META.contentLicense }}, which
          forbids commercial reuse; any future resale would require a separate, explicit opt-in.
        </li>
      </ul>
    </section>

    <section>
      <h2>5. Automated Retention &amp; Purge Schedule</h2>
      <ul>
        <li>
          <strong>Unattached media uploads:</strong> hard-deleted after <strong>24 hours</strong>.
        </li>
        <li>
          <strong>Rejected and withdrawn Observations:</strong> hard-deleted after
          <strong>90 days</strong> together with their media, AI Analysis, and Review Events.
        </li>
        <li>
          <strong>Audit Logs:</strong> hard-deleted after <strong>1 year</strong> (and store actor,
          action, and entity identifiers only — never Observation content).
        </li>
        <li>
          <strong>Approved Observations:</strong> retained indefinitely as part of Leyte&rsquo;s
          public biodiversity record.
        </li>
        <li>
          <strong>Application logs:</strong> exclude IP addresses, request bodies, and tokens, and
          expire under the host&rsquo;s default retention policy.
        </li>
      </ul>
    </section>

    <section>
      <h2>6. Third-Party Processors</h2>
      <div class="bm-table-wrap">
        <table class="bm-table">
          <thead>
            <tr>
              <th>Third Party</th>
              <th>Status</th>
              <th>Role</th>
              <th>Data Shared &amp; Safeguards</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tp in THIRD_PARTY_PROCESSORS" :key="tp.name">
              <td><strong>{{ tp.name }}</strong></td>
              <td>
                <span
                  class="bm-badge"
                  :class="tp.status === 'active' ? 'bm-badge--active' : 'bm-badge--planned'"
                >
                  {{ tp.status === 'active' ? 'Active now' : 'On launch' }}
                </span>
              </td>
              <td>{{ tp.role }}</td>
              <td>
                <p>{{ tp.dataShared }}</p>
                <p>{{ tp.notes }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>7. Your Rights Under RA 10173</h2>
      <p>
        Under {{ COMPLIANCE_META.governingLaw }}, you have the right to be informed, to access your
        personal data, to request correction of inaccurate information, to withdraw consent, and to
        request erasure of your personal data.
      </p>
      <p>
        To exercise your rights of access or correction, email
        <a :href="`mailto:${COMPLIANCE_META.contactEmail}`">{{ COMPLIANCE_META.contactEmail }}</a>.
        To request account and data erasure, see our
        <NuxtLink to="/data-deletion">Data Deletion</NuxtLink> page for exact rules and a prefilled
        request button.
      </p>
    </section>
  </div>
</template>
