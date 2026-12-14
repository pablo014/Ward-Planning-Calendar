import { useState } from 'react'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'
import { roleAtLeast, type Role, type Unit } from '../lib/types'
import { Modal } from './Modal'
import { NameForm } from './NameForm'

interface Props {
  units: Unit[]
  role: Role
  onChanged: () => Promise<void>
}

type Adding = { kind: 'stake' } | { kind: 'ward'; stake: Unit } | { kind: 'group'; ward: Unit }

/** The stake > ward > group tree the caller can see. Admins can add stakes, wards, and groups. */
export function Units({ units, role, onChanged }: Props) {
  const [adding, setAdding] = useState<Adding | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isAdmin = roleAtLeast(role, 'admin')
  const showCodes = roleAtLeast(role, 'leader')
  const stakes = units.filter((u) => u.kind === 'stake')
  const wardsOf = (stakeId: string) => units.filter((u) => u.kind === 'ward' && u.parentId === stakeId)
  const groupsOf = (wardId: string) => units.filter((u) => u.kind === 'group' && u.parentId === wardId)

  async function create(name: string) {
    if (!adding) return
    setBusy(true)
    setError(null)
    const { error } =
      adding.kind === 'stake'
        ? await supabase.rpc('create_stake', { _name: name })
        : adding.kind === 'ward'
          ? await supabase.from('wards').insert({ stake_id: adding.stake.id, name })
          : await supabase.from('groups').insert({ ward_id: adding.ward.id, name })
    setBusy(false)
    if (error) {
      setError(errorMessage(error))
      return
    }
    setAdding(null)
    await onChanged()
  }

  const close = () => {
    setAdding(null)
    setError(null)
  }

  const code = (u: Unit) => showCodes && <code title="Join code">{u.join_code}</code>

  const modal =
    adding &&
    (adding.kind === 'stake'
      ? { title: 'New stake', label: 'Stake name', submit: 'Add stake' }
      : adding.kind === 'ward'
        ? { title: `New ward in ${adding.stake.name}`, label: 'Ward name', submit: 'Add ward' }
        : { title: `New group in ${adding.ward.name}`, label: 'Group name', submit: 'Add group' })

  return (
    <section className="card">
      <div className="cal-head">
        <h2>Units</h2>
        {isAdmin && (
          <button type="button" onClick={() => setAdding({ kind: 'stake' })}>
            Add stake
          </button>
        )}
      </div>
      {!adding && error && <p className="error">{error}</p>}
      {stakes.map((stake) => (
        <div key={stake.id}>
          <p className="unit-row">
            <span>
              <strong>Stake: {stake.name}</strong> {code(stake)}
            </span>
            {isAdmin && (
              <button type="button" className="secondary" onClick={() => setAdding({ kind: 'ward', stake })}>
                Add ward
              </button>
            )}
          </p>
          <ul className="tree">
            {wardsOf(stake.id).map((ward) => (
              <li key={ward.id}>
                <p className="unit-row">
                  <span>
                    Ward: {ward.name} {code(ward)}
                  </span>
                  {isAdmin && (
                    <button type="button" className="secondary" onClick={() => setAdding({ kind: 'group', ward })}>
                      Add group
                    </button>
                  )}
                </p>
                <ul className="tree">
                  {groupsOf(ward.id).map((group) => (
                    <li key={group.id}>
                      Group: {group.name} {code(group)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {stakes.length === 0 && <p className="muted">No stakes yet.</p>}

      {adding && modal && (
        <Modal title={modal.title} onClose={close}>
          <NameForm
            label={modal.label}
            submitLabel={modal.submit}
            busy={busy}
            error={error}
            onSubmit={(name) => void create(name)}
            onCancel={close}
          />
        </Modal>
      )}
    </section>
  )
}
