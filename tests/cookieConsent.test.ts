import { describe, expect, it, vi } from 'vitest'
import {
  COOKIE_CONSENT_STORAGE_KEY,
  COOKIE_CONSENT_VERSION,
  loadCookieConsent,
  saveCookieConsent,
  type CookieConsentRecord,
} from '~/utils/cookieConsent'

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    dump: () => Object.fromEntries(store.entries()),
  }
}

describe('cookieConsent persistence seam', () => {
  it('returns null when no consent record is stored', () => {
    const storage = createMemoryStorage()
    expect(loadCookieConsent(storage)).toBeNull()
  })

  it('returns null for malformed JSON or outdated policy versions', () => {
    const badJson = createMemoryStorage({ [COOKIE_CONSENT_STORAGE_KEY]: '{not-json' })
    expect(loadCookieConsent(badJson)).toBeNull()

    const outdated = createMemoryStorage({
      [COOKIE_CONSENT_STORAGE_KEY]: JSON.stringify({
        version: '0.9',
        necessary: true,
        preferences: false,
        decidedAt: '2026-01-01T00:00:00.000Z',
      }),
    })
    expect(loadCookieConsent(outdated)).toBeNull()
  })

  it('saves consent to localStorage under biomap_cookie_consent and loads it back', async () => {
    const storage = createMemoryStorage()
    const fixedDate = new Date('2026-12-03T11:30:00.000Z')

    const saved = await saveCookieConsent(
      { preferences: true },
      { storage, now: () => fixedDate },
    )

    expect(saved).toEqual({
      version: COOKIE_CONSENT_VERSION,
      necessary: true,
      preferences: true,
      decidedAt: '2026-12-03T11:30:00.000Z',
    })

    const loaded = loadCookieConsent(storage)
    expect(loaded).toEqual(saved)
  })

  it('invokes the optional persistToBackend hook for future cookie_consent table sync', async () => {
    const storage = createMemoryStorage()
    const persistToBackend = vi.fn<(record: CookieConsentRecord) => Promise<void>>().mockResolvedValue()

    const saved = await saveCookieConsent(
      { preferences: false },
      { storage, persistToBackend },
    )

    expect(persistToBackend).toHaveBeenCalledTimes(1)
    expect(persistToBackend).toHaveBeenCalledWith(saved)
    expect(saved.preferences).toBe(false)
    expect(saved.necessary).toBe(true)
  })
})
