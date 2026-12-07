import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorMessage } from '../lib/data'
import { addDays, calendarOf, dayKey, loadEvents, type CalendarEvent } from '../lib/events'
import type { Unit } from '../lib/types'
import { EventDetails } from './EventDetails'

const STEP_DAYS = 60

function dayHeading(key: string, today: Date): string {
  const d = new Date(`${key}T00:00`)
  const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000)
  const label = d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
  if (diff === 0) return `Today · ${label}`
  if (diff === 1) return `Tomorrow · ${label}`
  return label
}

/** Read-only list of what's coming up, grouped by day. */
export function Upcoming({ units }: { units: Unit[] }) {
  const [horizon, setHorizon] = useState(STEP_DAYS)
  const [events, setEvents] = useState<CalendarEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [calendarId, setCalendarId] = useState('')

  // Start of today (local), so events earlier today still show.
  const today = useMemo(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), n.getDate())
  }, [])

  const load = useCallback(async () => {
    try {
      setEvents(await loadEvents(today, addDays(today, horizon)))
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [today, horizon])

  useEffect(() => {
    void load()
  }, [load])

  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])
  const idOf = (e: CalendarEvent) => calendarOf(e)?.id ?? ''

  // Only offer calendars that actually have something coming up.
  const calendars = useMemo(() => {
    const ids = new Set((events ?? []).map(idOf))
    return units.filter((u) => ids.has(u.id))
  }, [events, units])

  const groups = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const e of events ?? []) {
      if (calendarId && idOf(e) !== calendarId) continue
      const key = dayKey(new Date(e.starts_at))
      map.set(key, [...(map.get(key) ?? []), e])
    }
    return [...map.entries()]
  }, [events, calendarId])

  return (
    <section className="card">
      <div className="cal-head">
        <h2>Upcoming</h2>
        {calendars.length > 1 && (
          <select value={calendarId} onChange={(e) => setCalendarId(e.target.value)} aria-label="Filter by calendar">
            <option value="">All calendars</option>
            {calendars.map((u) => (
              <option key={u.id} value={u.id}>
                {u.kind}: {u.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {events === null ? (
        <p>Loading…</p>
      ) : groups.length === 0 ? (
        <p className="muted">Nothing scheduled in the next {horizon} days.</p>
      ) : (
        groups.map(([key, list]) => (
          <div key={key} className="upcoming-day">
            <h3>{dayHeading(key, today)}</h3>
            <ul className="list">
              {list.map((e) => (
                <li key={e.id}>
                  <EventDetails event={e} calendarName={unitById.get(idOf(e))?.name ?? ''} />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      {events !== null && (
        <button type="button" className="secondary" onClick={() => setHorizon((h) => h + STEP_DAYS)}>
          Show {STEP_DAYS} more days
        </button>
      )}
    </section>
  )
}
