create or replace function public.marriage_social_get_public_cosmetics_batch(p_user_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'غير مصرح'; end if;
 if coalesce(array_length(p_user_ids,1),0)>100 then raise exception 'عدد الملفات المطلوب كبير جداً'; end if;
 select coalesce(jsonb_object_agg(u.user_id::text,u.items),'{}'::jsonb) into v_result
 from (
   select m.user_id,
     coalesce((select jsonb_agg(jsonb_build_object('name',c.name,'category',c.category,'visual',c.visual))
       from public.marriage_social_inventory i join public.marriage_social_inventory_catalog c on c.id=i.item_id
       where i.user_id=m.user_id and i.equipped=true and i.display_on_profile=true and c.active=true
       and (i.expires_at is null or i.expires_at>now())
       and (not c.vip_only or public.marriage_social_is_vip(m.user_id))), '[]'::jsonb) as items
   from public.marriage_members m
   where m.user_id=any(coalesce(p_user_ids,'{}'::uuid[])) and m.status='approved'
 ) u;
 return v_result;
end; $$;
revoke all on function public.marriage_social_get_public_cosmetics_batch(uuid[]) from public,anon;
grant execute on function public.marriage_social_get_public_cosmetics_batch(uuid[]) to authenticated;
