create or replace function public.marriage_social_gift_item(p_inventory_id uuid,p_recipient_id uuid,p_message text default '')
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_item uuid; v_expires timestamptz; v_giftable boolean; v_name text; v_vip_only boolean; v_new_inventory uuid; v_gift_id uuid;
begin
 if auth.uid() is null or p_recipient_id=auth.uid() then raise exception 'بيانات الهدية غير صالحة'; end if;
 if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved')
 or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'يجب أن يكون الطرفان عضوين معتمدين'; end if;
 select i.item_id,i.expires_at,c.giftable,c.name,c.vip_only into v_item,v_expires,v_giftable,v_name,v_vip_only
 from public.marriage_social_inventory i join public.marriage_social_inventory_catalog c on c.id=i.item_id
 where i.id=p_inventory_id and i.user_id=auth.uid() and (i.expires_at is null or i.expires_at>now()) and c.active=true;
 if v_item is null or not v_giftable then raise exception 'هذا المقتنى غير قابل للإهداء'; end if;
 if v_vip_only and not public.marriage_social_is_vip(auth.uid()) then raise exception 'إهداء هذا المقتنى يتطلب عضوية VIP فعّالة'; end if;
 insert into public.marriage_social_inventory(user_id,item_id,source,expires_at,gifted_to)
 values(p_recipient_id,v_item,'gift',v_expires,p_recipient_id) returning id into v_new_inventory;
 insert into public.marriage_social_item_gifts(giver_id,recipient_id,item_id,inventory_id,message)
 values(auth.uid(),p_recipient_id,v_item,v_new_inventory,left(trim(coalesce(p_message,'')),300)) returning id into v_gift_id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(p_recipient_id,auth.uid(),'gift',v_gift_id,'أرسل لك '+v_name+' كهدية من مقتنياته');
 return v_gift_id;
end; $$;
revoke all on function public.marriage_social_gift_item(uuid,uuid,text) from public,anon;
grant execute on function public.marriage_social_gift_item(uuid,uuid,text) to authenticated;
