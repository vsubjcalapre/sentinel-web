import type { UserRole } from '~/types/api'

export interface NavLinkItem {
  to: string
  label: string
  matchPrefix?: string
}

export function getPrimaryNavLinks(role: UserRole | null): NavLinkItem[] {
  const links: NavLinkItem[] = [
    { to: '/explore', label: 'Explore', matchPrefix: '/explore' },
  ]

  if (role) {
    links.push(
      { to: '/submit', label: 'Submit', matchPrefix: '/submit' },
      { to: '/my-observations', label: 'My Observations', matchPrefix: '/my-observations' },
    )
  }

  if (role === 'reviewer' || role === 'administrator') {
    links.push({ to: '/review', label: 'Review Queue', matchPrefix: '/review' })
  }

  if (role === 'administrator') {
    links.push({ to: '/reports', label: 'Reports', matchPrefix: '/reports' })
  }

  return links
}

export function getAccountNavLink(role: UserRole | null): NavLinkItem {
  return role
    ? { to: '/profile', label: 'Profile', matchPrefix: '/profile' }
    : { to: '/sign-in', label: 'Sign in', matchPrefix: '/sign-in' }
}

export function isNavLinkActive(currentPath: string, item: NavLinkItem): boolean {
  if (currentPath === item.to) return true
  if (item.matchPrefix && currentPath.startsWith(`${item.matchPrefix}/`)) return true
  return false
}
