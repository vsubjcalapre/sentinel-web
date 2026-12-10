import type {
  ApiUserProfile,
  AttributionPreference,
  PrivacyNotice,
  RecordConsentRequest,
  UserProfile,
} from '~/types/api'

export const CONSENT_ONBOARDING_PATH = '/onboarding/consent'

export const ANONYMOUS_ATTRIBUTION_LABEL = 'Anonymous Contributor'

export const DISPLAY_NAME_MAX_LENGTH = 80

/** Map the sentinel-api profile to the web domain (glossary: Attribution Preference). */
export function toUserProfile(wire: ApiUserProfile): UserProfile {
  return {
    displayName: wire.displayName,
    role: wire.role,
    attributionPreference: wire.publicAttributionEnabled ? 'display_name' : 'anonymous',
    consentRequired: wire.consentRequired,
    consentNoticeVersion: wire.consentNoticeVersion,
    consentGivenAt: wire.consentGivenAt,
    licenseAcceptedAt: wire.licenseAcceptedAt,
  }
}

export function needsContributorConsent(user: UserProfile | null): boolean {
  return user !== null && user.consentRequired
}

/** A re-prompt: the person has consented before, but to an older Privacy Notice. */
export function isConsentReprompt(user: UserProfile | null): boolean {
  return needsContributorConsent(user) && Boolean(user?.consentGivenAt)
}

export function resolveInitialDisplayName(
  profileName: string | null | undefined,
  googleMetadata: Record<string, unknown> | null | undefined,
): string {
  const fromProfile = profileName?.trim()
  if (fromProfile) return fromProfile
  for (const key of ['given_name', 'full_name', 'name'] as const) {
    const value = googleMetadata?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

export function previewAttribution(
  displayName: string,
  preference: AttributionPreference | null,
): string {
  if (preference === 'anonymous') return ANONYMOUS_ATTRIBUTION_LABEL
  return displayName.trim() || 'your display name'
}

export interface ConsentFormInput {
  displayName: string
  attributionPreference: AttributionPreference | null
  privacyNoticeAccepted: boolean
  licenseAccepted: boolean
}

export type ConsentFormErrors = Partial<Record<keyof ConsentFormInput, string>>

export function validateConsentForm(input: ConsentFormInput): ConsentFormErrors {
  const errors: ConsentFormErrors = {}
  const name = input.displayName.trim()
  if (!name) {
    errors.displayName = 'Enter a display name.'
  } else if (name.length > DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = `Keep your display name to ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`
  }
  if (!input.attributionPreference) {
    errors.attributionPreference = 'Choose how approved observations credit you.'
  }
  if (!input.privacyNoticeAccepted) {
    errors.privacyNoticeAccepted = 'Tick to accept the Privacy Notice.'
  }
  if (!input.licenseAccepted) {
    errors.licenseAccepted = 'Tick to license your photos and notes under CC BY-NC 4.0.'
  }
  return errors
}

export function buildConsentRequest(
  notice: PrivacyNotice,
  input: ConsentFormInput,
): RecordConsentRequest {
  return {
    privacyNoticeUuid: notice.uuid,
    displayName: input.displayName.trim(),
    publicAttributionEnabled: input.attributionPreference === 'display_name',
    privacyNoticeAccepted: true,
    licenseAccepted: true,
  }
}
