-- Ward Planning Calendar: hierarchy (stake > ward > group), global roles, join requests, RLS.
--
-- Model
--   * ROLE is global, stored once per person on profiles.role: user < leader < admin.
--     It means the same thing at every level.
--   * SCOPE is separate: each person belongs to exactly one stake, ward, OR group
--     (memberships). Scope decides WHICH units, calendars and people they can reach:
--       - reach flows downward (a ward member reaches that ward and its groups),
--       - and a member can see the units above them (their own ward/stake).
--   * Open sign-up: new accounts have role 'user' and NO scope. They join by entering a
--     unit's join code, which creates a request; a leader or admin whose reach covers
--     that unit approves or denies it.
--   * Roles can only be changed by an admin, and only for people within that admin's reach.
--
-- Apply by pasting into the Supabase SQL editor (or via the Supabase CLI).

-- ---------------------------------------------------------------------------
-- Types and tables
-- ---------------------------------------------------------------------------

-- Declared in ascending order so enum comparison works: user < leader < admin.
create type public.member_role as enum ('user', 'leader', 'admin');
create type public.request_status as enum ('pending', 'approved', 'denied');

create table public.stakes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz not null default now()
);

create table public.wards (
  id uuid primary key default gen_random_uuid(),
  stake_id uuid not null references public.stakes (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  ward_id uuid not null references public.wards (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  join_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at timestamptz not null default now()
);

create index wards_stake_id_idx on public.wards (stake_id);
create index groups_ward_id_idx on public.groups (ward_id);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  role public.member_role not null default 'user',
  created_at timestamptz not null default now()
);

-- Where a person belongs: one row per user, pointing at exactly one scope.
create table public.memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stake_id uuid references public.stakes (id) on delete cascade,
  ward_id uuid references public.wards (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint memberships_exactly_one_scope
    check (num_nonnulls(stake_id, ward_id, group_id) = 1)
);

create index memberships_stake_id_idx on public.memberships (stake_id);
create index memberships_ward_id_idx on public.memberships (ward_id);
create index memberships_group_id_idx on public.memberships (group_id);

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  stake_id uuid references public.stakes (id) on delete cascade,
  ward_id uuid references public.wards (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  status public.request_status not null default 'pending',
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint join_requests_exactly_one_scope
    check (num_nonnulls(stake_id, ward_id, group_id) = 1)
);

-- At most one open request per person.
create unique index join_requests_one_pending_per_user
  on public.join_requests (user_id) where status = 'pending';
create index join_requests_stake_id_idx on public.join_requests (stake_id);
create index join_requests_ward_id_idx on public.join_requests (ward_id);
create index join_requests_group_id_idx on public.join_requests (group_id);

-- ---------------------------------------------------------------------------
-- Permission helpers
-- SECURITY DEFINER so they can read memberships/profiles without recursing into RLS.
-- ---------------------------------------------------------------------------

create function public.my_role()
returns public.member_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Is the caller's global role at least _min? (Enum order: user < leader < admin.)
create function public.role_at_least(_min public.member_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.my_role() >= _min, false)
$$;

-- Does the caller's own scope cover a node, given the node's chain of ancestors?
-- Pass NULL for levels that are not part of the node's chain.
create function public.my_reach_over(_stake uuid, _ward uuid, _group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid()
      and (
        (_stake is not null and m.stake_id = _stake)
        or (_ward is not null and m.ward_id = _ward)
        or (_group is not null and m.group_id = _group)
      )
  )
$$;

create function public.my_reach_at_stake(_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.my_reach_over(_id, null, null)
$$;

create function public.my_reach_at_ward(_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.my_reach_over(w.stake_id, w.id, null)
     from public.wards w where w.id = _id),
    false)
$$;

create function public.my_reach_at_group(_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.my_reach_over(w.stake_id, w.id, g.id)
     from public.groups g join public.wards w on w.id = g.ward_id
     where g.id = _id),
    false)
$$;

-- Reach over whichever single scope a membership / request row points at.
create function public.my_reach_at_scope(_stake uuid, _ward uuid, _group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when _group is not null then public.my_reach_at_group(_group)
    when _ward is not null then public.my_reach_at_ward(_ward)
    when _stake is not null then public.my_reach_at_stake(_stake)
    else false
  end
$$;

-- The stake / ward the caller belongs to, resolved up from their own scope,
-- so members can see the units above them.
create function public.my_stake_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(m.stake_id, w.stake_id, gw.stake_id)
  from public.memberships m
  left join public.wards w on w.id = m.ward_id
  left join public.groups g on g.id = m.group_id
  left join public.wards gw on gw.id = g.ward_id
  where m.user_id = auth.uid()
$$;

create function public.my_ward_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(m.ward_id, g.ward_id)
  from public.memberships m
  left join public.groups g on g.id = m.group_id
  where m.user_id = auth.uid()
$$;

-- Can the caller see this person's profile?
--   * their own, or
--   * (leader or admin) someone within their reach, including people with a pending
--     join request into their reach.
create function public.can_see_profile(_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    _uid = auth.uid()
    or (
      public.role_at_least('leader')
      and (
        exists (
          select 1 from public.memberships m
          where m.user_id = _uid
            and public.my_reach_at_scope(m.stake_id, m.ward_id, m.group_id)
        )
        or exists (
          select 1 from public.join_requests r
          where r.user_id = _uid and r.status = 'pending'
            and public.my_reach_at_scope(r.stake_id, r.ward_id, r.group_id)
        )
      )
    )
$$;

-- ---------------------------------------------------------------------------
-- RPCs (the only way to do these things)
-- ---------------------------------------------------------------------------

-- Bootstrap: create a stake, become its admin and its first member.
create function public.create_stake(_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _stake_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a stake, ward, or group';
  end if;

  insert into public.stakes (name) values (_name) returning id into _stake_id;
  insert into public.memberships (user_id, stake_id) values (auth.uid(), _stake_id);
  update public.profiles set role = 'admin' where id = auth.uid();
  return _stake_id;
end
$$;

-- Ask to join a stake, ward, or group by its join code.
create function public.request_to_join(_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _clean text := lower(trim(_code));
  _stake uuid;
  _ward uuid;
  _group uuid;
  _id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a stake, ward, or group';
  end if;

  select id into _group from public.groups where join_code = _clean;
  if _group is null then
    select id into _ward from public.wards where join_code = _clean;
  end if;
  if _group is null and _ward is null then
    select id into _stake from public.stakes where join_code = _clean;
  end if;
  if _group is null and _ward is null and _stake is null then
    raise exception 'Invalid join code';
  end if;

  insert into public.join_requests (user_id, stake_id, ward_id, group_id)
  values (auth.uid(), _stake, _ward, _group)
  returning id into _id;
  return _id;
exception
  when unique_violation then
    raise exception 'You already have a pending request';
end
$$;

create function public.approve_join_request(_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.join_requests;
begin
  select * into r from public.join_requests where id = _id for update;
  if not found or r.status <> 'pending' then
    raise exception 'Request not found or already decided';
  end if;
  if not (public.role_at_least('leader')
          and public.my_reach_at_scope(r.stake_id, r.ward_id, r.group_id)) then
    raise exception 'Not allowed';
  end if;
  if exists (select 1 from public.memberships where user_id = r.user_id) then
    raise exception 'This person already belongs to a stake, ward, or group';
  end if;

  insert into public.memberships (user_id, stake_id, ward_id, group_id)
  values (r.user_id, r.stake_id, r.ward_id, r.group_id);
  update public.join_requests
    set status = 'approved', decided_by = auth.uid(), decided_at = now()
    where id = _id;
end
$$;

create function public.deny_join_request(_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.join_requests;
begin
  select * into r from public.join_requests where id = _id for update;
  if not found or r.status <> 'pending' then
    raise exception 'Request not found or already decided';
  end if;
  if not (public.role_at_least('leader')
          and public.my_reach_at_scope(r.stake_id, r.ward_id, r.group_id)) then
    raise exception 'Not allowed';
  end if;

  update public.join_requests
    set status = 'denied', decided_by = auth.uid(), decided_at = now()
    where id = _id;
end
$$;

-- Change someone's global role. Admin only, only for people within the admin's reach,
-- and never your own.
create function public.set_user_role(_uid uuid, _role public.member_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.role_at_least('admin') then
    raise exception 'Not allowed';
  end if;
  if _uid = auth.uid() then
    raise exception 'You cannot change your own role';
  end if;
  if not exists (
    select 1 from public.memberships m
    where m.user_id = _uid
      and public.my_reach_at_scope(m.stake_id, m.ward_id, m.group_id)
  ) then
    raise exception 'That person is outside your reach';
  end if;

  update public.profiles set role = _role where id = _uid;
end
$$;

-- ---------------------------------------------------------------------------
-- Profile row for every new auth user (role always starts as 'user')
-- ---------------------------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.stakes enable row level security;
alter table public.wards enable row level security;
alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.join_requests enable row level security;

-- stakes (inserts only through create_stake)
create policy stakes_select on public.stakes for select to authenticated
  using (id = public.my_stake_id());
create policy stakes_update on public.stakes for update to authenticated
  using (public.role_at_least('leader') and public.my_reach_at_stake(id))
  with check (public.role_at_least('leader') and public.my_reach_at_stake(id));
create policy stakes_delete on public.stakes for delete to authenticated
  using (public.role_at_least('admin') and public.my_reach_at_stake(id));

-- wards
create policy wards_select on public.wards for select to authenticated
  using (public.my_reach_at_ward(id) or id = public.my_ward_id());
create policy wards_insert on public.wards for insert to authenticated
  with check (public.role_at_least('admin') and public.my_reach_at_stake(stake_id));
create policy wards_update on public.wards for update to authenticated
  using (public.role_at_least('leader') and public.my_reach_at_ward(id))
  with check (public.role_at_least('leader') and public.my_reach_at_ward(id));
create policy wards_delete on public.wards for delete to authenticated
  using (public.role_at_least('admin') and public.my_reach_at_ward(id));

-- groups
create policy groups_select on public.groups for select to authenticated
  using (public.my_reach_at_group(id));
create policy groups_insert on public.groups for insert to authenticated
  with check (public.role_at_least('admin') and public.my_reach_at_ward(ward_id));
create policy groups_update on public.groups for update to authenticated
  using (public.role_at_least('leader') and public.my_reach_at_group(id))
  with check (public.role_at_least('leader') and public.my_reach_at_group(id));
create policy groups_delete on public.groups for delete to authenticated
  using (public.role_at_least('admin') and public.my_reach_at_group(id));

-- profiles (rows created by trigger; role changes only via set_user_role)
create policy profiles_select on public.profiles for select to authenticated
  using (public.can_see_profile(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- memberships: people see their own and, as leader/admin, those within reach.
-- Admins can assign, move, or remove people within their reach (never themselves).
-- Anyone can leave. Normal joining goes through join requests.
create policy memberships_select on public.memberships for select to authenticated
  using (
    user_id = auth.uid()
    or (public.role_at_least('leader')
        and public.my_reach_at_scope(stake_id, ward_id, group_id))
  );
create policy memberships_insert on public.memberships for insert to authenticated
  with check (
    user_id <> auth.uid()
    and public.role_at_least('admin')
    and public.my_reach_at_scope(stake_id, ward_id, group_id)
  );
create policy memberships_update on public.memberships for update to authenticated
  using (
    user_id <> auth.uid()
    and public.role_at_least('admin')
    and public.my_reach_at_scope(stake_id, ward_id, group_id)
  )
  with check (
    public.role_at_least('admin')
    and public.my_reach_at_scope(stake_id, ward_id, group_id)
  );
create policy memberships_delete on public.memberships for delete to authenticated
  using (
    user_id = auth.uid()
    or (public.role_at_least('admin')
        and public.my_reach_at_scope(stake_id, ward_id, group_id))
  );

-- join_requests: requesters see their own; leaders/admins see those into their reach.
-- Created via request_to_join, decided via approve/deny; requesters may cancel.
create policy join_requests_select on public.join_requests for select to authenticated
  using (
    user_id = auth.uid()
    or (public.role_at_least('leader')
        and public.my_reach_at_scope(stake_id, ward_id, group_id))
  );
create policy join_requests_delete on public.join_requests for delete to authenticated
  using (user_id = auth.uid() and status = 'pending');

-- ---------------------------------------------------------------------------
-- Grants: nothing for anon; authenticated gets only what RLS then narrows.
-- ---------------------------------------------------------------------------

revoke all on public.stakes, public.wards, public.groups,
              public.profiles, public.memberships, public.join_requests
  from anon, authenticated;

grant select, delete on public.stakes to authenticated;
grant update (name) on public.stakes to authenticated;

grant select, insert, delete on public.wards to authenticated;
grant update (name) on public.wards to authenticated;

grant select, insert, delete on public.groups to authenticated;
grant update (name) on public.groups to authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select, insert, delete on public.memberships to authenticated;
grant update (stake_id, ward_id, group_id) on public.memberships to authenticated;

grant select, delete on public.join_requests to authenticated;

-- Functions: signed-in users only. (The auth trigger runs as the table owner.)
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.my_role(),
  public.role_at_least(public.member_role),
  public.my_reach_over(uuid, uuid, uuid),
  public.my_reach_at_stake(uuid),
  public.my_reach_at_ward(uuid),
  public.my_reach_at_group(uuid),
  public.my_reach_at_scope(uuid, uuid, uuid),
  public.my_stake_id(),
  public.my_ward_id(),
  public.can_see_profile(uuid),
  public.create_stake(text),
  public.request_to_join(text),
  public.approve_join_request(uuid),
  public.deny_join_request(uuid),
  public.set_user_role(uuid, public.member_role)
to authenticated;
