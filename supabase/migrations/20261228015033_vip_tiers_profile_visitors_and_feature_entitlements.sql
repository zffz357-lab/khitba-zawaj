
alter table public.marriage_vip_packages
  add column if not exists tier text not null default 'silver',
  add column if not exists description text not null default '',
  add column if not exists feature_flags jsonb not null default
    '{"publish_text":true,"publish_media":true,"stories":true,"comments":true,"follow":true,"browse_profiles":true,"profile_visitors":true,"vip_profile_details":true,"view_vip_listings":true,"advanced_search":false,"priority_profile":false,"exclusive_cosmetics":false}'::jsonb,
  add column if not exists sort_order integer not null default 100;
alter table public.marriage_vip_packages drop constraint if exists marriage_vip_packages_tier_check;
alter table public.marriage_vip_packages add constraint marriage_vip_packages_tier_check check (tier in ('silver','gold','royal'));
create unique index if not exists marriage_vip_packages_audience_tier_duration_uidx on public.marriage_vip_packages(audience,tier,duration_days);

CREATE OR REPLACE FUNCTION public.marriage_social_has_feature(p_user_id uuid, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_member public.marriage_members%rowtype;
begin
  if auth.uid() is null or p_user_id is null then return false; end if;
  if p_user_id <> auth.uid() and not public.marriage_is_admin() then return false; end if;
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
revoke all on function public.marriage_social_has_feature(uuid,text) from public,anon;
grant execute on function public.marriage_social_has_feature(uuid,text) to authenticated;
CREATE OR REPLACE FUNCTION public.marriage_social_feature_allowed(p_feature text, p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  s public.marriage_social_settings%rowtype;
  t public.marriage_social_test_access%rowtype;
begin
  select * into t from public.marriage_social_test_access
  where user_id = p_user_id and expires_at > now();
  if found then
    return case p_feature
      when 'publish_text' then t.allow_publish_text
      when 'publish_media' then t.allow_publish_media
      when 'stories' then t.allow_stories
      when 'comments' then t.allow_comments
      when 'follow' then t.allow_follow
      else false
    end;
  end if;

  select * into s from public.marriage_social_settings where id = true;
  if s.id is null or not coalesce((s.feature_flags ->> p_feature)::boolean, false) then
    return false;
  end if;

  if p_feature in ('publish_media', 'stories', 'comments', 'follow') then
    return public.marriage_social_has_feature(p_user_id,p_feature);
  end if;

  if s.trial_enabled and now() between s.trial_started_at and s.trial_ends_at then
    return true;
  end if;
  return public.marriage_social_has_feature(p_user_id,p_feature);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.marriage_social_get_profile_details(p_user_id uuid)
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

create table if not exists public.marriage_social_profile_views (
 profile_owner_id uuid not null references public.marriage_members(user_id) on delete cascade,
 viewer_id uuid not null references public.marriage_members(user_id) on delete cascade,
 first_viewed_at timestamptz not null default now(),
 last_viewed_at timestamptz not null default now(),
 view_count integer not null default 1 check(view_count>0),
 primary key(profile_owner_id,viewer_id),
 check(profile_owner_id<>viewer_id)
);
create index if not exists marriage_social_profile_views_owner_recent_idx on public.marriage_social_profile_views(profile_owner_id,last_viewed_at desc);
create index if not exists marriage_social_profile_views_viewer_idx on public.marriage_social_profile_views(viewer_id);
alter table public.marriage_social_profile_views enable row level security;
revoke all on public.marriage_social_profile_views from anon,authenticated;

create or replace function public.marriage_social_record_profile_view(p_profile_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog,public,auth,pg_temp
as $function$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then
  raise exception 'يجب تسجيل الدخول بعضوية مفعّلة';
 end if;
 if p_profile_id is null or p_profile_id=auth.uid() or not exists(select 1 from public.marriage_members where user_id=p_profile_id and status='approved') then return false; end if;
 insert into public.marriage_social_profile_views(profile_owner_id,viewer_id) values(p_profile_id,auth.uid())
 on conflict(profile_owner_id,viewer_id) do update set last_viewed_at=now(),view_count=public.marriage_social_profile_views.view_count+1;
 return true;
end;
$function$;
CREATE OR REPLACE FUNCTION public.marriage_social_get_profile_visitors()
 RETURNS TABLE(viewer_id uuid, nickname text, avatar text, last_viewed_at timestamp with time zone, view_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
  if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then
    raise exception 'يجب تسجيل الدخول بعضوية مفعّلة';
  end if;
  if not public.marriage_social_has_feature(auth.uid(),'profile_visitors') then
    raise exception 'معرفة أسماء زوار الملف متاحة ضمن باقات VIP';
  end if;
  return query
    select v.viewer_id,coalesce(p.nickname,'عضو زواج بوك'),coalesce(p.avatar,'👤'),v.last_viewed_at,v.view_count
    from public.marriage_social_profile_views v
    join public.marriage_members m on m.user_id=v.viewer_id and m.status='approved'
    left join public.marriage_member_profiles p on p.user_id=v.viewer_id
    where v.profile_owner_id=auth.uid()
    order by v.last_viewed_at desc
    limit 100;
end;
$function$
;
revoke all on function public.marriage_social_record_profile_view(uuid) from public,anon;
revoke all on function public.marriage_social_get_profile_visitors() from public,anon;
grant execute on function public.marriage_social_record_profile_view(uuid) to authenticated;
grant execute on function public.marriage_social_get_profile_visitors() to authenticated;

with tiers as (
 select * from (values
 ('silver','فضي','مزايا VIP الأساسية: نشر وتفاعل وتصفح موسّع ومعلومات VIP في الملفات.',1,'{"publish_text":true,"publish_media":true,"stories":true,"comments":true,"follow":true,"browse_profiles":true,"profile_visitors":true,"vip_profile_details":true,"view_vip_listings":true,"advanced_search":false,"priority_profile":false,"exclusive_cosmetics":false}'::jsonb),
 ('gold','ذهبي','كل مزايا الفضي، مع البحث المتقدم وأدوات اكتشاف أوسع.',2,'{"publish_text":true,"publish_media":true,"stories":true,"comments":true,"follow":true,"browse_profiles":true,"profile_visitors":true,"vip_profile_details":true,"view_vip_listings":true,"advanced_search":true,"priority_profile":false,"exclusive_cosmetics":false}'::jsonb),
 ('royal','ملكي','كل المزايا، مع أولوية الظهور ومقتنيات وإطارات ملكية حصرية.',3,'{"publish_text":true,"publish_media":true,"stories":true,"comments":true,"follow":true,"browse_profiles":true,"profile_visitors":true,"vip_profile_details":true,"view_vip_listings":true,"advanced_search":true,"priority_profile":true,"exclusive_cosmetics":true}'::jsonb)
 ) as t(tier,tier_name,description,rank,features)
),durations as (select * from (values (30,'شهر'),(90,'3 أشهر'),(180,'6 أشهر'),(365,'سنة')) d(days,label)),
audiences as (select * from (values ('male','للرجال'),('female','للنساء')) a(audience,label))
insert into public.marriage_vip_packages(audience,name,duration_days,price,currency,active,tier,description,feature_flags,sort_order)
select a.audience,'VIP '||t.tier_name||' · '||d.label,d.days,0,'SYP',false,t.tier,t.description,t.features,t.rank*1000+d.days
from audiences a cross join tiers t cross join durations d
on conflict(audience,tier,duration_days) do nothing;
