-- Templates for events that share the same details (e.g. campouts), plus a "what to bring"
-- list on events and tank ideas.
--
-- Templates belong to one unit (stake, ward, or group), like calendars:
--   SEE / USE: anyone who can see that unit (can_view_unit) - used to fill in the
--              new-event and new-idea forms.
--   CREATE / EDIT / DELETE: leaders and admins in reach of the unit (can_edit_unit).

-- What to bring: one item per line.
alter table public.events add column bring_list text not null default '';
alter table public.tank_items add column bring_list text not null default '';

grant update (bring_list) on public.events to authenticated;
grant update (bring_list) on public.tank_items to authenticated;

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid references public.stakes (id) on delete cascade,
  ward_id uuid references public.wards (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  title text not null default '',
  description text not null default '',
  location text not null default '',
  bring_list text not null default '',
  all_day boolean not null default false,
  start_time time,
  end_time time,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint templates_exactly_one_owner
    check (num_nonnulls(stake_id, ward_id, group_id) = 1),
  constraint templates_end_after_start
    check (start_time is null or end_time is null or end_time >= start_time)
);

create index templates_stake_id_idx on public.templates (stake_id);
create index templates_ward_id_idx on public.templates (ward_id);
create index templates_group_id_idx on public.templates (group_id);

alter table public.templates enable row level security;

create policy templates_select on public.templates for select to authenticated
  using (public.can_view_unit(stake_id, ward_id, group_id));
create policy templates_insert on public.templates for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_edit_unit(stake_id, ward_id, group_id)
  );
create policy templates_update on public.templates for update to authenticated
  using (public.can_edit_unit(stake_id, ward_id, group_id))
  with check (public.can_edit_unit(stake_id, ward_id, group_id));
create policy templates_delete on public.templates for delete to authenticated
  using (public.can_edit_unit(stake_id, ward_id, group_id));

revoke all on public.templates from anon, authenticated;
grant select, insert, delete on public.templates to authenticated;
-- The unit a template belongs to can't be changed after creation.
grant update (name, title, description, location, bring_list, all_day, start_time, end_time)
  on public.templates to authenticated;

-- Scheduling a tank idea now carries its bring list onto the event.
create or replace function public.schedule_tank_item(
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
    (stake_id, ward_id, group_id, title, description, location, bring_list,
     starts_at, ends_at, all_day, created_by)
  values
    (t.stake_id, t.ward_id, t.group_id, t.title, t.description, t.location, t.bring_list,
     _starts_at, _ends_at, _all_day, auth.uid())
  returning id into _event_id;

  delete from public.tank_items where id = _id;
  return _event_id;
end
$$;
