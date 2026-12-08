import { roleAtLeast, type Role } from '../lib/types'

export interface NavItem {
  to: string
  label: string
  icon: string
}

/** Pages the person can reach. Leader-only and admin-only pages are hidden from everyone else. */
export function navItems(role: Role): NavItem[] {
  const items: NavItem[] = [
    { to: '/', label: 'Calendar', icon: '📅' },
    { to: '/tank', label: 'Event tank', icon: '💡' },
  ]
  if (roleAtLeast(role, 'leader')) {
    items.push({ to: '/templates', label: 'Templates', icon: '📋' })
    items.push({ to: '/requests', label: 'Join requests', icon: '📨' })
    items.push({ to: '/invite', label: 'Invite', icon: '✉️' })
  }
  if (role === 'admin') items.push({ to: '/members', label: 'Members', icon: '👥' })
  items.push({ to: '/units', label: 'Units', icon: '🏛️' })
  return items
}
