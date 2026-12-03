-- Only admins can create stakes.
--
-- create_stake now requires the global admin role. The new stake is the admin's first
-- scope, so this only works for an admin who doesn't belong to a unit yet (e.g. the very
-- first admin). Everyone else gets in through join codes and approvals.
--
-- The first admin must be set by hand, once, in the SQL editor:
--   update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'you@example.com');

create or replace function public.create_stake(_name text)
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
  if not public.role_at_least('admin') then
    raise exception 'Only admins can create stakes';
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a stake, ward, or group';
  end if;

  insert into public.stakes (name) values (_name) returning id into _stake_id;
  insert into public.memberships (user_id, stake_id) values (auth.uid(), _stake_id);
  return _stake_id;
end
$$;
