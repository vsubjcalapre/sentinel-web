import type { UserProfile, UserRole } from '~/types/api'
import { CONSENT_ONBOARDING_PATH, needsContributorConsent } from '~/utils/contributorConsent'

const ALL_AUTHENTICATED_ROLES: readonly UserRole[] = [
  'contributor',
  'reviewer',
  'administrator',
] as const

const REVIEWER_ROLES: readonly UserRole[] = ['reviewer', 'administrator'] as const
const ADMIN_ROLES: readonly UserRole[] = ['administrator'] as const

const PROTECTED_ROUTE_POLICIES: readonly {
  prefix: string
  roles: readonly UserRole[]
}[] = [
  { prefix: '/submit', roles: ALL_AUTHENTICATED_ROLES },
  { prefix: '/my-observations', roles: ALL_AUTHENTICATED_ROLES },
  { prefix: '/profile', roles: ALL_AUTHENTICATED_ROLES },
  { prefix: CONSENT_ONBOARDING_PATH, roles: ALL_AUTHENTICATED_ROLES },
  { prefix: '/review', roles: REVIEWER_ROLES },
  { prefix: '/reports', roles: ADMIN_ROLES },
] as const

/**
 * Routes that redirect wholesale to Contributor Consent onboarding (ADR 0004).
 * `/my-observations` and `/profile` stay viewable (RA 10173 right of access);
 * their mutations are blocked by the server's CONSENT_REQUIRED instead.
 */
const CONSENT_GATED_PREFIXES: readonly string[] = ['/submit'] as const

const AUTH_LOOP_PREFIXES = ['/sign-in', '/auth/callback'] as const

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`)
}

export function sanitizeRedirectPath(raw: unknown, fallback = '/'): string {
  const candidate = Array.isArray(raw) ? raw[0] : raw
  if (typeof candidate !== 'string') return fallback
  const trimmed = candidate.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback
  if (/[\r\n]/.test(trimmed)) return fallback

  const pathOnly = trimmed.split(/[?#]/, 1)[0] ?? ''
  if (AUTH_LOOP_PREFIXES.some((prefix) => matchesPrefix(pathOnly, prefix))) {
    return fallback
  }

  return trimmed
}

export function getRequiredRolesForPath(
  path: string,
  metaRequiredRoles?: readonly UserRole[],
): readonly UserRole[] | null {
  if (metaRequiredRoles && metaRequiredRoles.length > 0) {
    return metaRequiredRoles
  }

  const matched = PROTECTED_ROUTE_POLICIES.find((policy) => matchesPrefix(path, policy.prefix))
  return matched ? matched.roles : null
}

export function isConsentGatedPath(path: string): boolean {
  return CONSENT_GATED_PREFIXES.some((prefix) => matchesPrefix(path, prefix))
}

export function buildConsentOnboardingUrl(returnTo: string): string {
  const safe = sanitizeRedirectPath(returnTo)
  return safe === '/' || matchesPrefix(safe.split(/[?#]/, 1)[0] ?? '', CONSENT_ONBOARDING_PATH)
    ? CONSENT_ONBOARDING_PATH
    : `${CONSENT_ONBOARDING_PATH}?redirect=${encodeURIComponent(safe)}`
}

/** Where to land right after sign-in: onboarding first whenever consent is missing or outdated. */
export function resolvePostSignInPath(user: UserProfile | null, rawRedirect: unknown): string {
  const target = sanitizeRedirectPath(rawRedirect)
  return needsContributorConsent(user) ? buildConsentOnboardingUrl(target) : target
}

export interface RouteAccessInput {
  path: string
  fullPath: string
  isAuthenticated: boolean
  role: UserRole | null
  needsConsent?: boolean
  hasSessionToken?: boolean
  metaRequiredRoles?: readonly UserRole[]
}

export type RouteAccessDecision =
  | { action: 'allow' }
  | { action: 'redirect'; to: string }

export function evaluateRouteAccess(input: RouteAccessInput): RouteAccessDecision {
  const requiredRoles = getRequiredRolesForPath(input.path, input.metaRequiredRoles)
  if (!requiredRoles) {
    return { action: 'allow' }
  }

  if (!input.isAuthenticated || !input.role) {
    // Fail closed when the user has a session token but `/v1/me` failed to load (ADR 0004).
    if (input.hasSessionToken) {
      if (matchesPrefix(input.path, CONSENT_ONBOARDING_PATH)) {
        return { action: 'allow' }
      }
      if (isConsentGatedPath(input.path)) {
        return { action: 'redirect', to: buildConsentOnboardingUrl(input.fullPath) }
      }
    }

    const safeRedirect = sanitizeRedirectPath(input.fullPath)
    const redirectQuery =
      safeRedirect === '/' ? '' : `?redirect=${encodeURIComponent(safeRedirect)}`
    return {
      action: 'redirect',
      to: `/sign-in${redirectQuery}`,
    }
  }

  if (!requiredRoles.includes(input.role)) {
    return {
      action: 'redirect',
      to: '/?notice=restricted',
    }
  }

  if (input.needsConsent && isConsentGatedPath(input.path)) {
    return { action: 'redirect', to: buildConsentOnboardingUrl(input.fullPath) }
  }

  return { action: 'allow' }
}

function isProductionEnv(appEnv: unknown): boolean {
  return String(appEnv ?? 'production').trim().toLowerCase() === 'production'
}

export function isTestPasswordAuthEnabled(config: {
  appEnv?: unknown
  enableTestPasswordAuth?: unknown
}): boolean {
  if (isProductionEnv(config.appEnv)) return false
  return config.enableTestPasswordAuth === true || config.enableTestPasswordAuth === 'true'
}

export function isMockAuthEnabled(config: {
  appEnv?: unknown
  apiMode?: unknown
}): boolean {
  if (isProductionEnv(config.appEnv)) return false
  return String(config.apiMode ?? 'live').trim().toLowerCase() === 'mock'
}

