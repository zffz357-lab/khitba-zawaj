
create or replace function public.marriage_social_get_profile_visitor_count()
returns integer
language plpgsql
stable
security definer
set search_path = pg_catalog,public,auth,pg_temp
as $function$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') then
  raise exception 'يجب تسجيل الدخول بعضوية مفعّلة';
 end if;
 return (select count(*)::integer from public.marriage_social_profile_views where profile_owner_id=v_uid);
end;
$function$;
revoke all on function public.marriage_social_get_profile_visitor_count() from public,anon;
grant execute on function public.marriage_social_get_profile_visitor_count() to authenticated;
