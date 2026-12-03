import { useCallback, useEffect, useState } from 'react'
import { errorMessage, loadPendingRequests, scopeOf, type PendingRequest } from '../lib/data'
import { supabase } from '../lib/supabase'
import type { Unit } from '../lib/types'

interface Props {
  myId: string
  units: Unit[]
}

/** Open join requests the caller may approve or deny (leaders and admins). */
export function JoinRequests({ myId, units }: Props) {
  const [requests, setRequests] = useState<PendingRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setRequests(await loadPendingRequests(myId))
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [myId])

  useEffect(() => {
    void load()
  }, [load])

  async function decide(id: string, fn: 'approve_join_request' | 'deny_join_request') {
    setBusyId(id)
    setError(null)
    const { error } = await supabase.rpc(fn, { _id: id })
    if (error) setError(errorMessage(error))
    setBusyId(null)
    await load()
  }

  const unitName = (r: PendingRequest) => {
    const scope = scopeOf(r)
    const unit = scope && units.find((u) => u.id === scope.id)
    return unit ? `${unit.kind} ${unit.name}` : 'a unit'
  }

  return (
    <section className="card">
      <h2>Join requests</h2>
      {error && <p className="error">{error}</p>}
      {requests === null ? (
        <p>Loading…</p>
      ) : requests.length === 0 ? (
        <p className="muted">No pending requests.</p>
      ) : (
        <ul className="list">
          {requests.map((r) => (
            <li key={r.id}>
              <span>
                <strong>{r.displayName}</strong> wants to join {unitName(r)}
              </span>
              <span className="row">
                <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, 'approve_join_request')}>
                  Approve
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busyId === r.id}
                  onClick={() => decide(r.id, 'deny_join_request')}
                >
                  Deny
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
