import { supabase } from './supabase'

export interface Template {
  id: string
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
  name: string
  title: string
  description: string
  location: string
  bring_list: string
  all_day: boolean
  start_time: string | null
  end_time: string | null
}

export async function loadTemplates(): Promise<Template[]> {
  const { data, error } = await supabase
    .from('templates')
    .select(
      'id, stake_id, ward_id, group_id, name, title, description, location, bring_list, all_day, start_time, end_time',
    )
    .order('name')
  if (error) throw error
  return (data ?? []) as Template[]
}

/** Postgres returns times as HH:MM:SS; inputs want HH:MM. */
export function hhmm(t: string | null): string {
  return t ? t.slice(0, 5) : ''
}
