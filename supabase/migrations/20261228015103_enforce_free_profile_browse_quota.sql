
create table if not exists public.marriage_social_profile_view_events (
 viewer_id uuid not null references public.marriage_members(user_id) on delete cascade,
 profile_id uuid not null references public.marriage_members(user_id) on delete cascade,
 view_day date not null default ((now() at time zone 'UTC')::date),
 viewed_at timestamptz not null default now(),
 view_count integer not null default 1 check(view_count>0),
 primary key(viewer_id,profile_id,view_day),
 check(viewer_id<>profile_id)
);
create index if not exists marriage_social_profile_view_events_viewer_day_idx on public.marriage_social_profile_view_events(viewer_id,view_day);
create index if not exists marriage_social_profile_view_events_profile_idx on public.marriage_social_profile_view_events(profile_id);
alter table public.marriage_social_profile_view_events enable row level security;
revoke all on public.marriage_social_profile_view_events from anon,authenticated;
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
    set viewed_at=now(),view_count=public.marriage_social_profile_view_events.view_count+1;

  insert into public.marriage_social_profile_views(profile_owner_id,viewer_id)
  values(p_profile_id,auth.uid())
  on conflict(profile_owner_id,viewer_id) do update
    set last_viewed_at=now(),
        view_count=public.marriage_social_profile_views.view_count+1;

  return true;
end;
$function$
;
revoke all on function public.marriage_social_record_profile_view(uuid) from public,anon;
grant execute on function public.marriage_social_record_profile_view(uuid) to authenticated;
