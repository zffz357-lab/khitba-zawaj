create or replace function public.marriage_device_is_banned(p_device_id text)
returns boolean language sql stable security definer
set search_path = pg_catalog, private, pg_temp
as $function$
  select p_device_id is not null
    and length(p_device_id) between 20 and 100
    and exists(select 1 from private.marriage_device_bans b where b.device_id=p_device_id);
$function$;
revoke all on function public.marriage_device_is_banned(text) from public;
grant execute on function public.marriage_device_is_banned(text) to anon, authenticated;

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
    delete from auth.sessions where user_id=p_user_id;
  else
    delete from private.marriage_device_bans where device_id=v_device_id;
  end if;
  return true;
end;
$function$;
revoke all on function public.marriage_admin_set_device_ban(uuid,boolean,text) from public, anon;
grant execute on function public.marriage_admin_set_device_ban(uuid,boolean,text) to authenticated;
