create table if not exists public.marriage_social_achievements (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 name text not null,
 description text not null default '',
 level_required integer not null default 1 check(level_required>=1),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.marriage_social_member_achievements (
 user_id uuid not null references public.marriage_members(user_id) on delete cascade,
 achievement_id uuid not null references public.marriage_social_achievements(id) on delete cascade,
 awarded_at timestamptz not null default now(),
 source text not null default 'level',
 primary key(user_id,achievement_id)
);
alter table public.marriage_social_achievements enable row level security;
alter table public.marriage_social_member_achievements enable row level security;
revoke all on public.marriage_social_achievements,public.marriage_social_member_achievements from public,anon,authenticated;
grant select on public.marriage_social_achievements,public.marriage_social_member_achievements to authenticated;
grant insert,update,delete on public.marriage_social_inventory_catalog to authenticated;
grant insert,update,delete on public.marriage_social_achievements to authenticated;

drop policy if exists marriage_social_catalog_admin on public.marriage_social_inventory_catalog;
create policy marriage_social_catalog_admin on public.marriage_social_inventory_catalog for all to authenticated
using(public.marriage_is_admin()) with check(public.marriage_is_admin());
drop policy if exists marriage_social_achievements_read on public.marriage_social_achievements;
create policy marriage_social_achievements_read on public.marriage_social_achievements for select to authenticated
using(active or public.marriage_is_admin());
drop policy if exists marriage_social_achievements_admin on public.marriage_social_achievements;
create policy marriage_social_achievements_admin on public.marriage_social_achievements for all to authenticated
using(public.marriage_is_admin()) with check(public.marriage_is_admin());
drop policy if exists marriage_social_member_achievements_read on public.marriage_social_member_achievements;
create policy marriage_social_member_achievements_read on public.marriage_social_member_achievements for select to authenticated
using(user_id=(select auth.uid()) or public.marriage_is_admin());

insert into public.marriage_social_achievements(code,name,description,level_required) values
('first-steps','خطوات أولى','بدأت رحلتك داخل المجتمع.',1),
('active-member','عضو نشيط','وصلت إلى مستوى متقدم من النشاط.',5),
('community-veteran','مخضرم المجتمع','أصبحت من الأعضاء القدامى.',20),
('community-distinguished','عضو مميز','حققت مستوى مميزاً في المجتمع.',30)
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
   insert into public.marriage_social_member_achievements(user_id,achievement_id,source)
   select auth.uid(),a.id,'level' from public.marriage_social_achievements a
   where a.active=true and a.level_required<=v_level
   on conflict(user_id,achievement_id) do nothing;
 end if;
 return v_total;
end; $$;
revoke all on function public.marriage_social_heartbeat(integer) from public,anon;
grant execute on function public.marriage_social_heartbeat(integer) to authenticated;
