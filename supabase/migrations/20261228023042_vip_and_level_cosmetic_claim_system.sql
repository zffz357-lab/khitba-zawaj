CREATE OR REPLACE FUNCTION public.marriage_social_claim_inventory_item(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
 v_uid uuid:=auth.uid();
 v_item public.marriage_social_inventory_catalog%rowtype;
 v_hours numeric:=0;
 v_level integer:=1;
 v_rules jsonb:='[]'::jsonb;
 v_inventory_id uuid;
begin
 if v_uid is null or not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') then
  raise exception 'العضوية غير مفعّلة';
 end if;
 if nullif(btrim(p_code),'') is null then raise exception 'المقتنى غير محدد'; end if;
 select * into v_item from public.marriage_social_inventory_catalog where code=btrim(p_code) and active=true;
 if not found then raise exception 'هذا المقتنى غير متاح حالياً'; end if;

 select coalesce(total_active_seconds,0)::numeric/3600 into v_hours
 from public.marriage_social_activity where user_id=v_uid;
 v_hours:=coalesce(v_hours,0);
 select coalesce(level_thresholds,'[]'::jsonb) into v_rules from public.marriage_social_settings where id=true;
 if jsonb_typeof(v_rules)<>'array' then v_rules:='[]'::jsonb; end if;
 select coalesce(max((r->>'level')::integer),1) into v_level
 from jsonb_array_elements(v_rules) r
 where coalesce((r->>'hours')::numeric,0)<=v_hours;

 if v_level<coalesce(v_item.level_required,1) then
  raise exception 'تحتاج إلى المستوى % لفتح هذا المقتنى',v_item.level_required;
 end if;
 if v_item.vip_only and not public.marriage_social_has_feature(v_uid,'vip_profile_details') then
  raise exception 'هذا المقتنى حصري لأعضاء VIP. فعّل باقتك لفتحه.';
 end if;
 if v_item.required_vip_feature is not null and not public.marriage_social_has_feature(v_uid,v_item.required_vip_feature) then
  raise exception 'هذا المقتنى متاح ضمن باقة VIP أعلى.';
 end if;

 perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':inventory:'||v_item.id::text,0));
 if exists(select 1 from public.marriage_social_inventory i
   where i.user_id=v_uid and i.item_id=v_item.id
     and (i.expires_at is null or i.expires_at>now())) then
  raise exception 'هذا المقتنى موجود في خزانة حسابك بالفعل';
 end if;

 insert into public.marriage_social_inventory(user_id,item_id,source,expires_at,equipped,display_on_profile)
 values(v_uid,v_item.id,case when v_item.vip_only or v_item.required_vip_feature is not null then 'vip' else 'level' end,
   case when v_item.duration_days is null then null else now()+make_interval(days=>v_item.duration_days) end,false,false)
 returning id into v_inventory_id;
 return v_inventory_id;
end;
$function$
;
revoke all on function public.marriage_social_claim_inventory_item(text) from public,anon;
grant execute on function public.marriage_social_claim_inventory_item(text) to authenticated;

update public.marriage_social_settings
set level_thresholds='[{"level":1,"hours":0},{"level":2,"hours":3},{"level":3,"hours":8},{"level":5,"hours":20},{"level":10,"hours":50},{"level":20,"hours":120},{"level":30,"hours":250}]'::jsonb,
    updated_at=now()
where id=true and (level_thresholds is null or level_thresholds='[]'::jsonb);
