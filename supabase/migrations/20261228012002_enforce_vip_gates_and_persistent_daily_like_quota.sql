-- Enforce VIP-only social features outside the temporary test-access exception.
-- Keep an immutable quota ledger so unliking cannot refund a free daily like.
create table if not exists public.marriage_social_quota_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action_key text not null check (action_key in ('like')),
  created_at timestamptz not null default now()
);
create index if not exists marriage_social_quota_events_user_action_time_idx
  on public.marriage_social_quota_events(user_id, action_key, created_at desc);
alter table public.marriage_social_quota_events enable row level security;
revoke all on public.marriage_social_quota_events from anon, authenticated;

insert into public.marriage_social_quota_events(user_id, action_key, created_at)
select l.user_id, 'like', l.created_at
from public.marriage_social_likes l
where l.created_at >= date_trunc('day', now());

create or replace function public.marriage_social_feature_allowed(p_feature text, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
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
    return public.marriage_social_is_vip(p_user_id);
  end if;
  if s.trial_enabled and now() between s.trial_started_at and s.trial_ends_at then
    return true;
  end if;
  return public.marriage_social_is_vip(p_user_id);
end;
$function$;

create or replace function public.marriage_social_toggle_like(p_post_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare
  v_author uuid;
  v_uid uuid := auth.uid();
  v_is_vip boolean := false;
  v_test boolean := false;
  v_used integer := 0;
begin
  if v_uid is null or not exists (
    select 1 from public.marriage_members m
    where m.user_id = v_uid and m.status = 'approved'
  ) then raise exception 'العضوية غير مفعّلة'; end if;
  select author_id into v_author
  from public.marriage_social_posts
  where id = p_post_id and status = 'published'
    and (post_type = 'post' or expires_at > now());
  if v_author is null then raise exception 'المنشور غير متاح'; end if;
  perform pg_advisory_xact_lock(
    hashtextextended(v_uid::text || ':social-likes:' || date_trunc('day', now())::text, 0)
  );
  if exists (
    select 1 from public.marriage_social_likes
    where post_id = p_post_id and user_id = v_uid
  ) then
    delete from public.marriage_social_likes
    where post_id = p_post_id and user_id = v_uid;
    return false;
  end if;
  v_is_vip := public.marriage_social_is_vip(v_uid);
  v_test := public.marriage_social_is_test_mode();
  if not v_is_vip and not v_test then
    select count(*)::integer into v_used
    from public.marriage_social_quota_events
    where user_id = v_uid and action_key = 'like'
      and created_at >= date_trunc('day', now());
    if v_used >= 5 then
      raise exception 'وصلت إلى الحد اليومي للإعجابات المجانية (5 إعجابات). فعّل VIP للاستمتاع بإعجابات أكثر.';
    end if;
  end if;
  insert into public.marriage_social_likes(post_id, user_id)
  values (p_post_id, v_uid)
  on conflict do nothing;
  if not v_is_vip and not v_test then
    insert into public.marriage_social_quota_events(user_id, action_key)
    values (v_uid, 'like');
  end if;
  if v_author <> v_uid then
    insert into public.marriage_social_notifications(recipient_id, actor_id, kind, entity_id, body)
    values (v_author, v_uid, 'like', p_post_id, 'أعجب بمنشورك');
  end if;
  return true;
end;
$function$;

revoke all on function public.marriage_social_feature_allowed(text, uuid) from public, anon;
grant execute on function public.marriage_social_feature_allowed(text, uuid) to authenticated;
revoke all on function public.marriage_social_toggle_like(uuid) from public, anon;
grant execute on function public.marriage_social_toggle_like(uuid) to authenticated;
