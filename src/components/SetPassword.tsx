import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../lib/data'
import { supabase } from '../lib/supabase'

/** Shown after following an invite link: choose a name and password. */
export function SetPassword({ onDone }: { onDone: () => void }) {
  const { session, refresh } = useAuth()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password, data: { display_name: name.trim() } })
      if (error) throw error
      if (session && name.trim()) {
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ display_name: name.trim() })
          .eq('id', session.user.id)
        if (profileError) throw profileError
      }
      await refresh()
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <main className="card narrow">
      <h1>Welcome</h1>
      <p>Choose your name and a password to finish setting up your account.</p>
      <form onSubmit={onSubmit}>
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <label>
          Confirm password
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>
          Save and continue
        </button>
      </form>
    </main>
  )
}
