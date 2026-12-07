import { useState, type FormEvent } from 'react'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'
import { hhmm, type Template } from '../lib/templates'
import type { Unit } from '../lib/types'

/** Starting values when saving an existing event as a template. */
export interface TemplateDraft {
  calendarId?: string
  name?: string
  title: string
  description: string
  location: string
  bring_list: string
  all_day: boolean
  start_time: string | null
  end_time: string | null
}

interface Props {
  /** Units the person may create templates for. */
  units: Unit[]
  template: Template | null
  draft?: TemplateDraft
  onSaved: () => Promise<void>
  onCancel: () => void
}

export function TemplateForm({ units, template, draft, onSaved, onCancel }: Props) {
  const src = template ?? draft
  const [calendarId, setCalendarId] = useState(
    template
      ? (template.group_id ?? template.ward_id ?? template.stake_id ?? '')
      : (draft?.calendarId ?? units[0]?.id ?? ''),
  )
  const [name, setName] = useState(template?.name ?? draft?.name ?? '')
  const [title, setTitle] = useState(src?.title ?? '')
  const [allDay, setAllDay] = useState(src?.all_day ?? false)
  const [startTime, setStartTime] = useState(hhmm(src?.start_time ?? null))
  const [endTime, setEndTime] = useState(hhmm(src?.end_time ?? null))
  const [location, setLocation] = useState(src?.location ?? '')
  const [description, setDescription] = useState(src?.description ?? '')
  const [bringList, setBringList] = useState(src?.bring_list ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!allDay && startTime && endTime && endTime < startTime) {
      setError('The end time must be after the start time.')
      return
    }
    const fields = {
      name: name.trim(),
      title: title.trim(),
      description: description.trim(),
      location: location.trim(),
      bring_list: bringList.trim(),
      all_day: allDay,
      start_time: allDay || !startTime ? null : startTime,
      end_time: allDay || !endTime ? null : endTime,
    }
    setBusy(true)
    try {
      if (template) {
        const { error } = await supabase.from('templates').update(fields).eq('id', template.id)
        if (error) throw error
      } else {
        const unit = units.find((u) => u.id === calendarId)
        if (!unit) throw new Error('Pick a calendar for this template.')
        const { error } = await supabase.from('templates').insert({
          ...fields,
          stake_id: unit.kind === 'stake' ? unit.id : null,
          ward_id: unit.kind === 'ward' ? unit.id : null,
          group_id: unit.kind === 'group' ? unit.id : null,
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
      <h3>{template ? 'Edit template' : 'New template'}</h3>
      <label>
        Belongs to
        <select value={calendarId} onChange={(e) => setCalendarId(e.target.value)} disabled={!!template}>
          {template && !units.some((u) => u.id === calendarId) && <option value={calendarId}>This unit</option>}
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.kind}: {u.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Template name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Campout" required />
      </label>
      <label>
        Event title
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day
      </label>
      {!allDay && (
        <div className="row">
          <label>
            Start
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </label>
          <label>
            End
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
        <textarea value={bringList} onChange={(e) => setBringList(e.target.value)} rows={4} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="submit" disabled={busy}>
          {template ? 'Save changes' : 'Save template'}
        </button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}
