create or replace function public.marriage_social_get_public_profile_stats(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_total bigint:=0; v_level integer:=0; v_rules jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved')
 or not exists(select 1 from public.marriage_members where user_id=p_user_id and status='approved') then raise exception 'غير مصرح'; end if;
 select total_active_seconds into v_total from public.marriage_social_activity where user_id=p_user_id;
 select level_thresholds into v_rules from public.marriage_social_settings where id=true;
 if jsonb_typeof(coalesce(v_rules,'[]'::jsonb))='array' then
   select coalesce(max((r->>'level')::integer),0) into v_level
   from jsonb_array_elements(coalesce(v_rules,'[]'::jsonb)) r
   where (r->>'level') ~ '^[0-9]+$' and (r->>'hours') ~ '^[0-9]+([.][0-9]+)?$'
   and coalesce(v_total,0) >= ((r->>'hours')::numeric*3600);
 end if;
 return jsonb_build_object('level',v_level,'level_label',case when v_level>0 then 'المستوى '||v_level else 'قيد التهيئة' end);
end; $$;
revoke all on function public.marriage_social_get_public_profile_stats(uuid) from public,anon;
grant execute on function public.marriage_social_get_public_profile_stats(uuid) to authenticated;
