-- Keep the pre-login legacy device check callable while moving privileged logic
-- out of the exposed public schema. The public RPC wrapper is SECURITY INVOKER.
create or replace function private.marriage_legacy_device_available_internal(p_device_id text, p_phone text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare
  legacy_phone text;
begin
  if p_device_id is null
     or length(p_device_id) not between 20 and 100
     or p_phone !~ '^[1-9][0-9]{7,14}$' then
    return false;
  end if;

  if p_phone ~ '^9639[0-9]{8}$' then
    legacy_phone := '0' || substring(p_phone from 4);
  end if;

  if legacy_phone is not null and exists (
    select 1
    from public.marriage_device_locks d
    join public.marriage_legacy_import l on l.legacy_user_id = d.user_id
    where d.device_id = p_device_id
      and l.phone = legacy_phone
      and l.restored_at is null
  ) then
    return true;
  end if;

  return not exists (
    select 1 from public.marriage_device_locks where device_id = p_device_id
  );
end;
$function$;

revoke all on function private.marriage_legacy_device_available_internal(text,text) from public, anon, authenticated;
grant usage on schema private to anon;
grant execute on function private.marriage_legacy_device_available_internal(text,text) to anon;

create or replace function public.marriage_legacy_device_available(p_device_id text, p_phone text)
returns boolean
language sql
security invoker
set search_path = pg_catalog, private, pg_temp
as $function$
  select private.marriage_legacy_device_available_internal(p_device_id, p_phone);
$function$;

revoke all on function public.marriage_legacy_device_available(text,text) from public, anon, authenticated;
grant execute on function public.marriage_legacy_device_available(text,text) to anon;
