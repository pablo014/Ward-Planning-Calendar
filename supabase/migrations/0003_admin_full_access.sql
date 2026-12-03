-- Admins have full access to everything in every stake, ward, and group.
-- Leaders and users stay limited to the scope they belong to.
--
-- An admin therefore doesn't need to belong to any unit. Stakes are created by admins
-- only (create_stake no longer makes the caller a member).

-- Admin reach covers every node; everyone else's reach comes from their own scope.
create or replace function public.my_reach_over(_stake uuid, _ward uuid, _group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.role_at_least('admin')
    or exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and (
          (_stake is not null and m.stake_id = _stake)
          or (_ward is not null and m.ward_id = _ward)
          or (_group is not null and m.group_id = _group)
        )
    )
$$;

-- Admins can see every stake; others see only the stake they belong to.
drop policy stakes_select on public.stakes;
create policy stakes_select on public.stakes for select to authenticated
  using (public.role_at_least('admin') or id = public.my_stake_id());

-- Admins can see every profile (needed to assign roles and review sign-ups).
create or replace function public.can_see_profile(_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    _uid = auth.uid()
    or public.role_at_least('admin')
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

-- Admins can set anyone's role (never their own).
create or replace function public.set_user_role(_uid uuid, _role public.member_role)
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
  update public.profiles set role = _role where id = _uid;
end
$$;

-- Admins create stakes. The caller does not become a member; they already see everything.
create or replace function public.create_stake(_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _stake_id uuid;
begin
  if not public.role_at_least('admin') then
    raise exception 'Only admins can create stakes';
  end if;
  insert into public.stakes (name) values (_name) returning id into _stake_id;
  return _stake_id;
end
$$;
