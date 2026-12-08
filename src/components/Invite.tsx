import { FunctionsHttpError } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { errorMessage, scopeOf } from '../lib/data'
import { editableUnits } from '../lib/events'
import { supabase } from '../lib/supabase'
import type { Role, Unit } from '../lib/types'

interface Props {
  units: Unit[]
  role: Role
  myUnit: Unit | null
}

interface InvitationRow {
  id: string
  email: string
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
  status: 'pending' | 'accepted'
  created_at: string
}

/** Leaders and admins invite people by email into a unit they can reach. */
export function Invite({ units, role, myUnit }: Props) {
  const targets = useMemo(() => editableUnits(units, role, myUnit), [units, role, myUnit])
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])

  const [email, setEmail] = useState('')
  const [unitId, setUnitId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [rows, setRows] = useState<InvitationRow[] | null>(null)

  const chosen = unitId || targets[0]?.id || ''

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('invitations')
      .select('id, email, stake_id, ward_id, group_id, status, created_at')
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) setError(errorMessage(error))
    else setRows(data as InvitationRow[])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const unit = unitById.get(chosen)
    if (!unit) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const { data, error } = await supabase.functions.invoke('invite-user', {
        body: { email, kind: unit.kind, id: unit.id },
      })
      if (error) {
        let message = error.message
        if (error instanceof FunctionsHttpError) {
          try {
            message = (await error.context.json()).error ?? message
          } catch {
            // keep the generic message
          }
        }
        throw new Error(message)
      }
      setNotice(
        data.status === 'added'
          ? `${data.email} already has an account, so they were added to ${unit.name}.`
          : `Invitation sent to ${data.email}.`,
      )
      setEmail('')
      await load()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function cancel(id: string) {
    const { error } = await supabase.from('invitations').delete().eq('id', id)
    if (error) setError(errorMessage(error))
    else await load()
  }

  const unitLabel = (r: InvitationRow) => {
    const s = scopeOf(r)
    const u = s && unitById.get(s.id)
    return u ? `${u.kind}: ${u.name}` : 'a unit'
  }

  return (
    <section className="card">
      <h2>Invite by email</h2>
      <p className="muted">
        They get an email with a link to create an account and are added to the unit automatically. If they already
        have an account, they're added right away.
      </p>
      <form onSubmit={onSubmit}>
        <label>
          Email address
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
        </label>
        <label>
          Add them to
          <select value={chosen} onChange={(e) => setUnitId(e.target.value)}>
            {targets.map((u) => (
              <option key={u.id} value={u.id}>
                {u.kind}: {u.name}
              </option>
            ))}
          </select>
        </label>
        {error && <p className="error">{error}</p>}
        {notice && <p className="notice">{notice}</p>}
        <button type="submit" disabled={busy || !chosen}>
          Send invitation
        </button>
      </form>

      <h3 className="spaced">Invitations</h3>
      {rows === null ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <p className="muted">No invitations yet.</p>
      ) : (
        <ul className="list">
          {rows.map((r) => (
            <li key={r.id}>
              <span>
                <strong>{r.email}</strong>
                <br />
                <span className="muted">
                  {unitLabel(r)} · {r.status === 'pending' ? 'Waiting' : 'Joined'} ·{' '}
                  {new Date(r.created_at).toLocaleDateString()}
                </span>
              </span>
              {r.status === 'pending' && (
                <button type="button" className="secondary" onClick={() => void cancel(r.id)}>
                  Cancel
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
