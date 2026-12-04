import { useCallback, useEffect, useState } from 'react'
import { errorMessage, scopeOf } from '../lib/data'
import { supabase } from '../lib/supabase'
import type { Profile, Role, Unit } from '../lib/types'

interface Props {
  myId: string
  units: Unit[]
}

interface MembershipRow {
  user_id: string
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
}

const ROLES: Role[] = ['user', 'leader', 'admin']

/** Admin-only: everyone with an account, where they belong, and their global role. */
export function Members({ myId, units }: Props) {
  const [people, setPeople] = useState<Profile[] | null>(null)
  const [memberships, setMemberships] = useState<Map<string, MembershipRow>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    const [profiles, members] = await Promise.all([
      supabase.from('profiles').select('id, display_name, role').order('display_name'),
      supabase.from('memberships').select('user_id, stake_id, ward_id, group_id'),
    ])
    if (profiles.error) throw profiles.error
    if (members.error) throw members.error
    setPeople(profiles.data as Profile[])
    setMemberships(new Map((members.data as MembershipRow[]).map((m) => [m.user_id, m])))
  }, [])

  useEffect(() => {
    load().catch((e) => setError(errorMessage(e)))
  }, [load])

  async function changeRole(id: string, role: Role) {
    setBusyId(id)
    setError(null)
    const { error } = await supabase.rpc('set_user_role', { _uid: id, _role: role })
    if (error) setError(errorMessage(error))
    try {
      await load()
    } catch (e) {
      setError(errorMessage(e))
    }
    setBusyId(null)
  }

  const unitLabel = (userId: string) => {
    const m = memberships.get(userId)
    const scope = m && scopeOf(m)
    const unit = scope && units.find((u) => u.id === scope.id)
    return unit ? `${unit.kind}: ${unit.name}` : 'No unit'
  }

  const needle = search.trim().toLowerCase()
  const shown = (people ?? []).filter((p) => !needle || p.display_name.toLowerCase().includes(needle))

  return (
    <section className="card">
      <h2>Members</h2>
      <label>
        Search
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type a name" />
      </label>
      {error && <p className="error">{error}</p>}
      {people === null ? (
        <p>Loading…</p>
      ) : shown.length === 0 ? (
        <p className="muted">No matches.</p>
      ) : (
        <ul className="list">
          {shown.map((p) => (
            <li key={p.id}>
              <span>
                <strong>{p.display_name || 'Unnamed person'}</strong>
                {p.id === myId && ' (you)'}
                <br />
                <span className="muted">{unitLabel(p.id)}</span>
              </span>
              <select
                value={p.role}
                disabled={p.id === myId || busyId === p.id}
                onChange={(e) => void changeRole(p.id, e.target.value as Role)}
                aria-label={`Role for ${p.display_name || 'this person'}`}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
