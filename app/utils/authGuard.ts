import type { UserProfile, UserRole } from '~/types/api'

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
  { prefix: '/review', roles: REVIEWER_ROLES },
  { prefix: '/reports', roles: ADMIN_ROLES },
] as const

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

export interface RouteAccessInput {
  path: string
  fullPath: string
  isAuthenticated: boolean
  role: UserRole | null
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

export function needsContributorConsent(
  user: UserProfile | null,
  currentPolicyVersion: string,
): boolean {
  if (!user) return false
  return user.consentPolicyVersion !== currentPolicyVersion
}
