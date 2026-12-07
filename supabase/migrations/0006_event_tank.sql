-- Event tank: undated event ideas for a unit, ready to be scheduled onto the calendar.
--
-- Each idea belongs to one unit's tank (stake, ward, or group).
-- SEE: anyone who can see that unit's calendar (can_view_unit).
-- ADD: anyone who can see the tank.
-- EDIT / DELETE: the person who added it, and leaders/admins in reach of the unit.
-- SCHEDULE: leaders/admins in reach (same people who can edit events). Scheduling turns
--   the idea into a real event and removes it from the tank.

create table public.tank_items (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid references public.stakes (id) on delete cascade,
  ward_id uuid references public.wards (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  location text not null default '',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint tank_items_exactly_one_tank
    check (num_nonnulls(stake_id, ward_id, group_id) = 1)
);

create index tank_items_stake_id_idx on public.tank_items (stake_id);
create index tank_items_ward_id_idx on public.tank_items (ward_id);
create index tank_items_group_id_idx on public.tank_items (group_id);

alter table public.tank_items enable row level security;

create policy tank_items_select on public.tank_items for select to authenticated
  using (public.can_view_unit(stake_id, ward_id, group_id));
create policy tank_items_insert on public.tank_items for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_view_unit(stake_id, ward_id, group_id)
  );
create policy tank_items_update on public.tank_items for update to authenticated
  using (
    (created_by = auth.uid() and public.can_view_unit(stake_id, ward_id, group_id))
    or public.can_edit_unit(stake_id, ward_id, group_id)
  )
  with check (
    (created_by = auth.uid() and public.can_view_unit(stake_id, ward_id, group_id))
    or public.can_edit_unit(stake_id, ward_id, group_id)
  );
create policy tank_items_delete on public.tank_items for delete to authenticated
  using (
    (created_by = auth.uid() and public.can_view_unit(stake_id, ward_id, group_id))
    or public.can_edit_unit(stake_id, ward_id, group_id)
  );

revoke all on public.tank_items from anon, authenticated;
grant select, insert, delete on public.tank_items to authenticated;
-- The tank an idea belongs to can't be changed after it is added.
grant update (title, description, location) on public.tank_items to authenticated;

-- Turn a tank idea into a real event, atomically (create the event, drop the idea).
create function public.schedule_tank_item(
  _id uuid,
  _starts_at timestamptz,
  _ends_at timestamptz,
  _all_day boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tank_items;
  _event_id uuid;
begin
  select * into t from public.tank_items where id = _id for update;
  if not found then
    raise exception 'That idea no longer exists';
  end if;
  if not public.can_edit_unit(t.stake_id, t.ward_id, t.group_id) then
    raise exception 'Not allowed';
  end if;

  insert into public.events
    (stake_id, ward_id, group_id, title, description, location,
     starts_at, ends_at, all_day, created_by)
  values
    (t.stake_id, t.ward_id, t.group_id, t.title, t.description, t.location,
     _starts_at, _ends_at, _all_day, auth.uid())
  returning id into _event_id;

  delete from public.tank_items where id = _id;
  return _event_id;
end
$$;

revoke execute on function public.schedule_tank_item(uuid, timestamptz, timestamptz, boolean)
  from public, anon;
grant execute on function public.schedule_tank_item(uuid, timestamptz, timestamptz, boolean)
  to authenticated;
