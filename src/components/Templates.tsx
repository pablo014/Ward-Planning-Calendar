import { useMemo, useState } from 'react'
import { errorMessage, scopeOf } from '../lib/data'
import { editableUnits } from '../lib/events'
import { supabase } from '../lib/supabase'
import { hhmm, type Template } from '../lib/templates'
import type { Role, Unit } from '../lib/types'
import { BringList } from './BringList'
import { Modal } from './Modal'
import { TemplateForm } from './TemplateForm'

interface Props {
  templates: Template[]
  units: Unit[]
  role: Role
  myUnit: Unit | null
  onChanged: () => Promise<void>
}

/** Leaders and admins manage the templates for their units. */
export function Templates({ templates, units, role, myUnit, onChanged }: Props) {
  const [mode, setMode] = useState<{ template: Template | null } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const editable = useMemo(() => editableUnits(units, role, myUnit), [units, role, myUnit])
  const editableIds = useMemo(() => new Set(editable.map((u) => u.id)), [editable])
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])

  async function remove(t: Template) {
    if (!window.confirm(`Delete the "${t.name}" template?`)) return
    const { error } = await supabase.from('templates').delete().eq('id', t.id)
    if (error) setError(errorMessage(error))
    else await onChanged()
  }

  return (
    <section className="card">
      <div className="cal-head">
        <h2>Templates</h2>
        {editable.length > 0 && (
          <button type="button" onClick={() => setMode({ template: null })}>
            Add template
          </button>
        )}
      </div>
      <p className="muted">
        Reusable details for events that repeat in spirit, like a campout. Pick one when adding an event or idea.
      </p>
      {error && <p className="error">{error}</p>}

      {templates.length === 0 ? (
        <p className="muted">No templates yet.</p>
      ) : (
        <ul className="list">
          {templates.map((t) => {
            const s = scopeOf(t)
            const unit = s && unitById.get(s.id)
            return (
              <li key={t.id}>
                <span>
                  {unit && <span className={`chip ${unit.kind}`}>{unit.name}</span>} <strong>{t.name}</strong>
                  <br />
                  <span className="muted">
                    {[
                      t.title,
                      t.all_day ? 'All day' : [hhmm(t.start_time), hhmm(t.end_time)].filter(Boolean).join(' – '),
                      t.location,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <BringList text={t.bring_list} />
                </span>
                {s && editableIds.has(s.id) && (
                  <span className="row">
                    <button type="button" className="secondary" onClick={() => setMode({ template: t })}>
                      Edit
                    </button>
                    <button type="button" className="secondary" onClick={() => void remove(t)}>
                      Delete
                    </button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {mode && (
        <Modal title={mode.template ? 'Edit template' : 'New template'} onClose={() => setMode(null)}>
          <TemplateForm
            units={editable}
            template={mode.template}
            onCancel={() => setMode(null)}
            onSaved={async () => {
              setMode(null)
              await onChanged()
            }}
          />
        </Modal>
      )}
    </section>
  )
}
