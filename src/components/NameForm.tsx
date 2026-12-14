import { useState, type FormEvent } from 'react'

interface Props {
  label: string
  submitLabel: string
  busy: boolean
  error: string | null
  onSubmit: (name: string) => void
  onCancel: () => void
}

/** A single-field form for naming a new stake, ward, or group. */
export function NameForm({ label, submitLabel, busy, error, onSubmit, onCancel }: Props) {
  const [name, setName] = useState('')
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        const trimmed = name.trim()
        if (trimmed) onSubmit(trimmed)
      }}
    >
      <label>
        {label}
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="submit" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}
