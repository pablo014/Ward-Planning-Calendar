import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { errorMessage, scopeOf } from '../lib/data'
import { dayKey, editableUnits, viewableUnits } from '../lib/events'
import { supabase } from '../lib/supabase'
import { loadTank, type TankItem } from '../lib/tank'
import type { Template } from '../lib/templates'
import type { Role, Unit } from '../lib/types'
import { BringList } from './BringList'
import { TemplatePicker } from './TemplatePicker'

interface Props {
  myId: string
  units: Unit[]
  role: Role
  myUnit: Unit | null
  templates: Template[]
  /** Called after an idea is scheduled so the calendar can reload. */
  onScheduled: () => void
}

type Mode = { type: 'add' } | { type: 'edit'; item: TankItem } | { type: 'schedule'; item: TankItem }

export function Tank({ myId, units, role, myUnit, templates, onScheduled }: Props) {
  const [items, setItems] = useState<TankItem[] | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  const [error, setError] = useState<string | null>(null)

  const viewable = useMemo(() => viewableUnits(units, role, myUnit), [units, role, myUnit])
  const editableIds = useMemo(
    () => new Set(editableUnits(units, role, myUnit).map((u) => u.id)),
    [units, role, myUnit],
  )
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])

  const reload = useCallback(async () => {
    try {
      setItems(await loadTank())
      setError(null)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const unitOf = (i: TankItem) => {
    const s = scopeOf(i)
    return s ? unitById.get(s.id) : undefined
  }
  const canManage = (i: TankItem) => {
    const s = scopeOf(i)
    return !!s && editableIds.has(s.id)
  }

  async function remove(i: TankItem) {
    if (!window.confirm(`Remove "${i.title}" from the tank?`)) return
    const { error } = await supabase.from('tank_items').delete().eq('id', i.id)
    if (error) setError(errorMessage(error))
    else await reload()
  }

  return (
    <section className="card">
      <div className="cal-head">
        <h2>Event tank</h2>
        {!mode && viewable.length > 0 && (
          <button type="button" onClick={() => setMode({ type: 'add' })}>
            Add idea
          </button>
        )}
      </div>
      <p className="muted">Ideas without a date yet. A leader can schedule one onto the calendar in a click.</p>
      {error && <p className="error">{error}</p>}

      {mode?.type === 'add' || mode?.type === 'edit' ? (
        <IdeaForm
          key={mode.type === 'edit' ? mode.item.id : 'new'}
          units={viewable}
          allUnits={units}
          templates={templates}
          item={mode.type === 'edit' ? mode.item : null}
          onCancel={() => setMode(null)}
          onSaved={async () => {
            setMode(null)
            await reload()
          }}
        />
      ) : items === null ? (
        <p>Loading…</p>
      ) : items.length === 0 ? (
        <p className="muted">The tank is empty.</p>
      ) : (
        <ul className="list">
          {items.map((i) => {
            const unit = unitOf(i)
            const scheduling = mode?.type === 'schedule' && mode.item.id === i.id
            return (
              <li key={i.id}>
                <span>
                  <span className={`chip ${unit?.kind ?? ''}`}>{unit?.name ?? 'Calendar'}</span>{' '}
                  <strong>{i.title}</strong>
                  {i.location && <span className="muted"> · {i.location}</span>}
                  {i.description && <p className="desc">{i.description}</p>}
                  <BringList text={i.bring_list} />
                  {scheduling && (
                    <ScheduleForm
                      item={i}
                      onCancel={() => setMode(null)}
                      onDone={async () => {
                        setMode(null)
                        await reload()
                        onScheduled()
                      }}
                    />
                  )}
                </span>
                {!scheduling && (
                  <span className="row">
                    {canManage(i) && (
                      <button type="button" onClick={() => setMode({ type: 'schedule', item: i })}>
                        Schedule
                      </button>
                    )}
                    {(canManage(i) || i.created_by === myId) && (
                      <>
                        <button type="button" className="secondary" onClick={() => setMode({ type: 'edit', item: i })}>
                          Edit
                        </button>
                        <button type="button" className="secondary" onClick={() => void remove(i)}>
                          Remove
                        </button>
                      </>
                    )}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function IdeaForm({
  units,
  allUnits,
  templates,
  item,
  onSaved,
  onCancel,
}: {
  units: Unit[]
  allUnits: Unit[]
  templates: Template[]
  item: TankItem | null
  onSaved: () => Promise<void>
  onCancel: () => void
}) {
  const [tankId, setTankId] = useState(item ? (item.group_id ?? item.ward_id ?? item.stake_id ?? '') : (units[0]?.id ?? ''))
  const [title, setTitle] = useState(item?.title ?? '')
  const [location, setLocation] = useState(item?.location ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [bringList, setBringList] = useState(item?.bring_list ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const fields = {
        title: title.trim(),
        location: location.trim(),
        description: description.trim(),
        bring_list: bringList.trim(),
      }
      if (item) {
        const { error } = await supabase.from('tank_items').update(fields).eq('id', item.id)
        if (error) throw error
      } else {
        const tank = units.find((u) => u.id === tankId)
        if (!tank) throw new Error('Pick a calendar for this idea.')
        const { error } = await supabase.from('tank_items').insert({
          ...fields,
          stake_id: tank.kind === 'stake' ? tank.id : null,
          ward_id: tank.kind === 'ward' ? tank.id : null,
          group_id: tank.kind === 'group' ? tank.id : null,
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
      <h3>{item ? 'Edit idea' : 'New idea'}</h3>
      {!item && (
        <TemplatePicker
          templates={templates}
          allUnits={allUnits}
          onPick={(t) => {
            if (t.title) setTitle(t.title)
            setLocation(t.location)
            setDescription(t.description)
            setBringList(t.bring_list)
          }}
        />
      )}
      <label>
        Tank
        <select value={tankId} onChange={(e) => setTankId(e.target.value)} disabled={!!item}>
          {item && !units.some((u) => u.id === tankId) && <option value={tankId}>This tank</option>}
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
        Location (optional)
        <input value={location} onChange={(e) => setLocation(e.target.value)} />
      </label>
      <label>
        Details (optional)
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
      </label>
      <label>
        What to bring (optional, one item per line)
        <textarea value={bringList} onChange={(e) => setBringList(e.target.value)} rows={3} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="submit" disabled={busy}>
          {item ? 'Save changes' : 'Add to tank'}
        </button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function ScheduleForm({
  item,
  onDone,
  onCancel,
}: {
  item: TankItem
  onDone: () => Promise<void>
  onCancel: () => void
}) {
  const [date, setDate] = useState(() => dayKey(new Date()))
  const [allDay, setAllDay] = useState(false)
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const startsAt = new Date(`${date}T${allDay ? '00:00' : startTime}`)
    const endsAt = !allDay && endTime ? new Date(`${date}T${endTime}`) : null
    if (endsAt && endsAt < startsAt) {
      setError('The end time must be after the start time.')
      return
    }
    setBusy(true)
    const { error } = await supabase.rpc('schedule_tank_item', {
      _id: item.id,
      _starts_at: startsAt.toISOString(),
      _ends_at: endsAt ? endsAt.toISOString() : null,
      _all_day: allDay,
    })
    if (error) {
      setError(errorMessage(error))
      setBusy(false)
      return
    }
    await onDone()
  }

  return (
    <form onSubmit={onSubmit} className="event-form schedule">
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
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="submit" disabled={busy}>
          Put on calendar
        </button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}
