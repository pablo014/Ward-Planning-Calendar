import { NavLink } from 'react-router'
import { useAuth } from '../auth/useAuth'
import type { NavItem } from './nav'

interface Props {
  /** Small line under the title, e.g. the person's unit. */
  subtitle?: string
  /** Page links, shown in the header on wide screens. On phones the speed dial is used instead. */
  items?: NavItem[]
}

/** App title and the signed-in person; on desktop it also carries the navigation. */
export function Header({ subtitle, items }: Props) {
  const { profile, signOut } = useAuth()

  return (
    <header className="header">
      <div className="header-inner">
        <div className="header-brand">
          <strong>Ward Planning Calendar</strong>
          {subtitle && <span className="muted small">{subtitle}</span>}
        </div>
        {items && (
          <nav className="header-nav" aria-label="Pages">
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} end>
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="header-user">
          <span className="header-name">{profile?.display_name}</span>
          {profile && <span className="badge">{profile.role}</span>}
          <button type="button" className="link" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    </header>
  )
}
