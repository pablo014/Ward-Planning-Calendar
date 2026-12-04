-- Events. Each event lives on exactly one unit's calendar (stake, ward, or group).
--
-- Who can SEE an event:
--   * admins: all
--   * everyone: events on their own unit and on the units above it
--     (a group member sees their group, ward, and stake calendars)
--   * leaders: also events on every unit below their own
-- Who can CREATE / EDIT / DELETE: leaders on their own unit and below, and admins anywhere.

create function public.my_group_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.group_id from public.memberships m where m.user_id = auth.uid()
$$;

create function public.can_view_unit(_stake uuid, _ward uuid, _group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.role_at_least('admin')
    or (_stake is not null and _stake = public.my_stake_id())
    or (_ward is not null and _ward = public.my_ward_id())
    or (_group is not null and _group = public.my_group_id())
    or (public.role_at_least('leader') and public.my_reach_at_scope(_stake, _ward, _group))
$$;

create function public.can_edit_unit(_stake uuid, _ward uuid, _group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.role_at_least('leader') and public.my_reach_at_scope(_stake, _ward, _group)
$$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid references public.stakes (id) on delete cascade,
  ward_id uuid references public.wards (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  location text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint events_exactly_one_calendar
    check (num_nonnulls(stake_id, ward_id, group_id) = 1),
  constraint events_end_after_start
    check (ends_at is null or ends_at >= starts_at)
);

create index events_starts_at_idx on public.events (starts_at);
create index events_stake_id_idx on public.events (stake_id);
create index events_ward_id_idx on public.events (ward_id);
create index events_group_id_idx on public.events (group_id);

alter table public.events enable row level security;

create policy events_select on public.events for select to authenticated
  using (public.can_view_unit(stake_id, ward_id, group_id));
create policy events_insert on public.events for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_edit_unit(stake_id, ward_id, group_id)
  );
create policy events_update on public.events for update to authenticated
  using (public.can_edit_unit(stake_id, ward_id, group_id))
  with check (public.can_edit_unit(stake_id, ward_id, group_id));
create policy events_delete on public.events for delete to authenticated
  using (public.can_edit_unit(stake_id, ward_id, group_id));

revoke all on public.events from anon, authenticated;
grant select, insert, delete on public.events to authenticated;
-- The calendar an event belongs to can't be changed after creation.
grant update (title, description, location, starts_at, ends_at, all_day)
  on public.events to authenticated;

revoke execute on function
  public.my_group_id(),
  public.can_view_unit(uuid, uuid, uuid),
  public.can_edit_unit(uuid, uuid, uuid)
from public, anon;
grant execute on function
  public.my_group_id(),
  public.can_view_unit(uuid, uuid, uuid),
  public.can_edit_unit(uuid, uuid, uuid)
to authenticated;
