-- People without a unit pick one from a list, then must enter that unit's join code.
--
-- list_join_targets returns names only (never join codes) and only to signed-in people
-- who don't belong to a unit yet. request_to_join_unit checks the code on the server.

create function public.list_join_targets()
returns table (kind text, id uuid, name text, context text)
language sql
stable
security definer
set search_path = ''
as $$
  with allowed as (
    select auth.uid() is not null
       and not exists (select 1 from public.memberships where user_id = auth.uid()) as ok
  )
  select 'stake'::text, s.id, s.name, null::text
  from public.stakes s cross join allowed a where a.ok
  union all
  select 'ward'::text, w.id, w.name, s.name
  from public.wards w
  join public.stakes s on s.id = w.stake_id
  cross join allowed a where a.ok
  union all
  select 'group'::text, g.id, g.name, w.name || ', ' || s.name
  from public.groups g
  join public.wards w on w.id = g.ward_id
  join public.stakes s on s.id = w.stake_id
  cross join allowed a where a.ok
$$;

-- The old code-only flow is replaced.
drop function public.request_to_join(text);

create function public.request_to_join_unit(_kind text, _id uuid, _code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _clean text := lower(trim(_code));
  _actual text;
  _request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'You already belong to a stake, ward, or group';
  end if;

  if _kind = 'stake' then
    select join_code into _actual from public.stakes where id = _id;
  elsif _kind = 'ward' then
    select join_code into _actual from public.wards where id = _id;
  elsif _kind = 'group' then
    select join_code into _actual from public.groups where id = _id;
  else
    raise exception 'Incorrect join code';
  end if;

  -- Same message whether the unit is missing or the code is wrong.
  if _actual is null or _actual <> _clean then
    raise exception 'Incorrect join code';
  end if;

  insert into public.join_requests (user_id, stake_id, ward_id, group_id)
  values (
    auth.uid(),
    case when _kind = 'stake' then _id end,
    case when _kind = 'ward' then _id end,
    case when _kind = 'group' then _id end
  )
  returning id into _request_id;
  return _request_id;
exception
  when unique_violation then
    raise exception 'You already have a pending request';
end
$$;

revoke execute on function
  public.list_join_targets(),
  public.request_to_join_unit(text, uuid, text)
from public, anon;
grant execute on function
  public.list_join_targets(),
  public.request_to_join_unit(text, uuid, text)
to authenticated;
