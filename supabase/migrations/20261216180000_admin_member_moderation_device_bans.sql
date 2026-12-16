alter table public.marriage_members
  drop constraint if exists marriage_members_status_check;
alter table public.marriage_members
  add constraint marriage_members_status_check
  check (status in ('pending','approved','rejected','suspended','banned'));

create table if not exists private.marriage_device_bans (
  device_id text primary key check (length(device_id) between 20 and 100),
  banned_by uuid references auth.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
alter table private.marriage_device_bans enable row level security;
revoke all on table private.marriage_device_bans from public, anon, authenticated;

create or replace function public.marriage_admin_set_device_ban(
  p_user_id uuid, p_banned boolean, p_reason text default null
) returns boolean language plpgsql security definer
set search_path = public, private, auth, pg_temp
as $function$
declare v_device_id text;
begin
  if not public.marriage_is_admin() then raise exception 'غير مسموح'; end if;
  select device_id into v_device_id from public.marriage_device_locks where user_id=p_user_id;
  if v_device_id is null then return false; end if;
  if p_banned then
    insert into private.marriage_device_bans(device_id,banned_by,reason)
    values(v_device_id,auth.uid(),left(p_reason,300))
    on conflict(device_id) do update set banned_by=excluded.banned_by,reason=excluded.reason,created_at=now();
  else
    delete from private.marriage_device_bans where device_id=v_device_id;
  end if;
  return true;
end;
$function$;
revoke all on function public.marriage_admin_set_device_ban(uuid,boolean,text) from public, anon;
grant execute on function public.marriage_admin_set_device_ban(uuid,boolean,text) to authenticated;

create or replace function public.marriage_admin_device_ban_status(p_user_ids uuid[])
returns table(user_id uuid,is_banned boolean)
language plpgsql stable security definer
set search_path = public, private, auth, pg_temp
as $function$
begin
  if not public.marriage_is_admin() then raise exception 'غير مسموح'; end if;
  return query select d.user_id, exists(select 1 from private.marriage_device_bans b where b.device_id=d.device_id)
  from public.marriage_device_locks d where d.user_id=any(p_user_ids);
end;
$function$;
revoke all on function public.marriage_admin_device_ban_status(uuid[]) from public, anon;
grant execute on function public.marriage_admin_device_ban_status(uuid[]) to authenticated;

create or replace function private.marriage_legacy_device_available_internal(p_device_id text,p_phone text)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare legacy_phone text;
begin
  if p_device_id is null or length(p_device_id) not between 20 and 100
     or p_phone !~ '^[1-9][0-9]{7,14}$' then return false; end if;
  if exists(select 1 from private.marriage_device_bans b where b.device_id=p_device_id) then return false; end if;
  if p_phone ~ '^9639[0-9]{8}$' then legacy_phone := '0' || substring(p_phone from 4); end if;
  if legacy_phone is not null and exists (
    select 1 from public.marriage_device_locks d
    join public.marriage_legacy_import l on l.legacy_user_id=d.user_id
    where d.device_id=p_device_id and l.phone=legacy_phone and l.restored_at is null
  ) then return true; end if;
  return not exists(select 1 from public.marriage_device_locks where device_id=p_device_id);
end;
$function$;

create or replace function public.marriage_claim_device(p_device_id text)
returns boolean language plpgsql security definer
set search_path = public, auth, pg_temp
as $function$
declare existing_user uuid; current_phone text;
begin
  if auth.uid() is null or p_device_id is null or length(p_device_id)<20 or length(p_device_id)>100 then return false; end if;
  if exists(select 1 from private.marriage_device_bans b where b.device_id=p_device_id) then return false; end if;
  select user_id into existing_user from public.marriage_device_locks where device_id=p_device_id;
  if existing_user is not null then
    if existing_user=auth.uid() then return true; end if;
    select substring(email from '^u(09[0-9]{8})@example[.]com$') into current_phone from auth.users where id=auth.uid();
    if current_phone is not null and exists(
      select 1 from public.marriage_legacy_import l
      where l.legacy_user_id=existing_user and l.phone=current_phone and l.restored_at is null
    ) then
      update public.marriage_device_locks set user_id=auth.uid() where device_id=p_device_id and user_id=existing_user;
      return found;
    end if;
    return false;
  end if;
  if exists(select 1 from public.marriage_device_locks where user_id=auth.uid()) then return false; end if;
  insert into public.marriage_device_locks(device_id,user_id) values(p_device_id,auth.uid()) on conflict do nothing;
  select user_id into existing_user from public.marriage_device_locks where device_id=p_device_id;
  return existing_user=auth.uid();
end;
$function$;
revoke all on function public.marriage_claim_device(text) from public, anon;
grant execute on function public.marriage_claim_device(text) to authenticated;
