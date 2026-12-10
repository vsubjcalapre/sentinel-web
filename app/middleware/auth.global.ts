import type { UserRole } from '~/types/api'
import { evaluateRouteAccess, getRequiredRolesForPath } from '~/utils/authGuard'

export default defineNuxtRouteMiddleware(async (to) => {
  const metaRoles = Array.isArray(to.meta.requiredRoles)
    ? (to.meta.requiredRoles as readonly UserRole[])
    : undefined

  const requiredRoles = getRequiredRolesForPath(to.path, metaRoles)
  if (!requiredRoles) {
    return
  }

  // Supabase Auth is client-side (ADR 0002); defer protected route checks to the client.
  if (import.meta.server) {
    return
  }

  const auth = useAuthSession()
  if (!auth.isHydrated.value) {
    await auth.hydrateSession()
  }

  const decision = evaluateRouteAccess({
    path: to.path,
    fullPath: to.fullPath,
    isAuthenticated: auth.isAuthenticated.value,
    role: auth.role.value,
    needsConsent: auth.needsConsent.value,
    hasSessionToken: Boolean(auth.accessToken.value),
    metaRequiredRoles: metaRoles,
  })

  if (decision.action === 'redirect') {
    return navigateTo(decision.to, { replace: true })
  }
})
