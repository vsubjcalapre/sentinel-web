export const COOKIE_CONSENT_STORAGE_KEY = 'biomap_cookie_consent'
/**
 * Versioned independently from COMPLIANCE_META.policyVersion (see ADR 0005).
 * Bump only when browser storage keys or Cookie Consent categories change.
 */
export const COOKIE_CONSENT_VERSION = '1.0'

export interface CookieConsentDecision {
  preferences: boolean
}

export interface CookieConsentRecord {
  version: string
  necessary: true
  preferences: boolean
  decidedAt: string
}

export interface SaveCookieConsentOptions {
  storage?: Pick<Storage, 'setItem'> | null
  /**
   * Future seam for syncing Cookie Consent to the backend `cookie_consent` table.
   * When sentinel-api exposes the endpoint, wire it here without changing UI callers.
   */
  persistToBackend?: (record: CookieConsentRecord) => Promise<void>
  now?: () => Date
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function isValidCookieConsentRecord(value: unknown): value is CookieConsentRecord {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.version === 'string' &&
    candidate.necessary === true &&
    typeof candidate.preferences === 'boolean' &&
    typeof candidate.decidedAt === 'string' &&
    candidate.decidedAt.length > 0
  )
}

export function loadCookieConsent(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): CookieConsentRecord | null {
  if (!storage) {
    return null
  }
  try {
    const raw = storage.getItem(COOKIE_CONSENT_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (!isValidCookieConsentRecord(parsed)) {
      return null
    }
    if (parsed.version !== COOKIE_CONSENT_VERSION) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/**
 * Single persistence entry point for Cookie Consent.
 * Currently writes to browser localStorage (`biomap_cookie_consent`) and supports an
 * optional `persistToBackend` hook for the future `cookie_consent` database table.
 */
export async function saveCookieConsent(
  decision: CookieConsentDecision,
  options: SaveCookieConsentOptions = {},
): Promise<CookieConsentRecord> {
  const timestamp = (options.now ? options.now() : new Date()).toISOString()
  const record: CookieConsentRecord = {
    version: COOKIE_CONSENT_VERSION,
    necessary: true,
    preferences: Boolean(decision.preferences),
    decidedAt: timestamp,
  }

  const storage = options.storage === undefined ? getDefaultStorage() : options.storage
  if (storage) {
    try {
      storage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(record))
    } catch {
      // Ignore storage quota or private-mode errors while still returning the in-memory decision.
    }
  }

  if (options.persistToBackend) {
    await options.persistToBackend(record)
  }

  return record
}
