create or replace function public.marriage_social_equip_item(p_inventory_id uuid,p_equipped boolean,p_display boolean default true)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_category text; v_vip boolean; v_expires timestamptz;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select c.category,c.vip_only,i.expires_at into v_category,v_vip,v_expires
 from public.marriage_social_inventory i join public.marriage_social_inventory_catalog c on c.id=i.item_id
 where i.id=p_inventory_id and i.user_id=auth.uid();
 if v_category is null then raise exception 'المقتنى غير موجود في خزانتك'; end if;
 if v_expires is not null and v_expires<=now() then raise exception 'انتهت صلاحية هذا المقتنى'; end if;
 if v_vip and not public.marriage_social_is_vip(auth.uid()) then raise exception 'هذا المقتنى محفوظ بالخزانة ويتطلب VIP لاستخدامه'; end if;
 if p_equipped then
   update public.marriage_social_inventory i set equipped=false
   from public.marriage_social_inventory_catalog c
   where i.item_id=c.id and i.user_id=auth.uid() and c.category=v_category;
 end if;
 update public.marriage_social_inventory set equipped=p_equipped,display_on_profile=p_display where id=p_inventory_id and user_id=auth.uid();
 return true;
end; $$;
revoke all on function public.marriage_social_equip_item(uuid,boolean,boolean) from public,anon;
grant execute on function public.marriage_social_equip_item(uuid,boolean,boolean) to authenticated;
