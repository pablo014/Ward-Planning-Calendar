import { useState, type FormEvent } from 'react'
import { dayKey, timeKey, type CalendarEvent } from '../lib/events'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'
import { hhmm, type Template } from '../lib/templates'
import type { Unit } from '../lib/types'
import { TemplatePicker } from './TemplatePicker'

interface Props {
  /** Calendars the person may add events to. */
  units: Unit[]
  allUnits: Unit[]
  templates: Template[]
  /** Event being edited, or null to create one. */
  event: CalendarEvent | null
  defaultDate: string
  onSaved: () => Promise<void>
  onCancel: () => void
}

export function EventForm({ units, allUnits, templates, event, defaultDate, onSaved, onCancel }: Props) {
  const start = event ? new Date(event.starts_at) : null
  const end = event?.ends_at ? new Date(event.ends_at) : null

  const [calendarId, setCalendarId] = useState(
    event ? (event.group_id ?? event.ward_id ?? event.stake_id ?? '') : (units[0]?.id ?? ''),
  )
  const [title, setTitle] = useState(event?.title ?? '')
  const [date, setDate] = useState(start ? dayKey(start) : defaultDate)
  const [allDay, setAllDay] = useState(event?.all_day ?? false)
  const [startTime, setStartTime] = useState(start && !event?.all_day ? timeKey(start) : '09:00')
  const [endTime, setEndTime] = useState(end ? timeKey(end) : '')
  const [location, setLocation] = useState(event?.location ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [bringList, setBringList] = useState(event?.bring_list ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function applyTemplate(t: Template) {
    if (t.title) setTitle(t.title)
    setLocation(t.location)
    setDescription(t.description)
    setBringList(t.bring_list)
    setAllDay(t.all_day)
    if (t.start_time) setStartTime(hhmm(t.start_time))
    setEndTime(hhmm(t.end_time))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const startsAt = new Date(`${date}T${allDay ? '00:00' : startTime}`)
    const endsAt = !allDay && endTime ? new Date(`${date}T${endTime}`) : null
    if (endsAt && endsAt < startsAt) {
      setError('The end time must be after the start time.')
      return
    }

    const fields = {
      title: title.trim(),
      description: description.trim(),
      location: location.trim(),
      bring_list: bringList.trim(),
      starts_at: startsAt.toISOString(),
      ends_at: endsAt ? endsAt.toISOString() : null,
      all_day: allDay,
    }

    setBusy(true)
    try {
      if (event) {
        const { error } = await supabase.from('events').update(fields).eq('id', event.id)
        if (error) throw error
      } else {
        const calendar = units.find((u) => u.id === calendarId)
        if (!calendar) throw new Error('Pick a calendar.')
        const { error } = await supabase.from('events').insert({
          ...fields,
          stake_id: calendar.kind === 'stake' ? calendar.id : null,
          ward_id: calendar.kind === 'ward' ? calendar.id : null,
          group_id: calendar.kind === 'group' ? calendar.id : null,
        })
        if (error) throw error
      }
      await onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="event-form">
      <h3>{event ? 'Edit event' : 'New event'}</h3>
      {!event && <TemplatePicker templates={templates} allUnits={allUnits} onPick={applyTemplate} />}
      <label>
        Calendar
        <select value={calendarId} onChange={(e) => setCalendarId(e.target.value)} disabled={!!event}>
          {event && !units.some((u) => u.id === calendarId) && <option value={calendarId}>This calendar</option>}
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.kind}: {u.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
      </label>
      <label>
        Date
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>
      <label className="check">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day
      </label>
      {!allDay && (
        <div className="row">
          <label>
            Start
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </label>
          <label>
            End (optional)
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </label>
        </div>
      )}
      <label>
        Location
        <input value={location} onChange={(e) => setLocation(e.target.value)} />
      </label>
      <label>
        Description
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
      </label>
      <label>
        What to bring (one item per line)
        <textarea value={bringList} onChange={(e) => setBringList(e.target.value)} rows={3} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="submit" disabled={busy}>
          {event ? 'Save changes' : 'Add event'}
        </button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}
