CREATE OR REPLACE FUNCTION public.marriage_social_heartbeat(p_active_seconds integer)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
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
     and (not c.vip_only or public.marriage_social_is_vip(auth.uid()))
     and (c.required_vip_feature is null or public.marriage_social_has_feature(auth.uid(),c.required_vip_feature))
   on conflict(user_id,item_id) where source='level' and gifted_to is null do nothing;
   insert into public.marriage_social_member_achievements(user_id,achievement_id,source)
   select auth.uid(),a.id,'level' from public.marriage_social_achievements a
   where a.active=true and a.level_required<=v_level
   on conflict(user_id,achievement_id) do nothing;
 end if;
 return v_total;
end; $function$
;
revoke all on function public.marriage_social_heartbeat(integer) from public,anon;
grant execute on function public.marriage_social_heartbeat(integer) to authenticated;
