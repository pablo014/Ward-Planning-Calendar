import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { errorMessage, loadAllUnits } from '../lib/data'
import { loadTemplates, type Template } from '../lib/templates'
import { roleAtLeast, type Unit } from '../lib/types'
import { Calendar } from './Calendar'
import { JoinRequests } from './JoinRequests'
import { Members } from './Members'
import { Tank } from './Tank'
import { Templates } from './Templates'
import { Units } from './Units'

/** Signed in and belonging to a unit. */
export function Home() {
  const { profile, unit, session, signOut } = useAuth()
  const [units, setUnits] = useState<Unit[]>([])
  const [error, setError] = useState<string | null>(null)
  const [calendarKey, setCalendarKey] = useState(0)
  const [templates, setTemplates] = useState<Template[]>([])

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
            {unit
              ? `${unit.kind[0].toUpperCase() + unit.kind.slice(1)}: ${unit.name}`
              : 'Administrator'}
          </h2>
          {!unit && <p className="muted">You have access to every stake, ward, and group.</p>}
        </section>
        {error && <p className="error">{error}</p>}
        <Calendar units={units} role={profile.role} myUnit={unit}
          templates={templates}
          onTemplatesChanged={reloadTemplates}
          refreshKey={calendarKey}
        />
        <Tank
          myId={session.user.id}
          units={units}
          role={profile.role}
          myUnit={unit}
          templates={templates}
          onScheduled={() => setCalendarKey((k) => k + 1)}
        />
        {roleAtLeast(profile.role, 'leader') && (
          <Templates
            templates={templates}
            units={units}
            role={profile.role}
            myUnit={unit}
            onChanged={reloadTemplates}
          />
        )}
        {roleAtLeast(profile.role, 'leader') && <JoinRequests myId={session.user.id} units={units} />}
        {profile.role === 'admin' && <Members myId={session.user.id} units={units} />}
        <Units units={units} role={profile.role} onChanged={reloadUnits} />
      </main>
    </>
  )
}
