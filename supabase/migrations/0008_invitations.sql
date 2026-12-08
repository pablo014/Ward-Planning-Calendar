-- Invitations by email.
--
-- A leader or admin invites an email address into a unit they can reach.
--   * No account yet -> a pending invitation is stored and an invite email is sent by the
--     invite-user Edge Function. When the person signs in, claim_invitations() puts them in
--     the unit automatically.
--   * Already has a confirmed account and no unit -> they are added to the unit right away.
--   * Already in a unit -> rejected (everyone belongs to exactly one).
-- Invited people join as role 'user'; an admin can promote them afterwards.

create type public.invitation_status as enum ('pending', 'accepted');

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(trim(email))),
  stake_id uuid references public.stakes (id) on delete cascade,
  ward_id uuid references public.wards (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  status public.invitation_status not null default 'pending',
  invited_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  constraint invitations_exactly_one_scope
    check (num_nonnulls(stake_id, ward_id, group_id) = 1)
);

-- One open invitation per email address.
create unique index invitations_one_pending_per_email
  on public.invitations (email) where status = 'pending';
create index invitations_stake_id_idx on public.invitations (stake_id);
create index invitations_ward_id_idx on public.invitations (ward_id);
create index invitations_group_id_idx on public.invitations (group_id);

alter table public.invitations enable row level security;

-- Leaders and admins see invitations into units they reach. All writes go through
-- create_invitation / claim_invitations; leaders can also cancel a pending one.
create policy invitations_select on public.invitations for select to authenticated
  using (
    public.role_at_least('leader')
    and public.my_reach_at_scope(stake_id, ward_id, group_id)
  );
create policy invitations_delete on public.invitations for delete to authenticated
  using (
    status = 'pending'
    and public.role_at_least('leader')
    and public.my_reach_at_scope(stake_id, ward_id, group_id)
  );

revoke all on public.invitations from anon, authenticated;
grant select, delete on public.invitations to authenticated;

-- Called (as the signed-in leader/admin) by the invite-user Edge Function.
-- Returns {status: 'invited' | 'added', email, invitation_id, created}.
create function public.create_invitation(_email text, _kind text, _id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  _clean text := lower(trim(_email));
  _stake uuid;
  _ward uuid;
  _group uuid;
  _existing_user uuid;
  _inv public.invitations;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not public.role_at_least('leader') then
    raise exception 'Only leaders and admins can invite people';
  end if;
  if _clean !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address';
  end if;

  if _kind = 'stake' then _stake := _id;
  elsif _kind = 'ward' then _ward := _id;
  elsif _kind = 'group' then _group := _id;
  else raise exception 'Unknown unit type';
  end if;

  if not public.my_reach_at_scope(_stake, _ward, _group) then
    raise exception 'You cannot invite people to that unit';
  end if;

  select id into _existing_user
  from auth.users
  where lower(email) = _clean and email_confirmed_at is not null;

  if _existing_user is not null then
    if exists (select 1 from public.memberships where user_id = _existing_user) then
      raise exception 'That person already belongs to a stake, ward, or group';
    end if;
    insert into public.memberships (user_id, stake_id, ward_id, group_id)
    values (_existing_user, _stake, _ward, _group);
    insert into public.invitations
      (email, stake_id, ward_id, group_id, status, accepted_at)
    values (_clean, _stake, _ward, _group, 'accepted', now());
    return jsonb_build_object('status', 'added', 'email', _clean);
  end if;

  select * into _inv from public.invitations where email = _clean and status = 'pending';
  if found then
    -- Same unit again: treat as a resend. A different unit: refuse rather than hijack it.
    if _inv.stake_id is not distinct from _stake
       and _inv.ward_id is not distinct from _ward
       and _inv.group_id is not distinct from _group then
      return jsonb_build_object(
        'status', 'invited', 'email', _clean, 'invitation_id', _inv.id, 'created', false);
    end if;
    raise exception 'There is already a pending invitation for that email';
  end if;

  insert into public.invitations (email, stake_id, ward_id, group_id)
  values (_clean, _stake, _ward, _group)
  returning * into _inv;
  return jsonb_build_object(
    'status', 'invited', 'email', _clean, 'invitation_id', _inv.id, 'created', true);
end
$$;

-- Called by the app after sign-in. If the signed-in person's confirmed email has a pending
-- invitation and they don't belong to a unit yet, put them in it. Returns true if it did.
create function public.claim_invitations()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  _email text;
  _inv public.invitations;
begin
  if auth.uid() is null then
    return false;
  end if;

  select lower(email) into _email
  from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
  if _email is null then
    return false;
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    return false;
  end if;

  select * into _inv
  from public.invitations
  where email = _email and status = 'pending'
  order by created_at
  limit 1
  for update;
  if not found then
    return false;
  end if;

  insert into public.memberships (user_id, stake_id, ward_id, group_id)
  values (auth.uid(), _inv.stake_id, _inv.ward_id, _inv.group_id);
  update public.invitations set status = 'accepted', accepted_at = now() where id = _inv.id;
  return true;
end
$$;

revoke execute on function
  public.create_invitation(text, text, uuid),
  public.claim_invitations()
from public, anon;
grant execute on function
  public.create_invitation(text, text, uuid),
  public.claim_invitations()
to authenticated;
