import { supabase } from './supabase'

export interface TankItem {
  id: string
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
  title: string
  description: string
  location: string
  bring_list: string
  created_by: string | null
}

export async function loadTank(): Promise<TankItem[]> {
  const { data, error } = await supabase
    .from('tank_items')
    .select('id, stake_id, ward_id, group_id, title, description, location, bring_list, created_by')
    .order('created_at')
  if (error) throw error
  return (data ?? []) as TankItem[]
}
