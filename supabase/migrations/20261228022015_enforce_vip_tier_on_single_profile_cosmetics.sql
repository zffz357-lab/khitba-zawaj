
create or replace function public.marriage_social_get_public_cosmetics(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog,public,auth,pg_temp
as $function$
declare v_items jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved')
 or not exists(select 1 from public.marriage_members where user_id=p_user_id and status='approved') then
  raise exception 'غير مصرح';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('name',c.name,'category',c.category,'visual',c.visual)), '[]'::jsonb) into v_items
 from public.marriage_social_inventory i
 join public.marriage_social_inventory_catalog c on c.id=i.item_id
 where i.user_id=p_user_id and i.equipped=true and i.display_on_profile=true and c.active=true
 and (i.expires_at is null or i.expires_at>now())
 and (not c.vip_only or public.marriage_social_is_vip(p_user_id))
 and (c.required_vip_feature is null or public.marriage_social_has_feature(p_user_id,c.required_vip_feature));
 return v_items;
end;
$function$;
revoke all on function public.marriage_social_get_public_cosmetics(uuid) from public,anon;
grant execute on function public.marriage_social_get_public_cosmetics(uuid) to authenticated;
