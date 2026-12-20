import type {
  ApiUserProfile,
  AttributionPreference,
  PrivacyNotice,
  RecordConsentRequest,
  UserProfile,
} from '~/types/api'
import { validateDisplayName } from '~/utils/profileSettings'

export const CONSENT_ONBOARDING_PATH = '/onboarding/consent'

export const ANONYMOUS_ATTRIBUTION_LABEL = 'Anonymous Contributor'

export const DISPLAY_NAME_MAX_LENGTH = 40

/** Map the sentinel-api profile to the web domain (glossary: Attribution Preference). */
export function toUserProfile(wire: ApiUserProfile): UserProfile {
  return {
    displayName: wire.displayName,
    role: wire.role,
    attributionPreference: wire.attributionPreference,
    consentRequired: !wire.consentCurrent,
    consentNoticeVersion: wire.consentPolicyVersion,
    consentGivenAt: wire.consentRecordedAt,
    licenseAcceptedAt: wire.consentRecordedAt,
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
  const displayNameError = validateDisplayName(input.displayName)
  if (displayNameError) {
    errors.displayName = displayNameError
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
  notice: Pick<PrivacyNotice, 'uuid'>,
  input: {
    displayName: string
    attributionPreference: AttributionPreference
  },
): RecordConsentRequest {
  return {
    privacyNoticeUuid: notice.uuid,
    displayName: input.displayName.trim(),
    attributionPreference: input.attributionPreference,
    acceptPrivacyNotice: true,
    acceptLicense: true,
  }
}
