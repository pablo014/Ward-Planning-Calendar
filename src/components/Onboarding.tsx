import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'

/** Shown to people who don't belong to a stake, ward, or group yet. */
export function Onboarding() {
  const { pendingRequestId, refresh, signOut, profile } = useAuth()
  const [code, setCode] = useState('')
  const [stakeName, setStakeName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
        <h2>Join your stake, ward, or group</h2>
        <p>Ask a leader for the join code for your unit.</p>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void run(() => supabase.rpc('request_to_join', { _code: code }))
          }}
        >
          <label>
            Join code
            <input value={code} onChange={(e) => setCode(e.target.value)} required />
          </label>
          <button type="submit" disabled={busy}>
            Request to join
          </button>
        </form>

        <hr />

        <h2>Starting from scratch?</h2>
        <p>Create a new stake. You'll become its admin and can add wards and groups.</p>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void run(() => supabase.rpc('create_stake', { _name: stakeName }))
          }}
        >
          <label>
            Stake name
            <input value={stakeName} onChange={(e) => setStakeName(e.target.value)} required />
          </label>
          <button type="submit" className="secondary" disabled={busy}>
            Create stake
          </button>
        </form>
        {error && <p className="error">{error}</p>}
      </main>
    </>
  )
}
