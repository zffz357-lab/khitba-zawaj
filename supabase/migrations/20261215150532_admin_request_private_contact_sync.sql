create or replace function public.marriage_admin_save_private_request_contact(
  p_request_id uuid,
  p_phone text
) returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_member_id uuid;
begin
  if not public.marriage_is_admin() then
    raise exception 'غير مصرح';
  end if;

  select r.member_id into v_member_id
  from public.marriage_requests r
  where r.id = p_request_id;

  if v_member_id is null then
    raise exception 'الطلب غير موجود';
  end if;

  if p_phone is null or btrim(p_phone) = '' then
    delete from private.marriage_request_private_contacts
    where request_id = p_request_id and member_id = v_member_id;
    return true;
  end if;

  if char_length(btrim(p_phone)) not between 7 and 30 then
    raise exception 'رقم الهاتف غير صالح';
  end if;

  insert into private.marriage_request_private_contacts(request_id, member_id, phone)
  values (p_request_id, v_member_id, btrim(p_phone))
  on conflict (request_id) do update
    set member_id = excluded.member_id,
        phone = excluded.phone,
        updated_at = now();

  return true;
end;
$function$;

revoke all on function public.marriage_admin_save_private_request_contact(uuid, text) from public, anon;
grant execute on function public.marriage_admin_save_private_request_contact(uuid, text) to authenticated;
