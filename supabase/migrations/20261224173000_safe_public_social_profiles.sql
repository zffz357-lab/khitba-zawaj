create or replace function public.marriage_social_get_public_profiles(p_user_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'غير مصرح'; end if;
 if coalesce(array_length(p_user_ids,1),0)>100 then raise exception 'عدد الملفات المطلوب كبير جداً'; end if;
 select coalesce(jsonb_object_agg(m.user_id::text,jsonb_build_object('gender',m.gender,'joined',m.created_at)),'{}'::jsonb)
 into v_result
 from public.marriage_members m
 where m.user_id=any(coalesce(p_user_ids,'{}'::uuid[])) and m.status='approved';
 return v_result;
end; $$;
revoke all on function public.marriage_social_get_public_profiles(uuid[]) from public,anon;
grant execute on function public.marriage_social_get_public_profiles(uuid[]) to authenticated;
