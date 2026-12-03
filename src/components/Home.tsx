import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { errorMessage, loadAllUnits } from '../lib/data'
import { roleAtLeast, type Unit } from '../lib/types'
import { JoinRequests } from './JoinRequests'
import { Units } from './Units'

/** Signed in and belonging to a unit. */
export function Home() {
  const { profile, unit, session, signOut } = useAuth()
  const [units, setUnits] = useState<Unit[]>([])
  const [error, setError] = useState<string | null>(null)

  const reloadUnits = useCallback(async () => {
    try {
      setUnits(await loadAllUnits())
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  useEffect(() => {
    void reloadUnits()
  }, [reloadUnits])

  if (!profile || !unit || !session) return null

  return (
    <>
      <header className="topbar">
        <strong>Ward Planning Calendar</strong>
        <span>
          {profile.display_name} <span className="badge">{profile.role}</span>{' '}
          <button type="button" className="link" onClick={signOut}>
            Sign out
          </button>
        </span>
      </header>
      <main className="stack">
        <section className="card">
          <h2>
            {unit.kind[0].toUpperCase() + unit.kind.slice(1)}: {unit.name}
          </h2>
          <p className="muted">Calendars are coming soon.</p>
        </section>
        {error && <p className="error">{error}</p>}
        {roleAtLeast(profile.role, 'leader') && <JoinRequests myId={session.user.id} units={units} />}
        <Units units={units} role={profile.role} myUnit={unit} onChanged={reloadUnits} />
      </main>
    </>
  )
}
