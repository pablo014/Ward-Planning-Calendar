import { useState, type FormEvent } from 'react'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'
import { roleAtLeast, type Role, type Unit } from '../lib/types'

interface Props {
  units: Unit[]
  role: Role
  onChanged: () => Promise<void>
}

/** The stake > ward > group tree the caller can see. Admins can add wards and groups. */
export function Units({ units, role, onChanged }: Props) {
  const [stakeName, setStakeName] = useState('')
  const [wardNames, setWardNames] = useState<Record<string, string>>({})
  const [groupNames, setGroupNames] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isAdmin = roleAtLeast(role, 'admin')
  const showCodes = roleAtLeast(role, 'leader')
  const stakes = units.filter((u) => u.kind === 'stake')
  const wardsOf = (stakeId: string) => units.filter((u) => u.kind === 'ward' && u.parentId === stakeId)
  const groupsOf = (wardId: string) => units.filter((u) => u.kind === 'group' && u.parentId === wardId)

  async function add(insert: () => PromiseLike<{ error: unknown }>) {
    setBusy(true)
    setError(null)
    const { error } = await insert()
    if (error) setError(errorMessage(error))
    else await onChanged()
    setBusy(false)
  }

  const code = (u: Unit) => showCodes && <code title="Join code">{u.join_code}</code>

  return (
    <section className="card">
      <h2>Units</h2>
      {error && <p className="error">{error}</p>}
      {stakes.map((stake) => (
        <div key={stake.id}>
          <p>
            <strong>Stake: {stake.name}</strong> {code(stake)}
          </p>
          <ul className="tree">
            {wardsOf(stake.id).map((ward) => (
              <li key={ward.id}>
                <p>
                  Ward: {ward.name} {code(ward)}
                </p>
                <ul className="tree">
                  {groupsOf(ward.id).map((group) => (
                    <li key={group.id}>
                      Group: {group.name} {code(group)}
                    </li>
                  ))}
                </ul>
                {isAdmin && (
                  <form
                    className="inline"
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault()
                      const name = (groupNames[ward.id] ?? '').trim()
                      if (!name) return
                      void add(() => supabase.from('groups').insert({ ward_id: ward.id, name })).then(() =>
                        setGroupNames((g) => ({ ...g, [ward.id]: '' })),
                      )
                    }}
                  >
                    <input
                      placeholder="New group name"
                      value={groupNames[ward.id] ?? ''}
                      onChange={(e) => setGroupNames((g) => ({ ...g, [ward.id]: e.target.value }))}
                    />
                    <button type="submit" className="secondary" disabled={busy}>
                      Add group
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {isAdmin && (
            <form
              className="inline"
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                const name = (wardNames[stake.id] ?? '').trim()
                if (!name) return
                void add(() => supabase.from('wards').insert({ stake_id: stake.id, name })).then(() =>
                  setWardNames((w) => ({ ...w, [stake.id]: '' })),
                )
              }}
            >
              <input
                placeholder="New ward name"
                value={wardNames[stake.id] ?? ''}
                onChange={(e) => setWardNames((w) => ({ ...w, [stake.id]: e.target.value }))}
              />
              <button type="submit" className="secondary" disabled={busy}>
                Add ward
              </button>
            </form>
          )}
        </div>
      ))}
      {stakes.length === 0 && <p className="muted">No stakes yet.</p>}
      {isAdmin && (
        <form
          className="inline"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            const name = stakeName.trim()
            if (!name) return
            void add(() => supabase.rpc('create_stake', { _name: name })).then(() => setStakeName(''))
          }}
        >
          <input placeholder="New stake name" value={stakeName} onChange={(e) => setStakeName(e.target.value)} />
          <button type="submit" className="secondary" disabled={busy}>
            Add stake
          </button>
        </form>
      )}
    </section>
  )
}
