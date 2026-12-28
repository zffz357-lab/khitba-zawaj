
create table if not exists public.marriage_social_profile_privacy (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profile_visibility text not null default 'members'
    check (profile_visibility in ('members','followers','connections','private')),
  field_visibility jsonb not null default '{}'::jsonb
    check (jsonb_typeof(field_visibility) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.marriage_social_profile_privacy enable row level security;
revoke all on public.marriage_social_profile_privacy from anon, authenticated;

create or replace function public.marriage_social_save_profile(
  p_details jsonb,
  p_visibility text,
  p_field_visibility jsonb
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $function$
declare
  v_key text;
  v_value text;
  v_allowed text[] := array[
    'age','city','occupation','education_level','education_specialty',
    'marital_status','hobbies','religion','profile_bio','residence_country',
    'residence_city','origin_city','height_cm','weight_kg','wants_children',
    'has_children','smoking_status','annual_income_range','financial_level'
  ];
begin
  if auth.uid() is null or not exists(
    select 1 from public.marriage_members
    where user_id=auth.uid() and status='approved'
  ) then raise exception 'العضوية غير مفعّلة'; end if;

  if p_visibility not in ('members','followers','connections','private') then
    raise exception 'إعداد خصوصية الملف غير صالح';
  end if;
  if jsonb_typeof(coalesce(p_field_visibility,'{}'::jsonb)) <> 'object' then
    raise exception 'إعدادات خصوصية الحقول غير صالحة';
  end if;
  for v_key,v_value in select key,value from jsonb_each_text(coalesce(p_field_visibility,'{}'::jsonb)) loop
    if not (v_key = any(v_allowed)) or v_value not in ('members','followers','connections','private') then
      raise exception 'إعداد خصوصية أحد الحقول غير صالح';
    end if;
  end loop;

  if p_details is not null then
    perform public.marriage_save_my_profile_details_v2(p_details);
  end if;

  insert into public.marriage_social_profile_privacy(user_id,profile_visibility,field_visibility,updated_at)
  values(auth.uid(),p_visibility,coalesce(p_field_visibility,'{}'::jsonb),now())
  on conflict(user_id) do update set
    profile_visibility=excluded.profile_visibility,
    field_visibility=excluded.field_visibility,
    updated_at=now();
  return true;
end;
$function$;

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
    'age',d.age,'city',coalesce(d.city,d.residence_city),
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

revoke all on function public.marriage_social_save_profile(jsonb,text,jsonb) from public, anon;
grant execute on function public.marriage_social_save_profile(jsonb,text,jsonb) to authenticated;
revoke all on function public.marriage_social_get_profile_details(uuid) from public, anon;
grant execute on function public.marriage_social_get_profile_details(uuid) to authenticated;
