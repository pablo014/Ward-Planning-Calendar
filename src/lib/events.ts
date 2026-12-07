import { scopeOf } from './data'
import { supabase } from './supabase'
import type { ScopeKind, Unit } from './types'

export interface CalendarEvent {
  id: string
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
  title: string
  description: string
  location: string
  bring_list: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
}

export async function loadEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from('events')
    .select('id, stake_id, ward_id, group_id, title, description, location, bring_list, starts_at, ends_at, all_day')
    .gte('starts_at', from.toISOString())
    .lt('starts_at', to.toISOString())
    .order('starts_at')
  if (error) throw error
  return (data ?? []) as CalendarEvent[]
}

export function calendarOf(e: CalendarEvent): { kind: ScopeKind; id: string } | null {
  return scopeOf(e)
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** Local-time YYYY-MM-DD, used to bucket events by day and to fill date inputs. */
export function dayKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export function timeKey(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** Units the person may add or edit events on: admins any; leaders their own unit and below. */
export function editableUnits(units: Unit[], role: string, myUnit: Unit | null): Unit[] {
  if (role === 'admin') return units
  if (role !== 'leader' || !myUnit) return []
  const byId = new Map(units.map((u) => [u.id, u]))
  return units.filter((u) => {
    let cur: Unit | undefined = u
    while (cur) {
      if (cur.id === myUnit.id) return true
      cur = cur.parentId ? byId.get(cur.parentId) : undefined
    }
    return false
  })
}

/** Units whose calendar and tank the person can see: their own unit and above, plus anything they can edit. */
export function viewableUnits(units: Unit[], role: string, myUnit: Unit | null): Unit[] {
  if (role === 'admin') return units
  if (!myUnit) return []
  const byId = new Map(units.map((u) => [u.id, u]))
  const ids = new Set<string>()
  let cur: Unit | undefined = myUnit
  while (cur) {
    ids.add(cur.id)
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  for (const u of editableUnits(units, role, myUnit)) ids.add(u.id)
  return units.filter((u) => ids.has(u.id))
}
