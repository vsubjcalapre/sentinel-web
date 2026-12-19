export type DisclosureStatus = 'active' | 'planned'

export interface ComplianceMeta {
  appName: string
  projectCodeName: string
  operatorName: string
  appUrl: string
  contactEmail: string
  dataProtectionContactLabel: string
  policyVersion: string
  policyEffectiveDate: string
  /** One plain sentence shown on a Consent Re-prompt; update on every POLICY_VERSION bump. */
  policyChangeSummary: string
  governingLaw: string
  contentLicense: string
}

export interface ComplianceLink {
  to: string
  label: string
  shortLabel: string
  description: string
}

export interface BrowserStorageEntry {
  key: string
  mechanism: 'localStorage' | 'HTTP Cookie / Session Storage'
  category: 'Strictly Necessary' | 'Preferences'
  status: DisclosureStatus
  purpose: string
  retention: string
}

export interface ServerDataEntry {
  tableOrSource: string
  fieldsRecorded: string
  purpose: string
  retention: string
  status: DisclosureStatus
}

export interface ThirdPartyEntry {
  name: string
  role: string
  dataShared: string
  status: DisclosureStatus
  notes: string
}

export interface ErasureOutcomeItem {
  dataGroup: string
  action: 'Hard-deleted' | 'Anonymized & retained'
  details: string
}

export const COMPLIANCE_META: ComplianceMeta = {
  appName: 'BioMap Leyte',
  projectCodeName: 'Sentinel',
  operatorName: 'Makersphere',
  appUrl: 'https://sentinel-web-ten-psi.vercel.app',
  contactEmail: 'privacy@makersphere.ph',
  dataProtectionContactLabel: 'Data Protection Contact (Makersphere)',
  policyVersion: '1.1',
  policyEffectiveDate: 'December 17, 2026',
  policyChangeSummary:
    'Live wildlife Observation submissions, Gemini 2.5 Flash AI Analysis, and automated retention purges are now active.',
  governingLaw: 'Republic Act No. 10173 (Philippine Data Privacy Act of 2012)',
  contentLicense: 'Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)',
}

export const COMPLIANCE_LINKS: readonly ComplianceLink[] = [
  {
    to: '/privacy',
    label: 'Privacy Notice',
    shortLabel: 'Privacy',
    description: 'How BioMap Leyte collects, protects, retains, and erases personal data under RA 10173.',
  },
  {
    to: '/terms',
    label: 'Terms of Use',
    shortLabel: 'Terms',
    description: 'Rules for exploring records, submitting observations, CC BY-NC 4.0 licensing, and AI disclaimer.',
  },
  {
    to: '/cookies',
    label: 'Cookie Policy',
    shortLabel: 'Cookies',
    description: 'Complete inventory of browser storage keys and how to manage your Cookie Consent.',
  },
  {
    to: '/data-deletion',
    label: 'Data Deletion',
    shortLabel: 'Data Deletion',
    description: 'How to request account erasure and what is hard-deleted versus anonymized.',
  },
] as const

export const BROWSER_STORAGE_INVENTORY: readonly BrowserStorageEntry[] = [
  {
    key: 'biomap_cookie_consent',
    mechanism: 'localStorage',
    category: 'Strictly Necessary',
    status: 'active',
    purpose:
      'Stores your Cookie Consent record (Cookie Consent version, Strictly Necessary flag, optional Preferences choice, and decision timestamp) so the one-time notice does not reappear on every visit.',
    retention:
      'Persists in your browser until you clear site storage or a new Cookie Consent version requires re-confirmation when storage categories change.',
  },
  {
    key: 'sb-<project-ref>-auth-token',
    mechanism: 'localStorage',
    category: 'Strictly Necessary',
    status: 'active',
    purpose:
      'Used by Supabase Auth after Google Sign-In (PKCE) to maintain your authenticated Contributor, Reviewer, or Administrator session and attach Bearer JWTs to BioMap Leyte API requests.',
    retention: 'Session-bound; cleared immediately on sign-out or token expiration.',
  },
  {
    key: 'sb-<project-ref>-auth-token-code-verifier',
    mechanism: 'localStorage',
    category: 'Strictly Necessary',
    status: 'active',
    purpose:
      'Temporary PKCE code verifier written by Supabase Auth during the Google Sign-In redirect handshake to protect the OAuth callback exchange.',
    retention: 'Transient; removed automatically when /auth/callback completes the code exchange.',
  },
] as const

export const SERVER_RECORDED_DATA: readonly ServerDataEntry[] = [
  {
    tableOrSource: 'Vercel Runtime & Edge Infrastructure',
    fieldsRecorded: 'Standard HTTP delivery metadata required to serve prerendered pages and /api/health.',
    purpose: 'Serving the web application and protecting infrastructure reliability. Application logs exclude IP addresses, request bodies, and auth tokens.',
    retention: 'Expires automatically under Vercel Hobby default log retention.',
    status: 'active',
  },
  {
    tableOrSource: 'auth.users & public.profile',
    fieldsRecorded:
      'Google account identity (in Supabase Auth only — email is never copied to public.profile), display_name (pre-filled from Google given name), role, public_attribution_enabled, and Contributor Consent timestamps (consent_notice_uuid, consent_given_at, license_accepted_at).',
    purpose:
      'Authenticating Contributors, Reviewers, and Administrators via Supabase Auth and enforcing informed Contributor Consent before any submission or review write action.',
    retention: 'Kept while the account is active; hard-deleted upon Erasure request.',
    status: 'active',
  },
  {
    tableOrSource: 'public.observation',
    fieldsRecorded:
      'Client-minted uuid, wildlife_category, observed_at (published at date-only precision), field notes (description, habitat_notes, behavior_notes), exact_location, trigger-computed public_location (~5 km grid centroid for Sensitive Records), sensitivity flag, status, and server-stamped created_by / claimed_by.',
    purpose: 'Recording, validating, and publishing Leyte wildlife observations with location protection by default.',
    retention:
      'Approved Observations are kept indefinitely. Rejected and withdrawn Observations are hard-deleted automatically after 90 days.',
    status: 'active',
  },
  {
    tableOrSource: 'public.observation_media & Private Storage Bucket',
    fieldsRecorded:
      'Photo files (JPEG, PNG, WebP up to 10 MB) stored under uploader-anonymous paths (observations/<media uuid>), caption, file_size, and exif_stripped_at timestamp. EXIF and GPS metadata are stripped server-side; served via short-lived signed URLs.',
    purpose: 'Providing photographic evidence for Reviewer verification and public wildlife records without exposing device metadata.',
    retention:
      'Unattached uploads are hard-deleted after 24 hours. Media for rejected/withdrawn Observations are hard-deleted after 90 days. Approved media stay with approved Observations.',
    status: 'active',
  },
  {
    tableOrSource: 'public.ai_analysis',
    fieldsRecorded: 'Provider (gemini), model (gemini-2.5-flash), structured_result, status, and error_message.',
    purpose:
      'Offering unverified, non-public species suggestions to the submitting Contributor, Reviewers, and Administrators.',
    retention: 'Hard-deleted with rejected/withdrawn Observations after 90 days or on Erasure of unapproved Observations.',
    status: 'active',
  },
  {
    tableOrSource: 'public.review_event',
    fieldsRecorded: 'Immutable review actions (claim, unclaim, approve, reject, request_changes, flag/unflag sensitive), optional reason, corrections, and Reviewer identifier.',
    purpose: 'Maintaining scientific validation accountability.',
    retention: 'Hard-deleted with rejected/withdrawn Observations after 90 days; Reviewer link set to NULL on Erasure.',
    status: 'active',
  },
  {
    tableOrSource: 'public.audit_log',
    fieldsRecorded: 'Immutable actor, action, entity_type, entity_uuid, and created_at. Never stores Observation content.',
    purpose: 'Security auditing and administrative accountability.',
    retention: 'Automatically hard-deleted after 1 year; actor link set to NULL on Erasure.',
    status: 'active',
  },
  {
    tableOrSource: 'public.cookie_consent (future)',
    fieldsRecorded: 'Cookie Consent version, preference flags, and decision timestamp.',
    purpose: 'Recording verifiable Cookie Consent choices server-side once the backend endpoint is available.',
    retention: 'Not yet active; currently stored only in browser localStorage.',
    status: 'planned',
  },
] as const

export const THIRD_PARTY_PROCESSORS: readonly ThirdPartyEntry[] = [
  {
    name: 'Vercel Inc.',
    role: 'Web & API Hosting (Hobby plan)',
    dataShared: 'HTTP requests for prerendered pages and lightweight API routes (/api/health).',
    status: 'active',
    notes: 'No analytics or Vercel Web Analytics scripts are enabled.',
  },
  {
    name: 'Supabase Inc.',
    role: 'Managed Auth (PKCE + Bearer JWTs), PostgreSQL (PostGIS + RLS), and Private Object Storage',
    dataShared:
      'OAuth session tokens, account identity, account profiles, Contributor Consent records, wildlife Observations, EXIF-stripped photos, review history, and Audit Logs.',
    status: 'active',
    notes:
      'Hosts Supabase Auth, PostgreSQL with PostGIS and Row Level Security, and the private media bucket accessed through short-lived signed URLs.',
  },
  {
    name: 'Google LLC (Google Sign-In / OAuth)',
    role: 'Identity Provider for Contributor, Reviewer, and Administrator sign-in',
    dataShared:
      'OAuth authentication tokens, email address (kept in Supabase Auth only), Google given name for initial display_name, and Google profile photo URL.',
    status: 'active',
    notes:
      'Public Visitors do not sign in and do not interact with Google Sign-In. Public registration is strictly Google-only. Your Google profile photo URL is loaded only on your own /profile page and is never shown publicly.',
  },
  {
    name: 'OpenStreetMap Foundation (Tile Servers)',
    role: 'Interactive Map Raster Tiles for Leaflet location pickers and wildlife maps',
    dataShared:
      'Browser IP address and standard HTTP request headers sent when loading OpenStreetMap raster map tiles.',
    status: 'active',
    notes:
      'No OpenStreetMap cookies or tracking scripts are set by BioMap Leyte. Tile requests occur only on pages displaying an interactive map (such as /explore, /observations/[id], /submit, and /review/[id]).',
  },
  {
    name: 'Google LLC (Gemini 2.5 Flash)',
    role: 'AI-Assisted Species Suggestion (decision support only)',
    dataShared: 'Observation photo and notes submitted by signed-in Contributors for unverified species suggestions.',
    status: 'active',
    notes: 'AI output is never public, is always labeled "AI-assisted suggestion — not verified", and never decides approval.',
  },
] as const

export const ERASURE_OUTCOMES: readonly ErasureOutcomeItem[] = [
  {
    dataGroup: 'Authentication account & Profile',
    action: 'Hard-deleted',
    details: 'Your auth.users account and public.profile (display name, role, attribution preference, and consent timestamps) are permanently deleted.',
  },
  {
    dataGroup: 'Unapproved Observations & Draft media',
    action: 'Hard-deleted',
    details: 'All submitted, under-review, needs-changes, rejected, and withdrawn Observations — along with their photos, AI analyses, review events, and unattached uploads — are permanently deleted.',
  },
  {
    dataGroup: 'Approved Observations',
    action: 'Anonymized & retained',
    details:
      'Already-approved wildlife Observations remain in the public biodiversity record under CC BY-NC 4.0 with your author link removed (created_by set to NULL) and attributed only as "Anonymous Contributor".',
  },
  {
    dataGroup: 'Review history & Audit Logs on retained records',
    action: 'Anonymized & retained',
    details: 'Any remaining actor or reviewer references (claimed_by, created_by) on retained records and Audit Logs are set to NULL.',
  },
] as const

export function buildDataDeletionEmailBody(meta: ComplianceMeta = COMPLIANCE_META): string {
  return [
    `Hello ${meta.dataProtectionContactLabel},`,
    '',
    `I am requesting the erasure of my personal data from ${meta.appName} (${meta.appUrl}) under ${meta.governingLaw}.`,
    '',
    'Account details to help you locate my record:',
    '- Google Sign-In email address: [enter your email]',
    '- Display name used in BioMap Leyte: [enter your display name]',
    '',
    'I understand that:',
    '1. My account, profile, unattached uploads, and all unapproved Observations (with their photos, AI analyses, and review events) will be permanently hard-deleted.',
    '2. Any already-approved Observations will remain in the public biodiversity record attributed only as "Anonymous Contributor", with my account identifier removed.',
    '',
    'Thank you.',
  ].join('\n')
}

export function buildDataDeletionMailto(meta: ComplianceMeta = COMPLIANCE_META): string {
  const subject = `Data Deletion Request — ${meta.appName}`
  const body = buildDataDeletionEmailBody(meta)
  return `mailto:${meta.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
