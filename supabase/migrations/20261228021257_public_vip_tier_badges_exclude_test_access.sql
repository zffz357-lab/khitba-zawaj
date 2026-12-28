
CREATE OR REPLACE FUNCTION public.marriage_social_get_public_vip_tier(p_user_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then
  raise exception 'يجب تسجيل الدخول بعضوية مفعّلة';
 end if;
 if p_user_id is null or not exists(select 1 from public.marriage_members where user_id=p_user_id and status='approved') then return null; end if;
 return (
  select p.tier
  from public.marriage_vip_subscriptions s
  join public.marriage_vip_packages p on p.id=s.package_id
  join public.marriage_members m on m.user_id=s.user_id
  where s.user_id=p_user_id
    and ((m.gender='male' and m.vip_women_access=true) or (m.gender='female' and m.vip_men_access=true))
    and p.audience=m.gender
    and s.active=true
    and s.payment_status in ('paid','waived')
    and s.starts_at<=now()
    and s.ends_at>now()
  order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 0 end desc
  limit 1
 );
end;
$function$
;
revoke all on function public.marriage_social_get_public_vip_tier(uuid) from public,anon;
grant execute on function public.marriage_social_get_public_vip_tier(uuid) to authenticated;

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
    public.marriage_social_get_public_vip_tier(m.user_id)='royal'
  from public.marriage_members m
  left join public.marriage_member_profiles mp on mp.user_id=m.user_id
  cross join lateral (
    select private.marriage_social_get_profile_details_internal(m.user_id)->'details' as details
  ) d
  where m.status='approved'
    and m.user_id<>auth.uid()
    and (p_gender is null or m.gender=p_gender)
    and (p_age_min is null or nullif(d.details->>'age','')::integer>=p_age_min)
    and (p_age_max is null or nullif(d.details->>'age','')::integer<=p_age_max)
    and (coalesce(p_city,'')='' or coalesce(d.details->>'city','') ilike '%'||btrim(p_city)||'%')
  order by public.marriage_social_get_public_vip_tier(m.user_id)='royal' desc,m.created_at desc
  limit v_limit;
end;
$function$
;
revoke all on function public.marriage_social_search_profiles(text,integer,integer,text,integer) from public,anon;
grant execute on function public.marriage_social_search_profiles(text,integer,integer,text,integer) to authenticated;
