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

export function isNavLinkActive(currentPath: string, item: NavLinkItem): boolean {
  if (item.to === '/explore' && currentPath.startsWith('/observations/')) {
    return true
  }
  return currentPath === item.to || currentPath.startsWith(`${item.to}/`)
}
