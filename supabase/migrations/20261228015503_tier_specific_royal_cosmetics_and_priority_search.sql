
alter table public.marriage_social_inventory_catalog add column if not exists required_vip_feature text;
alter table public.marriage_social_inventory_catalog drop constraint if exists marriage_social_inventory_catalog_required_vip_feature_check;
alter table public.marriage_social_inventory_catalog add constraint marriage_social_inventory_catalog_required_vip_feature_check
 check (required_vip_feature is null or required_vip_feature in ('exclusive_cosmetics','priority_profile','advanced_search'));
create unique index if not exists marriage_social_inventory_catalog_code_uidx on public.marriage_social_inventory_catalog(code);
CREATE OR REPLACE FUNCTION public.marriage_social_has_feature(p_user_id uuid, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_member public.marriage_members%rowtype;
begin
  if auth.uid() is null or p_user_id is null then return false; end if;
  if p_user_id <> auth.uid() and p_feature not in ('priority_profile','exclusive_cosmetics') and not public.marriage_is_admin() then return false; end if;
  if exists(select 1 from public.marriage_social_test_access t
    where t.user_id=p_user_id and t.expires_at>now()) then return true; end if;
  select * into v_member from public.marriage_members
  where user_id=p_user_id and status='approved';
  if not found then return false; end if;
  return exists(
    select 1
    from public.marriage_vip_subscriptions s
    left join public.marriage_vip_packages p on p.id=s.package_id
    where s.user_id=p_user_id and s.active=true
      and s.payment_status in ('paid','waived')
      and s.starts_at<=now() and s.ends_at>now()
      and s.audience=case when v_member.gender='male' then 'male' else 'female' end
      and ((v_member.gender='male' and v_member.vip_women_access)
        or (v_member.gender='female' and v_member.vip_men_access))
      and (s.package_id is null or coalesce((p.feature_flags->>p_feature)::boolean,false))
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.marriage_social_equip_item(p_inventory_id uuid, p_equipped boolean, p_display boolean DEFAULT true)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_category text; v_vip boolean; v_expires timestamptz; v_required_feature text;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select c.category,c.vip_only,i.expires_at,c.required_vip_feature into v_category,v_vip,v_expires,v_required_feature
 from public.marriage_social_inventory i join public.marriage_social_inventory_catalog c on c.id=i.item_id
 where i.id=p_inventory_id and i.user_id=auth.uid();
 if v_category is null then raise exception 'المقتنى غير موجود في خزانتك'; end if;
 if v_expires is not null and v_expires<=now() then raise exception 'انتهت صلاحية هذا المقتنى'; end if;
 if v_vip and not public.marriage_social_is_vip(auth.uid()) then raise exception 'هذا المقتنى محفوظ بالخزانة ويتطلب VIP لاستخدامه'; end if;
 if v_required_feature is not null and not public.marriage_social_has_feature(auth.uid(),v_required_feature) then raise exception 'هذا المقتنى حصري لباقة VIP أعلى'; end if;
 if p_equipped then
   update public.marriage_social_inventory i set equipped=false
   from public.marriage_social_inventory_catalog c
   where i.item_id=c.id and i.user_id=auth.uid() and c.category=v_category;
 end if;
 update public.marriage_social_inventory set equipped=p_equipped,display_on_profile=p_display where id=p_inventory_id and user_id=auth.uid();
 return true;
end; $function$
;
CREATE OR REPLACE FUNCTION public.marriage_social_get_public_cosmetics_batch(p_user_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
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
       and (not c.vip_only or public.marriage_social_is_vip(m.user_id))
       and (c.required_vip_feature is null or public.marriage_social_has_feature(m.user_id,c.required_vip_feature))), '[]'::jsonb) as items
   from public.marriage_members m
   where m.user_id=any(coalesce(p_user_ids,'{}'::uuid[])) and m.status='approved'
 ) u;
 return v_result;
end; $function$
;
drop function if exists public.marriage_social_search_profiles(text,integer,integer,text,integer);
CREATE OR REPLACE FUNCTION public.marriage_social_search_profiles(p_gender text DEFAULT NULL::text, p_age_min integer DEFAULT NULL::integer, p_age_max integer DEFAULT NULL::integer, p_city text DEFAULT NULL::text, p_limit integer DEFAULT 20)
 RETURNS TABLE(user_id uuid, nickname text, avatar text, gender text, age integer, city text, occupation text, profile_bio text, priority boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth', 'pg_temp'
AS $function$
declare v_limit integer:=least(greatest(coalesce(p_limit,20),1),30);
begin
  if auth.uid() is null or not exists(
    select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'
  ) then raise exception 'يجب تسجيل الدخول بعضوية مفعّلة'; end if;
  if not public.marriage_social_has_feature(auth.uid(),'advanced_search') then
    raise exception 'البحث المتقدم متاح ضمن باقات VIP الذهبي والملكي';
  end if;
  if p_gender is not null and p_gender not in ('male','female') then raise exception 'فلتر الجنس غير صالح'; end if;
  if p_age_min is not null and p_age_min not between 18 and 100 then raise exception 'العمر الأدنى غير صالح'; end if;
  if p_age_max is not null and p_age_max not between 18 and 100 then raise exception 'العمر الأعلى غير صالح'; end if;
  if p_age_min is not null and p_age_max is not null and p_age_min>p_age_max then raise exception 'نطاق العمر غير صحيح'; end if;
  if length(coalesce(p_city,''))>60 then raise exception 'اسم المحافظة طويل جداً'; end if;

  return query
  select m.user_id,
    coalesce(mp.nickname,'عضو زواج بوك'),
    coalesce(mp.avatar,'👤'),
    m.gender,
    nullif(d.details->>'age','')::integer,
    d.details->>'city',
    d.details->>'occupation',
    d.details->>'profile_bio',
    public.marriage_social_has_feature(m.user_id,'priority_profile')
  from public.marriage_members m
  left join public.marriage_member_profiles mp on mp.user_id=m.user_id
  cross join lateral (
    select public.marriage_social_get_profile_details(m.user_id)->'details' as details
  ) d
  where m.status='approved'
    and m.user_id<>auth.uid()
    and (p_gender is null or m.gender=p_gender)
    and (p_age_min is null or nullif(d.details->>'age','')::integer>=p_age_min)
    and (p_age_max is null or nullif(d.details->>'age','')::integer<=p_age_max)
    and (coalesce(p_city,'')='' or coalesce(d.details->>'city','') ilike '%'||btrim(p_city)||'%')
  order by public.marriage_social_has_feature(m.user_id,'priority_profile') desc,m.created_at desc
  limit v_limit;
end;
$function$
;
revoke all on function public.marriage_social_search_profiles(text,integer,integer,text,integer) from public,anon;
grant execute on function public.marriage_social_search_profiles(text,integer,integer,text,integer) to authenticated;
insert into public.marriage_social_inventory_catalog
 (code,name,category,level_required,vip_only,visual,active,giftable,required_vip_feature)
values
 ('vip-silver-frame','إطار VIP فضي','avatar_frame',1,true,'{"tone":"silver","frame":"silver"}',true,false,null),
 ('vip-gold-name','لون الاسم الذهبي','name_color',1,true,'{"color":"#d6ad55"}',true,false,null),
 ('vip-gold-glow','وهج الاسم الذهبي','glow',1,true,'{"tone":"gold"}',true,false,'advanced_search'),
 ('vip-royal-frame','إطار ملكي متوهج','avatar_frame',1,true,'{"tone":"royal","frame":"royal"}',true,false,'exclusive_cosmetics'),
 ('vip-royal-crown','تاج VIP الملكي','crown',1,true,'{"tone":"royal","crown":"royal"}',true,false,'exclusive_cosmetics'),
 ('vip-royal-glow','هالة ملكية للاسم','glow',1,true,'{"tone":"royal"}',true,false,'exclusive_cosmetics')
on conflict(code) do nothing;
