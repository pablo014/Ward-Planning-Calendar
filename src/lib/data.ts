import { supabase } from './supabase'
import type { JoinRequest, Profile, ScopeKind, Unit } from './types'

const TABLE = { stake: 'stakes', ward: 'wards', group: 'groups' } as const

interface ScopeIds {
  stake_id: string | null
  ward_id: string | null
  group_id: string | null
}

export function scopeOf(s: ScopeIds): { kind: ScopeKind; id: string } | null {
  if (s.group_id) return { kind: 'group', id: s.group_id }
  if (s.ward_id) return { kind: 'ward', id: s.ward_id }
  if (s.stake_id) return { kind: 'stake', id: s.stake_id }
  return null
}

export interface UserData {
  loadedFor: string | null
  profile: Profile | null
  /** The one unit this person belongs to, if any. */
  unit: Unit | null
  /** Their open join request, if any. */
  pendingRequestId: string | null
  error: string | null
}

export const EMPTY_USER_DATA: UserData = {
  loadedFor: null,
  profile: null,
  unit: null,
  pendingRequestId: null,
  error: null,
}

export async function loadUserData(userId: string): Promise<UserData> {
  const [profileRes, membershipRes, requestRes] = await Promise.all([
    supabase.from('profiles').select('id, display_name, role').eq('id', userId).single(),
    supabase
      .from('memberships')
      .select('stake_id, ward_id, group_id')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('join_requests')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .maybeSingle(),
  ])

  if (profileRes.error) throw profileRes.error
  if (membershipRes.error) throw membershipRes.error
  if (requestRes.error) throw requestRes.error

  // Someone invited by email who just signed in: put them in the unit they were invited to.
  if (!membershipRes.data && !requestRes.data) {
    const { data: claimed, error: claimError } = await supabase.rpc('claim_invitations')
    if (claimError) throw claimError
    if (claimed) return loadUserData(userId)
  }

  const scope = membershipRes.data ? scopeOf(membershipRes.data) : null
  let unit: Unit | null = null
  if (scope) {
    const { data, error } = await supabase
      .from(TABLE[scope.kind])
      .select('*')
      .eq('id', scope.id)
      .maybeSingle()
    if (error) throw error
    if (data) unit = toUnit(scope.kind, data)
  }

  return {
    loadedFor: userId,
    profile: profileRes.data as Profile,
    unit,
    pendingRequestId: requestRes.data?.id ?? null,
    error: null,
  }
}

interface UnitRow {
  id: string
  name: string
  join_code: string
  stake_id?: string
  ward_id?: string
}

function toUnit(kind: ScopeKind, row: UnitRow): Unit {
  return {
    kind,
    id: row.id,
    name: row.name,
    join_code: row.join_code,
    parentId: (kind === 'ward' ? row.stake_id : kind === 'group' ? row.ward_id : null) ?? null,
  }
}

/** Every stake, ward, and group the caller is allowed to see (row-level security applies). */
export async function loadAllUnits(): Promise<Unit[]> {
  const [stakes, wards, groups] = await Promise.all([
    supabase.from('stakes').select('*'),
    supabase.from('wards').select('*'),
    supabase.from('groups').select('*'),
  ])
  for (const r of [stakes, wards, groups]) if (r.error) throw r.error
  return [
    ...(stakes.data ?? []).map((r) => toUnit('stake', r)),
    ...(wards.data ?? []).map((r) => toUnit('ward', r)),
    ...(groups.data ?? []).map((r) => toUnit('group', r)),
  ]
}

export interface PendingRequest extends JoinRequest {
  displayName: string
}

/** Open requests from other people that the caller may decide. */
export async function loadPendingRequests(myId: string): Promise<PendingRequest[]> {
  const { data, error } = await supabase
    .from('join_requests')
    .select('id, user_id, stake_id, ward_id, group_id, created_at')
    .eq('status', 'pending')
    .neq('user_id', myId)
    .order('created_at')
  if (error) throw error
  const requests = (data ?? []) as JoinRequest[]
  if (requests.length === 0) return []

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', requests.map((r) => r.user_id))
  if (profileError) throw profileError
  const names = new Map((profiles ?? []).map((p) => [p.id as string, p.display_name as string]))

  return requests.map((r) => ({ ...r, displayName: names.get(r.user_id) || 'Unnamed person' }))
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return 'Something went wrong'
}
