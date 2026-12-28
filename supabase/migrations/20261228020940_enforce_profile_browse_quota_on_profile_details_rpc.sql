
CREATE OR REPLACE FUNCTION private.marriage_social_get_profile_details_internal(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_visibility text;
  v_fields jsonb := '{}'::jsonb;
  v_all jsonb := '{}'::jsonb;
  v_result jsonb := '{}'::jsonb;
  v_key text;
  v_audience text;
  v_global_ok boolean := false;
  v_field_ok boolean := false;
  v_is_follower boolean := false;
  v_is_connection boolean := false;
  v_is_vip boolean := false;
begin
  if v_uid is null or not exists(
    select 1 from public.marriage_members
    where user_id=v_uid and status='approved'
  ) then raise exception 'العضوية غير مفعّلة'; end if;
  if p_user_id is null or not exists(
    select 1 from public.marriage_members
    where user_id=p_user_id and status='approved'
  ) then raise exception 'الملف الشخصي غير متاح'; end if;

  select coalesce(profile_visibility,'members'),coalesce(field_visibility,'{}'::jsonb)
  into v_visibility,v_fields
  from public.marriage_social_profile_privacy
  where user_id=p_user_id;
  if not found then v_visibility:='members';v_fields:='{}'::jsonb;end if;

  select exists(
    select 1 from public.marriage_social_follows
    where follower_id=v_uid and followed_id=p_user_id
  ) into v_is_follower;

  select exists(
    select 1 from public.marriage_contact_requests
    where status='accepted'
      and ((sender_id=v_uid and recipient_id=p_user_id)
        or (sender_id=p_user_id and recipient_id=v_uid))
  ) into v_is_connection;

  v_is_vip := public.marriage_social_has_feature(v_uid,'vip_profile_details');

  select jsonb_strip_nulls(jsonb_build_object(
    'age',d.age,'city',d.city,
    'occupation',d.occupation,'education_level',d.education_level,
    'education_specialty',d.education_specialty,'marital_status',d.marital_status,
    'hobbies',to_jsonb(d.hobbies),'religion',d.religion,'profile_bio',d.profile_bio,
    'residence_country',d.residence_country,'residence_city',d.residence_city,
    'origin_city',d.origin_city,'height_cm',d.height_cm,'weight_kg',d.weight_kg,
    'wants_children',d.wants_children,'has_children',d.has_children,
    'smoking_status',d.smoking_status,
    'annual_income_range',case when d.share_income then d.annual_income_range else null end,
    'financial_level',d.financial_level
  )) into v_all
  from private.marriage_member_profile_details d
  where d.user_id=p_user_id;
  v_all:=coalesce(v_all,'{}'::jsonb);

  if v_uid=p_user_id then
    return jsonb_build_object(
      'details',v_all,'visibility',v_visibility,'field_visibility',v_fields
    );
  end if;

  v_global_ok:=case v_visibility
    when 'members' then true
    when 'followers' then v_is_follower
    when 'connections' then v_is_connection
    when 'vip' then v_is_vip
    else false
  end;
  if not v_global_ok then
    return jsonb_build_object('details','{}'::jsonb);
  end if;

  for v_key in select jsonb_object_keys(v_all) loop
    v_audience:=coalesce(v_fields->>v_key,'private');
    v_field_ok:=case v_audience
      when 'members' then true
      when 'followers' then v_is_follower
      when 'connections' then v_is_connection
      when 'vip' then v_is_vip
      else false
    end;
    if v_field_ok then
      v_result:=v_result || jsonb_build_object(v_key,v_all->v_key);
    end if;
  end loop;
  return jsonb_build_object('details',v_result);
end;
$function$
;
revoke all on function private.marriage_social_get_profile_details_internal(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.marriage_social_record_profile_view(p_profile_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_day date := (now() at time zone 'UTC')::date;
  v_used integer := 0;
  v_already_viewed boolean := false;
begin
  if auth.uid() is null or not exists(
    select 1 from public.marriage_members where user_id=auth.uid() and status='approved'
  ) then raise exception 'يجب تسجيل الدخول بعضوية مفعّلة'; end if;

  if p_profile_id is null or p_profile_id=auth.uid() or not exists(
    select 1 from public.marriage_members where user_id=p_profile_id and status='approved'
  ) then return false; end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':profile-browse:'||v_day::text,0));

  select exists(
    select 1 from public.marriage_social_profile_view_events
    where viewer_id=auth.uid() and profile_id=p_profile_id and view_day=v_day
  ) into v_already_viewed;

  if not public.marriage_social_has_feature(auth.uid(),'browse_profiles') and not v_already_viewed then
    select count(*)::integer into v_used
    from public.marriage_social_profile_view_events
    where viewer_id=auth.uid() and view_day=v_day;
    if v_used>=5 then
      raise exception 'وصلت إلى حد تصفح 5 ملفات يومياً للعضوية العادية. فعّل VIP لتصفح الملفات بلا حدود.';
    end if;
  end if;

  insert into public.marriage_social_profile_view_events(viewer_id,profile_id,view_day)
  values(auth.uid(),p_profile_id,v_day)
  on conflict(viewer_id,profile_id,view_day) do update
    set viewed_at=now(),view_count=case when public.marriage_social_profile_view_events.viewed_at<now()-interval '30 minutes' then public.marriage_social_profile_view_events.view_count+1 else public.marriage_social_profile_view_events.view_count end;

  insert into public.marriage_social_profile_views(profile_owner_id,viewer_id)
  values(p_profile_id,auth.uid())
  on conflict(profile_owner_id,viewer_id) do update
    set last_viewed_at=now(),
        view_count=case when public.marriage_social_profile_views.last_viewed_at<now()-interval '30 minutes' then public.marriage_social_profile_views.view_count+1 else public.marriage_social_profile_views.view_count end;

  return true;
end;
$function$
;
revoke all on function public.marriage_social_record_profile_view(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.marriage_social_get_profile_details(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is not null and p_user_id is not null and p_user_id<>v_uid then
  perform public.marriage_social_record_profile_view(p_user_id);
 end if;
 return private.marriage_social_get_profile_details_internal(p_user_id);
end;
$function$
;
revoke all on function public.marriage_social_get_profile_details(uuid) from public,anon;
grant execute on function public.marriage_social_get_profile_details(uuid) to authenticated;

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
    select private.marriage_social_get_profile_details_internal(m.user_id)->'details' as details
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
