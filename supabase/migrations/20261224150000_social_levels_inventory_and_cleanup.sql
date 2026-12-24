create table if not exists public.marriage_social_cleanup_state (
 id boolean primary key default true check(id),
 last_run_at timestamptz,
 last_deleted integer not null default 0,
 updated_at timestamptz not null default now()
);
insert into public.marriage_social_cleanup_state(id) values(true) on conflict(id) do nothing;
alter table public.marriage_social_cleanup_state enable row level security;
revoke all on public.marriage_social_cleanup_state from public,anon,authenticated;

create unique index if not exists marriage_social_level_inventory_once
on public.marriage_social_inventory(user_id,item_id) where source='level' and gifted_to is null;

insert into public.marriage_social_inventory_catalog(code,name,category,level_required,vip_only,duration_days,visual,active) values
('level-newcomer-title','عضو جديد','title',1,false,null,'{"title":"عضو جديد","tone":"silver"}',true),
('level-silver-name','لون الاسم الفضي','name_color',2,false,null,'{"color":"#9da9b8"}',true),
('level-community-crown','تاج المجتمع','crown',5,false,null,'{"tone":"gold"}',true),
('level-gold-frame','إطار ذهبي','avatar_frame',10,false,null,'{"tone":"gold"}',true),
('level-name-glow','وهج الاسم','glow',20,false,null,'{"tone":"blue"}',true),
('level-veteran-badge','شارة مخضرم','badge',30,false,null,'{"badge":"veteran"}',true)
on conflict(code) do nothing;

create or replace function public.marriage_social_heartbeat(p_active_seconds integer)
returns bigint language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_total bigint; v_last timestamptz; v_level integer:=0; v_rules jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select last_heartbeat_at into v_last from public.marriage_social_activity where user_id=auth.uid() for update;
 if v_last is not null and v_last>now()-interval '45 seconds' then
   select total_active_seconds into v_total from public.marriage_social_activity where user_id=auth.uid(); return coalesce(v_total,0);
 end if;
 insert into public.marriage_social_activity(user_id,total_active_seconds,last_heartbeat_at,updated_at)
 values(auth.uid(),least(greatest(coalesce(p_active_seconds,0),0),60),now(),now())
 on conflict(user_id) do update set total_active_seconds=marriage_social_activity.total_active_seconds+least(greatest(coalesce(p_active_seconds,0),0),60),last_heartbeat_at=now(),updated_at=now()
 returning total_active_seconds into v_total;
 select level_thresholds into v_rules from public.marriage_social_settings where id=true;
 if jsonb_typeof(coalesce(v_rules,'[]'::jsonb))='array' then
   select coalesce(max((r->>'level')::integer),0) into v_level
   from jsonb_array_elements(coalesce(v_rules,'[]'::jsonb)) r
   where (r->>'level') ~ '^[0-9]+$' and (r->>'hours') ~ '^[0-9]+([.][0-9]+)?$'
   and v_total >= ((r->>'hours')::numeric*3600);
 end if;
 if v_level>0 then
   insert into public.marriage_social_inventory(user_id,item_id,source,expires_at)
   select auth.uid(),c.id,'level',case when c.duration_days is null then null else now()+make_interval(days=>c.duration_days) end
   from public.marriage_social_inventory_catalog c
   where c.active=true and c.level_required<=v_level
   on conflict(user_id,item_id) where source='level' and gifted_to is null do nothing;
 end if;
 return v_total;
end; $$;
revoke all on function public.marriage_social_heartbeat(integer) from public,anon;
grant execute on function public.marriage_social_heartbeat(integer) to authenticated;

create or replace function public.marriage_social_equip_item(p_inventory_id uuid,p_equipped boolean,p_display boolean default true)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_category text; v_vip boolean; v_expires timestamptz;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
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

create or replace function public.marriage_social_get_public_cosmetics(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_items jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved')
 or not exists(select 1 from public.marriage_members where user_id=p_user_id and status='approved') then raise exception 'غير مصرح'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('name',c.name,'category',c.category,'visual',c.visual)), '[]'::jsonb) into v_items
 from public.marriage_social_inventory i join public.marriage_social_inventory_catalog c on c.id=i.item_id
 where i.user_id=p_user_id and i.equipped=true and i.display_on_profile=true and c.active=true
 and (i.expires_at is null or i.expires_at>now())
 and (not c.vip_only or public.marriage_social_is_vip(p_user_id));
 return v_items;
end; $$;
revoke all on function public.marriage_social_get_public_cosmetics(uuid) from public,anon;
grant execute on function public.marriage_social_get_public_cosmetics(uuid) to authenticated;
