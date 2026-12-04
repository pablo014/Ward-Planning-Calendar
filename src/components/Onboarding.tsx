import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'
import type { ScopeKind } from '../lib/types'

interface JoinTarget {
  kind: ScopeKind
  id: string
  name: string
  context: string | null
}

/** Shown to people who don't belong to a stake, ward, or group yet. */
export function Onboarding() {
  const { pendingRequestId, refresh, signOut, profile } = useAuth()
  const [code, setCode] = useState('')
  const [targets, setTargets] = useState<JoinTarget[] | null>(null)
  const [target, setTarget] = useState<JoinTarget | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (pendingRequestId) return
    supabase.rpc('list_join_targets').then(({ data, error }) => {
      if (error) setError(errorMessage(error))
      setTargets((data ?? []) as JoinTarget[])
    })
  }, [pendingRequestId])

  const needle = search.trim().toLowerCase()
  const order = { stake: 0, ward: 1, group: 2 }
  const visible = (targets ?? [])
    .filter((t) => !needle || t.name.toLowerCase().includes(needle) || t.context?.toLowerCase().includes(needle))
    .sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name))

  async function run(action: () => PromiseLike<{ error: unknown }>) {
    setBusy(true)
    setError(null)
    try {
      const { error } = await action()
      if (error) throw error
      await refresh()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const header = (
    <header className="topbar">
      <strong>Ward Planning Calendar</strong>
      <span>
        {profile?.display_name}{' '}
        <button type="button" className="link" onClick={signOut}>
          Sign out
        </button>
      </span>
    </header>
  )

  if (pendingRequestId) {
    return (
      <>
        {header}
        <main className="card narrow">
          <h2>Request sent</h2>
          <p>A leader or admin needs to approve your request. You'll get access once they do.</p>
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button type="button" onClick={() => void refresh()} disabled={busy}>
              Check again
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() =>
                run(() => supabase.from('join_requests').delete().eq('id', pendingRequestId))
              }
            >
              Cancel request
            </button>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      {header}
      <main className="card narrow">
        {target ? (
          <>
            <h2>
              Join {target.kind} {target.name}
            </h2>
            <p>Enter the join code a leader gave you for this {target.kind}.</p>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                void run(() =>
                  supabase.rpc('request_to_join_unit', {
                    _kind: target.kind,
                    _id: target.id,
                    _code: code,
                  }),
                )
              }}
            >
              <label>
                Join code
                <input value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
              </label>
              {error && <p className="error">{error}</p>}
              <div className="row">
                <button type="submit" disabled={busy}>
                  Request to join
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setTarget(null)
                    setCode('')
                    setError(null)
                  }}
                >
                  Back
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h2>Join your stake, ward, or group</h2>
            <p>Pick your unit, then enter its join code. A leader or admin can give you the code.</p>
            <label>
              Search
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type a name" />
            </label>
            {targets === null ? (
              <p className="muted">Loading…</p>
            ) : visible.length === 0 ? (
              <p className="muted">
                {targets.length === 0 ? 'No stakes, wards, or groups have been set up yet.' : 'No matches.'}
              </p>
            ) : (
              <ul className="list picker">
                {visible.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="secondary pick"
                      onClick={() => {
                        setTarget(t)
                        setError(null)
                      }}
                    >
                      <span>
                        <span className="badge">{t.kind}</span> {t.name}
                      </span>
                      {t.context && <span className="muted">{t.context}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="error">{error}</p>}
          </>
        )}
      </main>
    </>
  )
}
