alter table public.marriage_social_inventory_catalog
 add column if not exists giftable boolean not null default false;

create table if not exists public.marriage_social_item_gifts (
 id uuid primary key default gen_random_uuid(),
 giver_id uuid not null references public.marriage_members(user_id) on delete cascade,
 recipient_id uuid not null references public.marriage_members(user_id) on delete cascade,
 item_id uuid not null references public.marriage_social_inventory_catalog(id),
 inventory_id uuid not null references public.marriage_social_inventory(id) on delete cascade,
 message text not null default '',
 created_at timestamptz not null default now(),
 check(giver_id<>recipient_id)
);
alter table public.marriage_social_item_gifts enable row level security;
revoke all on public.marriage_social_item_gifts from public,anon,authenticated;
grant select on public.marriage_social_item_gifts to authenticated;
drop policy if exists marriage_social_item_gifts_read on public.marriage_social_item_gifts;
create policy marriage_social_item_gifts_read on public.marriage_social_item_gifts for select to authenticated
using(giver_id=(select auth.uid()) or recipient_id=(select auth.uid()) or public.marriage_is_admin());

create or replace function public.marriage_social_gift_item(p_inventory_id uuid,p_recipient_id uuid,p_message text default '')
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_item uuid; v_expires timestamptz; v_giftable boolean; v_name text; v_new_inventory uuid; v_gift_id uuid;
begin
 if auth.uid() is null or p_recipient_id=auth.uid() then raise exception 'بيانات الهدية غير صالحة'; end if;
 if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved')
 or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'يجب أن يكون الطرفان عضوين معتمدين'; end if;
 select i.item_id,i.expires_at,c.giftable,c.name into v_item,v_expires,v_giftable,v_name
 from public.marriage_social_inventory i join public.marriage_social_inventory_catalog c on c.id=i.item_id
 where i.id=p_inventory_id and i.user_id=auth.uid() and (i.expires_at is null or i.expires_at>now()) and c.active=true;
 if v_item is null or not v_giftable then raise exception 'هذا المقتنى غير قابل للإهداء'; end if;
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
