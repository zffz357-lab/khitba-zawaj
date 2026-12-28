-- Keep an immutable event ledger so unliking and reliking cannot reset the free daily quota.
create table if not exists public.marriage_social_like_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.marriage_members(user_id) on delete cascade,
  post_id uuid not null references public.marriage_social_posts(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists marriage_social_like_events_user_day_idx
  on public.marriage_social_like_events(user_id,created_at desc);
alter table public.marriage_social_like_events enable row level security;
revoke all on public.marriage_social_like_events from public,anon,authenticated;

create or replace function public.marriage_social_toggle_like(p_post_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare
  v_author uuid;
  v_uid uuid := auth.uid();
  v_is_vip boolean := false;
  v_test boolean := false;
  v_used integer := 0;
begin
  if v_uid is null or not exists(select 1 from public.marriage_members m where m.user_id=v_uid and m.status='approved') then
    raise exception 'العضوية غير مفعّلة';
  end if;
  select author_id into v_author from public.marriage_social_posts
  where id=p_post_id and status='published' and (post_type='post' or expires_at>now());
  if v_author is null then raise exception 'المنشور غير متاح'; end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':social-likes:' || date_trunc('day',now())::text,0)
  );
  if exists(select 1 from public.marriage_social_likes where post_id=p_post_id and user_id=v_uid) then
    delete from public.marriage_social_likes where post_id=p_post_id and user_id=v_uid;
    return false;
  end if;
  v_is_vip:=public.marriage_social_is_vip(v_uid);
  v_test:=public.marriage_social_is_test_mode();
  if not v_is_vip and not v_test then
    select count(*)::integer into v_used from public.marriage_social_like_events
    where user_id=v_uid and created_at>=date_trunc('day',now());
    if v_used>=5 then
      raise exception 'وصلت إلى الحد اليومي للإعجابات المجانية (5 إعجابات). فعّل VIP للاستمتاع بإعجابات أكثر.';
    end if;
  end if;
  insert into public.marriage_social_like_events(user_id,post_id) values(v_uid,p_post_id);
  insert into public.marriage_social_likes(post_id,user_id) values(p_post_id,v_uid) on conflict do nothing;
  if v_author<>v_uid then
    insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
    values(v_author,v_uid,'like',p_post_id,'أعجب بمنشورك');
  end if;
  return true;
end;
$function$;
revoke all on function public.marriage_social_toggle_like(uuid) from public,anon;
grant execute on function public.marriage_social_toggle_like(uuid) to authenticated;
