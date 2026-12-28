
create or replace function public.marriage_social_get_profile_details(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $function$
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
      else false
    end;
    if v_field_ok then
      v_result:=v_result || jsonb_build_object(v_key,v_all->v_key);
    end if;
  end loop;
  return jsonb_build_object('details',v_result);
end;
$function$;
revoke all on function public.marriage_social_get_profile_details(uuid) from public, anon;
grant execute on function public.marriage_social_get_profile_details(uuid) to authenticated;
