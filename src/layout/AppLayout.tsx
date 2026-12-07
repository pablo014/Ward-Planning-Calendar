import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { errorMessage, loadAllUnits } from '../lib/data'
import { loadTemplates, type Template } from '../lib/templates'
import type { Unit } from '../lib/types'
import type { AppData } from './appData'
import { navItems } from './nav'
import { SpeedDial } from './SpeedDial'

/** Header, navigation, and shared data for every signed-in page. */
export function AppLayout() {
  const { profile, unit, session, signOut } = useAuth()
  const [units, setUnits] = useState<Unit[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [error, setError] = useState<string | null>(null)

  const reloadUnits = useCallback(async () => {
    try {
      setUnits(await loadAllUnits())
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  const reloadTemplates = useCallback(async () => {
    try {
      setTemplates(await loadTemplates())
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  useEffect(() => {
    void reloadUnits()
    void reloadTemplates()
  }, [reloadUnits, reloadTemplates])

  if (!profile || !session) return null

  const items = navItems(profile.role)
  const where = unit ? `${unit.kind[0].toUpperCase() + unit.kind.slice(1)}: ${unit.name}` : 'Administrator'
  const data: AppData = { units, templates, reloadUnits, reloadTemplates }

  return (
    <>
      <header className="topbar">
        <span>
          <strong>Ward Planning Calendar</strong>
          <br />
          <span className="muted small">{where}</span>
        </span>
        <span>
          {profile.display_name} <span className="badge">{profile.role}</span>{' '}
          <button type="button" className="link" onClick={signOut}>
            Sign out
          </button>
        </span>
      </header>
      <nav className="topnav" aria-label="Pages">
        {items.map((item) => (
          <NavLink key={item.to} to={item.to} end>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <main className="stack page">
        {error && <p className="error">{error}</p>}
        <Outlet context={data} />
      </main>
      <SpeedDial items={items} />
    </>
  )
}
