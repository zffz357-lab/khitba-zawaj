create or replace function public.marriage_reveal_my_contact_identity(p_contact_request_id uuid)
returns boolean language plpgsql security definer set search_path=public,auth,pg_temp as $function$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 update public.marriage_contact_requests set identity_revealed=true,updated_at=now()
 where id=p_contact_request_id and sender_id=auth.uid() and status='accepted';
 return found;
end;$function$;
revoke all on function public.marriage_reveal_my_contact_identity(uuid) from anon,public;
grant execute on function public.marriage_reveal_my_contact_identity(uuid) to authenticated;
