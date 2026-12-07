import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorMessage } from '../lib/data'
import {
  calendarOf,
  dayKey,
  editableUnits,
  formatTime,
  loadEvents,
  type CalendarEvent,
} from '../lib/events'
import { supabase } from '../lib/supabase'
import type { Role, Unit } from '../lib/types'
import { EventForm } from './EventForm'

interface Props {
  units: Unit[]
  role: Role
  myUnit: Unit | null
  /** Bumped by the parent when events change elsewhere (e.g. scheduled from the tank). */
  refreshKey: number
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export function Calendar({ units, role, myUnit, refreshKey }: Props) {
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selected, setSelected] = useState(() => dayKey(new Date()))
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<{ event: CalendarEvent | null } | null>(null)

  // Always show six full weeks, starting on Sunday.
  const gridStart = useMemo(() => addDays(month, -month.getDay()), [month])
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)), [gridStart])

  const reload = useCallback(async () => {
    try {
      setEvents(await loadEvents(gridStart, addDays(gridStart, 42)))
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [gridStart])

  useEffect(() => {
    void reload()
  }, [reload, refreshKey])

  const editable = useMemo(() => editableUnits(units, role, myUnit), [units, role, myUnit])
  const editableIds = useMemo(() => new Set(editable.map((u) => u.id)), [editable])

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const e of events) {
      const key = dayKey(new Date(e.starts_at))
      map.set(key, [...(map.get(key) ?? []), e])
    }
    return map
  }, [events])

  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])
  const calendarName = (e: CalendarEvent) => {
    const c = calendarOf(e)
    const unit = c && unitById.get(c.id)
    return unit ? unit.name : ''
  }
  const canEdit = (e: CalendarEvent) => {
    const c = calendarOf(e)
    return !!c && editableIds.has(c.id)
  }

  async function remove(e: CalendarEvent) {
    if (!window.confirm(`Delete "${e.title}"?`)) return
    const { error } = await supabase.from('events').delete().eq('id', e.id)
    if (error) setError(errorMessage(error))
    else await reload()
  }

  const todayKey = dayKey(new Date())
  const dayEvents = byDay.get(selected) ?? []
  const monthLabel = month.toLocaleDateString([], { month: 'long', year: 'numeric' })

  return (
    <section className="card">
      <div className="cal-head">
        <h2>{monthLabel}</h2>
        <div className="row">
          <button type="button" className="secondary" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            ‹
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const now = new Date()
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
              setSelected(dayKey(now))
            }}
          >
            Today
          </button>
          <button type="button" className="secondary" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            ›
          </button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="cal-grid">
        {WEEKDAYS.map((d) => (
          <div key={d} className="cal-weekday">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const key = dayKey(d)
          const list = byDay.get(key) ?? []
          const classes = [
            'cal-day',
            d.getMonth() !== month.getMonth() ? 'other' : '',
            key === todayKey ? 'today' : '',
            key === selected ? 'selected' : '',
          ].join(' ')
          return (
            <button type="button" key={key} className={classes} onClick={() => setSelected(key)}>
              <span className="cal-num">{d.getDate()}</span>
              {list.slice(0, 2).map((e) => (
                <span key={e.id} className={`chip ${calendarOf(e)?.kind ?? ''}`}>
                  {e.title}
                </span>
              ))}
              {list.length > 2 && <span className="more">+{list.length - 2} more</span>}
            </button>
          )
        })}
      </div>

      <div className="agenda">
        <div className="cal-head">
          <h3>{new Date(`${selected}T00:00`).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
          {editable.length > 0 && !form && (
            <button type="button" onClick={() => setForm({ event: null })}>
              Add event
            </button>
          )}
        </div>

        {form ? (
          <EventForm
            key={form.event?.id ?? 'new'}
            units={editable}
            event={form.event}
            defaultDate={selected}
            onCancel={() => setForm(null)}
            onSaved={async () => {
              setForm(null)
              await reload()
            }}
          />
        ) : dayEvents.length === 0 ? (
          <p className="muted">No events.</p>
        ) : (
          <ul className="list">
            {dayEvents.map((e) => (
              <li key={e.id}>
                <span>
                  <span className={`chip ${calendarOf(e)?.kind ?? ''}`}>{calendarName(e) || 'Calendar'}</span>{' '}
                  <strong>{e.title}</strong>
                  <br />
                  <span className="muted">
                    {e.all_day ? 'All day' : formatTime(e.starts_at) + (e.ends_at ? ` – ${formatTime(e.ends_at)}` : '')}
                    {e.location && ` · ${e.location}`}
                  </span>
                  {e.description && <p className="desc">{e.description}</p>}
                </span>
                {canEdit(e) && (
                  <span className="row">
                    <button type="button" className="secondary" onClick={() => setForm({ event: e })}>
                      Edit
                    </button>
                    <button type="button" className="secondary" onClick={() => void remove(e)}>
                      Delete
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
