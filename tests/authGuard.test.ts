import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  evaluateRouteAccess,
  getRequiredRolesForPath,
  isMockAuthEnabled,
  isTestPasswordAuthEnabled,
  needsContributorConsent,
  sanitizeRedirectPath,
} from '~/utils/authGuard'
import type { UserProfile } from '~/types/api'

describe('authGuard seam', () => {
  describe('sanitizeRedirectPath', () => {
    it('allows safe same-origin relative paths with query strings', () => {
      expect(sanitizeRedirectPath('/review')).toBe('/review')
      expect(sanitizeRedirectPath('/submit?draft=1')).toBe('/submit?draft=1')
      expect(sanitizeRedirectPath('/my-observations/obs-1')).toBe('/my-observations/obs-1')
    })

    it('rejects external URLs, protocol-relative URLs, and auth-loop paths', () => {
      expect(sanitizeRedirectPath('https://evil.example/phish')).toBe('/')
      expect(sanitizeRedirectPath('//evil.example/phish')).toBe('/')
      expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/')
      expect(sanitizeRedirectPath('/sign-in')).toBe('/')
      expect(sanitizeRedirectPath('/sign-in?redirect=/review')).toBe('/')
      expect(sanitizeRedirectPath('/auth/callback?code=abc')).toBe('/')
      expect(sanitizeRedirectPath('')).toBe('/')
      expect(sanitizeRedirectPath(undefined)).toBe('/')
    })
  })

  describe('getRequiredRolesForPath', () => {
    it('returns null for public and auth routes', () => {
      expect(getRequiredRolesForPath('/')).toBeNull()
      expect(getRequiredRolesForPath('/explore')).toBeNull()
      expect(getRequiredRolesForPath('/privacy')).toBeNull()
      expect(getRequiredRolesForPath('/terms')).toBeNull()
      expect(getRequiredRolesForPath('/cookies')).toBeNull()
      expect(getRequiredRolesForPath('/data-deletion')).toBeNull()
      expect(getRequiredRolesForPath('/sign-in')).toBeNull()
      expect(getRequiredRolesForPath('/auth/callback')).toBeNull()
    })

    it('enforces Contributor, Reviewer, and Administrator route policies', () => {
      expect(getRequiredRolesForPath('/submit')).toEqual([
        'contributor',
        'reviewer',
        'administrator',
      ])
      expect(getRequiredRolesForPath('/my-observations')).toEqual([
        'contributor',
        'reviewer',
        'administrator',
      ])
      expect(getRequiredRolesForPath('/profile')).toEqual([
        'contributor',
        'reviewer',
        'administrator',
      ])
      expect(getRequiredRolesForPath('/review')).toEqual(['reviewer', 'administrator'])
      expect(getRequiredRolesForPath('/review/obs-1')).toEqual(['reviewer', 'administrator'])
      expect(getRequiredRolesForPath('/reports')).toEqual(['administrator'])
    })

    it('honors explicit route meta requiredRoles overrides', () => {
      expect(getRequiredRolesForPath('/custom-admin', ['administrator'])).toEqual([
        'administrator',
      ])
    })
  })

  describe('evaluateRouteAccess', () => {
    it('allows Public Visitors on public routes', () => {
      expect(
        evaluateRouteAccess({
          path: '/explore',
          fullPath: '/explore?category=bird',
          isAuthenticated: false,
          role: null,
        }),
      ).toEqual({ action: 'allow' })
    })

    it('redirects unauthenticated visitors on protected routes to /sign-in with safe redirect', () => {
      expect(
        evaluateRouteAccess({
          path: '/review',
          fullPath: '/review?status=pending',
          isAuthenticated: false,
          role: null,
        }),
      ).toEqual({
        action: 'redirect',
        to: '/sign-in?redirect=%2Freview%3Fstatus%3Dpending',
      })
    })

    it('redirects authenticated users lacking the required role to /?notice=restricted', () => {
      expect(
        evaluateRouteAccess({
          path: '/reports',
          fullPath: '/reports',
          isAuthenticated: true,
          role: 'reviewer',
        }),
      ).toEqual({
        action: 'redirect',
        to: '/?notice=restricted',
      })
    })

    it('allows authenticated users whose role satisfies the route policy', () => {
      expect(
        evaluateRouteAccess({
          path: '/review',
          fullPath: '/review',
          isAuthenticated: true,
          role: 'reviewer',
        }),
      ).toEqual({ action: 'allow' })

      expect(
        evaluateRouteAccess({
          path: '/reports',
          fullPath: '/reports',
          isAuthenticated: true,
          role: 'administrator',
        }),
      ).toEqual({ action: 'allow' })
    })
  })

  describe('non-production auth feature gates', () => {
    it('disables email/password sign-in in production even if flag is true', () => {
      expect(
        isTestPasswordAuthEnabled({ appEnv: 'production', enableTestPasswordAuth: true }),
      ).toBe(false)
      expect(
        isTestPasswordAuthEnabled({ appEnv: 'PRODUCTION', enableTestPasswordAuth: true }),
      ).toBe(false)
      expect(
        isTestPasswordAuthEnabled({ appEnv: 'development', enableTestPasswordAuth: false }),
      ).toBe(false)
      expect(
        isTestPasswordAuthEnabled({ appEnv: 'development', enableTestPasswordAuth: true }),
      ).toBe(true)
      expect(
        isTestPasswordAuthEnabled({ appEnv: 'staging', enableTestPasswordAuth: true }),
      ).toBe(true)
    })

    it('disables mock role sign-in in production even if apiMode is mock', () => {
      expect(isMockAuthEnabled({ appEnv: 'production', apiMode: 'mock' })).toBe(false)
      expect(isMockAuthEnabled({ appEnv: 'development', apiMode: 'live' })).toBe(false)
      expect(isMockAuthEnabled({ appEnv: 'development', apiMode: 'mock' })).toBe(true)
    })
  })

  describe('needsContributorConsent', () => {
    const baseUser: UserProfile = {
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentPolicyVersion: '1.0',
      consentRecordedAt: '2026-11-10T08:00:00Z',
    }

    it('returns false when unauthenticated or when policy version matches', () => {
      expect(needsContributorConsent(null, '1.0')).toBe(false)
      expect(needsContributorConsent(baseUser, '1.0')).toBe(false)
    })

    it('returns true when signed in without consent or with an older policy version', () => {
      expect(
        needsContributorConsent({ ...baseUser, consentPolicyVersion: null }, '1.0'),
      ).toBe(true)
      expect(needsContributorConsent(baseUser, '1.1')).toBe(true)
    })
  })

  describe('auth.global middleware wiring', () => {
    it('skips hydration on public routes and awaits hydration before redirecting protected routes', async () => {
      const hydrateSession = vi.fn(async () => {
        isHydrated.value = true
      })
      const navigateTo = vi.fn((to: string) => to)
      const isHydrated = ref(false)
      const isAuthenticated = ref(false)
      const role = ref(null)

      Object.assign(globalThis, {
        defineNuxtRouteMiddleware: (fn: unknown) => fn,
        navigateTo,
        useAuthSession: () => ({
          isHydrated,
          isAuthenticated,
          role,
          hydrateSession,
        }),
      })

      const { default: middleware } = await import('~/middleware/auth.global')

      await (middleware as (to: { path: string; fullPath: string; meta: Record<string, unknown> }) => Promise<unknown>)({
        path: '/privacy',
        fullPath: '/privacy',
        meta: {},
      })
      expect(hydrateSession).not.toHaveBeenCalled()
      expect(navigateTo).not.toHaveBeenCalled()

      await (middleware as (to: { path: string; fullPath: string; meta: Record<string, unknown> }) => Promise<unknown>)({
        path: '/review',
        fullPath: '/review?status=pending',
        meta: {},
      })
      expect(hydrateSession).toHaveBeenCalledTimes(1)
      expect(navigateTo).toHaveBeenCalledWith('/sign-in?redirect=%2Freview%3Fstatus%3Dpending', {
        replace: true,
      })
    })
  })
})
