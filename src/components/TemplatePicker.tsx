import type { Template } from '../lib/templates'
import { scopeOf } from '../lib/data'
import type { Unit } from '../lib/types'

interface Props {
  templates: Template[]
  allUnits: Unit[]
  onPick: (t: Template) => void
}

/** "Start from template" dropdown. It fills the form; the person can still edit before saving. */
export function TemplatePicker({ templates, allUnits, onPick }: Props) {
  if (templates.length === 0) return null
  const unitName = (t: Template) => {
    const s = scopeOf(t)
    return allUnits.find((u) => u.id === s?.id)?.name
  }
  return (
    <label>
      Start from a template
      <select
        value=""
        onChange={(e) => {
          const t = templates.find((x) => x.id === e.target.value)
          if (t) onPick(t)
        }}
      >
        <option value="">Choose a template…</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
            {unitName(t) ? ` (${unitName(t)})` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
