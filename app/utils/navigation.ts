import type { UserRole } from '~/types/api'

export interface NavLinkItem {
  to: string
  label: string
}

export function getPrimaryNavLinks(role: UserRole | null): NavLinkItem[] {
  const links: NavLinkItem[] = [{ to: '/explore', label: 'Explore' }]

  if (role) {
    links.push(
      { to: '/submit', label: 'Submit' },
      { to: '/my-observations', label: 'My Observations' },
    )
  }

  if (role === 'reviewer' || role === 'administrator') {
    links.push({ to: '/review', label: 'Review Queue' })
  }

  if (role === 'administrator') {
    links.push({ to: '/reports', label: 'Reports' })
  }

  return links
}

export function getAccountNavLink(role: UserRole | null): NavLinkItem {
  return role ? { to: '/profile', label: 'Profile' } : { to: '/sign-in', label: 'Sign in' }
}

export function getHeaderWorkspaceLink(role: UserRole | null): NavLinkItem {
  return role ? { to: '/explore', label: 'Open workspace' } : { to: '/explore', label: 'Explore' }
}

const ROLE_LABELS: Record<UserRole, string> = {
  contributor: 'Contributor',
  reviewer: 'Reviewer',
  administrator: 'Administrator',
}

export function getRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role]
}

export function getUserInitials(displayName: string | null | undefined): string {
  const parts = (displayName ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (parts.length === 0) return 'A'
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase()
  }
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
}

export function isNavLinkActive(currentPath: string, item: NavLinkItem): boolean {
  if (item.to === '/explore' && currentPath.startsWith('/observations/')) {
    return true
  }
  return currentPath === item.to || currentPath.startsWith(`${item.to}/`)
}
