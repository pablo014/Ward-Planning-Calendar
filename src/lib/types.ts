export type Role = 'user' | 'leader' | 'admin'
export type ScopeKind = 'stake' | 'ward' | 'group'

export interface Profile {
  id: string
  display_name: string
  role: Role
}

/** A stake, ward, or group. join_code is only shown to leaders and admins. */
export interface Unit {
  kind: ScopeKind
  id: string
  name: string
  join_code: string
  parentId: string | null
}

export interface JoinRequest {
  id: string
  user_id: string
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
  created_at: string
}

const RANK: Record<Role, number> = { user: 1, leader: 2, admin: 3 }

export function roleAtLeast(role: Role | undefined, min: Role): boolean {
  return role !== undefined && RANK[role] >= RANK[min]
}
