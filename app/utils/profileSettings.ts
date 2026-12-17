import type { AttributionPreference, UpdateProfileRequest } from '~/types/api'
import { DISPLAY_NAME_MAX_LENGTH } from '~/utils/contributorConsent'

const DISALLOWED_DISPLAY_NAME_CHAR = /[\p{Cc}\p{Zl}\p{Zp}]/u

function hasDisallowedDisplayNameChar(value: string): boolean {
  return DISALLOWED_DISPLAY_NAME_CHAR.test(value)
}

export function validateDisplayName(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return 'Enter a display name.'
  }
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return `Keep your display name to ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`
  }
  if (hasDisallowedDisplayNameChar(trimmed)) {
    return 'Display name cannot contain control characters or line breaks.'
  }
  return null
}

export interface ProfileEditableFields {
  displayName: string
  attributionPreference: AttributionPreference
}

export function buildProfilePatch(
  current: ProfileEditableFields,
  next: ProfileEditableFields,
): UpdateProfileRequest | null {
  const patch: UpdateProfileRequest = {}
  const trimmedName = next.displayName.trim()

  if (trimmedName !== current.displayName.trim()) {
    patch.displayName = trimmedName
  }
  if (next.attributionPreference !== current.attributionPreference) {
    patch.attributionPreference = next.attributionPreference
  }

  return Object.keys(patch).length > 0 ? patch : null
}
