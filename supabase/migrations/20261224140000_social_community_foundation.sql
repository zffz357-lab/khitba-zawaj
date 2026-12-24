-- Premium social community foundation
create table if not exists public.marriage_social_settings (
  id boolean primary key default true check (id),
  trial_enabled boolean not null default true,
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '7 days'),
  feature_flags jsonb not null default '{"comments":true,"follow":true,"publish_text":true,"publish_media":true,"stories":true}'::jsonb,
  daily_story_limit integer not null default 3 check (daily_story_limit between 1 and 20),
  max_video_seconds integer not null default 30 check (max_video_seconds between 5 and 90),
  max_media_bytes bigint not null default 15728640 check (max_media_bytes between 1048576 and 52428800),
  updated_at timestamptz not null default now()
);
insert into public.marriage_social_settings(id) values(true) on conflict(id) do nothing;

create table if not exists public.marriage_social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.marriage_members(user_id) on delete cascade,
  body text not null default '',
  media_path text,
  media_type text check(media_type is null or media_type in ('image','video')),
  post_type text not null default 'post' check(post_type in ('post','story')),
  status text not null default 'published' check(status in ('published','hidden','removed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  check (char_length(body) <= 2000),
  check ((media_path is null) or (media_type is not null)),
  check (post_type <> 'story' or expires_at is not null)
);
create index if not exists marriage_social_posts_feed_idx on public.marriage_social_posts(status,post_type,created_at desc);
create index if not exists marriage_social_posts_author_idx on public.marriage_social_posts(author_id,created_at desc);
create index if not exists marriage_social_posts_expiry_idx on public.marriage_social_posts(expires_at) where post_type='story';

create table if not exists public.marriage_social_likes (
  post_id uuid not null references public.marriage_social_posts(id) on delete cascade,
  user_id uuid not null references public.marriage_members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
create table if not exists public.marriage_social_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.marriage_social_posts(id) on delete cascade,
  author_id uuid not null references public.marriage_members(user_id) on delete cascade,
  body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  status text not null default 'published' check(status in ('published','hidden','removed'))
);
create index if not exists marriage_social_comments_post_idx on public.marriage_social_comments(post_id,created_at);
create table if not exists public.marriage_social_follows (
  follower_id uuid not null references public.marriage_members(user_id) on delete cascade,
  followed_id uuid not null references public.marriage_members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id),
  check(follower_id<>followed_id)
);
create table if not exists public.marriage_social_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.marriage_members(user_id) on delete cascade,
  actor_id uuid references public.marriage_members(user_id) on delete set null,
  kind text not null check(kind in ('like','comment','follow','gift','story','message','introduction','private_chat')),
  entity_id uuid,
  body text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists marriage_social_notifications_recipient_idx on public.marriage_social_notifications(recipient_id,created_at desc);
create table if not exists public.marriage_social_activity (
  user_id uuid primary key references public.marriage_members(user_id) on delete cascade,
  total_active_seconds bigint not null default 0 check(total_active_seconds>=0),
  last_heartbeat_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.marriage_social_inventory_catalog (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null check(category in ('name_color','crown','avatar_frame','glow','title','badge')),
  level_required integer not null default 1 check(level_required>=1),
  vip_only boolean not null default false,
  duration_days integer,
  visual jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.marriage_social_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marriage_members(user_id) on delete cascade,
  item_id uuid not null references public.marriage_social_inventory_catalog(id),
  source text not null default 'level' check(source in ('level','gift','event','admin','vip')),
  acquired_at timestamptz not null default now(),
  expires_at timestamptz,
  equipped boolean not null default false,
  display_on_profile boolean not null default true,
  gifted_to uuid references public.marriage_members(user_id) on delete set null
);
create index if not exists marriage_social_inventory_user_idx on public.marriage_social_inventory(user_id,acquired_at desc);
create table if not exists public.marriage_social_vip_gift_requests (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid not null references public.marriage_members(user_id) on delete cascade,
  recipient_id uuid not null references public.marriage_members(user_id) on delete cascade,
  package_months integer not null check(package_months in (1,3,6,12)),
  source text not null default 'member' check(source in ('member','admin')),
  payment_status text not null default 'pending' check(payment_status in ('pending','confirmed','cancelled','refunded')),
  activation_status text not null default 'pending' check(activation_status in ('pending','activated','declined')),
  admin_note text,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  check(giver_id<>recipient_id)
);
create index if not exists marriage_social_gift_recipient_idx on public.marriage_social_vip_gift_requests(recipient_id,created_at desc);

alter table public.marriage_social_settings enable row level security;
alter table public.marriage_social_posts enable row level security;
alter table public.marriage_social_likes enable row level security;
alter table public.marriage_social_comments enable row level security;
alter table public.marriage_social_follows enable row level security;
alter table public.marriage_social_notifications enable row level security;
alter table public.marriage_social_activity enable row level security;
alter table public.marriage_social_inventory_catalog enable row level security;
alter table public.marriage_social_inventory enable row level security;
alter table public.marriage_social_vip_gift_requests enable row level security;

revoke all on public.marriage_social_settings,public.marriage_social_posts,public.marriage_social_likes,public.marriage_social_comments,public.marriage_social_follows,public.marriage_social_notifications,public.marriage_social_activity,public.marriage_social_inventory_catalog,public.marriage_social_inventory,public.marriage_social_vip_gift_requests from anon,public;
grant select on public.marriage_social_settings,public.marriage_social_posts,public.marriage_social_likes,public.marriage_social_comments,public.marriage_social_follows,public.marriage_social_notifications,public.marriage_social_inventory_catalog,public.marriage_social_inventory to authenticated;
grant update(read_at) on public.marriage_social_notifications to authenticated;
grant select on public.marriage_social_activity to authenticated;
grant select on public.marriage_social_vip_gift_requests to authenticated;

drop policy if exists marriage_social_settings_read on public.marriage_social_settings;
create policy marriage_social_settings_read on public.marriage_social_settings for select to authenticated using(exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_settings_admin on public.marriage_social_settings;
create policy marriage_social_settings_admin on public.marriage_social_settings for all to authenticated using(public.marriage_is_admin()) with check(public.marriage_is_admin());

drop policy if exists marriage_social_posts_read on public.marriage_social_posts;
create policy marriage_social_posts_read on public.marriage_social_posts for select to authenticated
using(status='published' and (post_type='post' or (post_type='story' and expires_at>now()))
 and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_posts_admin on public.marriage_social_posts;
create policy marriage_social_posts_admin on public.marriage_social_posts for all to authenticated using(public.marriage_is_admin()) with check(public.marriage_is_admin());

drop policy if exists marriage_social_likes_read on public.marriage_social_likes;
create policy marriage_social_likes_read on public.marriage_social_likes for select to authenticated
using(exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_comments_read on public.marriage_social_comments;
create policy marriage_social_comments_read on public.marriage_social_comments for select to authenticated
using(status='published' and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_follows_read on public.marriage_social_follows;
create policy marriage_social_follows_read on public.marriage_social_follows for select to authenticated
using(follower_id=auth.uid() or followed_id=auth.uid() or exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_notifications_read on public.marriage_social_notifications;
create policy marriage_social_notifications_read on public.marriage_social_notifications for select to authenticated using(recipient_id=auth.uid());
drop policy if exists marriage_social_notifications_update on public.marriage_social_notifications;
create policy marriage_social_notifications_update on public.marriage_social_notifications for update to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());
drop policy if exists marriage_social_activity_read on public.marriage_social_activity;
create policy marriage_social_activity_read on public.marriage_social_activity for select to authenticated using(user_id=auth.uid());
drop policy if exists marriage_social_catalog_read on public.marriage_social_inventory_catalog;
create policy marriage_social_catalog_read on public.marriage_social_inventory_catalog for select to authenticated using(active and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_inventory_read on public.marriage_social_inventory;
create policy marriage_social_inventory_read on public.marriage_social_inventory for select to authenticated using(user_id=auth.uid());
drop policy if exists marriage_social_gifts_read on public.marriage_social_vip_gift_requests;
create policy marriage_social_gifts_read on public.marriage_social_vip_gift_requests for select to authenticated using(giver_id=auth.uid() or recipient_id=auth.uid() or public.marriage_is_admin());
drop policy if exists marriage_social_gifts_admin on public.marriage_social_vip_gift_requests;
create policy marriage_social_gifts_admin on public.marriage_social_vip_gift_requests for all to authenticated using(public.marriage_is_admin()) with check(public.marriage_is_admin());

create or replace function public.marriage_social_is_vip(p_user_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select exists(select 1 from public.marriage_vip_subscriptions s where s.user_id=p_user_id and s.active=true and s.ends_at>now() and s.payment_status in ('paid','confirmed'))
 or exists(select 1 from public.marriage_members m where m.user_id=p_user_id and (m.vip_men_access or m.vip_women_access));
$$;
revoke all on function public.marriage_social_is_vip(uuid) from public,anon,authenticated;

create or replace function public.marriage_social_feature_allowed(p_feature text,p_user_id uuid)
returns boolean language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare s public.marriage_social_settings%rowtype;
begin
 select * into s from public.marriage_social_settings where id=true;
 if s.id is null then return false; end if;
 if s.trial_enabled and now() between s.trial_started_at and s.trial_ends_at then
   return coalesce((s.feature_flags->>p_feature)::boolean,false);
 end if;
 return public.marriage_social_is_vip(p_user_id) and coalesce((s.feature_flags->>p_feature)::boolean,false);
end; $$;
revoke all on function public.marriage_social_feature_allowed(text,uuid) from public,anon,authenticated;

create or replace function public.marriage_social_create_post(p_body text,p_media_path text default null,p_media_type text default null,p_is_story boolean default false)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_id uuid; v_limit integer; v_count integer; v_feature text;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 v_feature:=case when p_is_story then 'stories' when p_media_path is not null then 'publish_media' else 'publish_text' end;
 if not public.marriage_social_feature_allowed(v_feature,auth.uid()) then raise exception 'هذه الميزة متاحة لعضوية VIP'; end if;
 if length(coalesce(p_body,''))>2000 then raise exception 'النص أطول من المسموح'; end if;
 if coalesce(length(trim(p_body)),0)=0 and p_media_path is null then raise exception 'أضف نصاً أو صورة أو فيديو'; end if;
 if p_media_type is not null and p_media_type not in('image','video') then raise exception 'نوع الوسائط غير مدعوم'; end if;
 if p_is_story then
   select daily_story_limit into v_limit from public.marriage_social_settings where id=true;
   select count(*) into v_count from public.marriage_social_posts where author_id=auth.uid() and post_type='story' and created_at>=date_trunc('day',now());
   if v_count>=coalesce(v_limit,3) then raise exception 'وصلت إلى حد الستوري اليومي'; end if;
 end if;
 insert into public.marriage_social_posts(author_id,body,media_path,media_type,post_type,expires_at)
 values(auth.uid(),coalesce(trim(p_body),''),p_media_path,p_media_type,case when p_is_story then 'story' else 'post' end,case when p_is_story then now()+interval '12 hours' else null end)
 returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.marriage_social_create_post(text,text,text,boolean) from public,anon;
grant execute on function public.marriage_social_create_post(text,text,text,boolean) to authenticated;

create or replace function public.marriage_social_toggle_like(p_post_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_author uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select author_id into v_author from public.marriage_social_posts where id=p_post_id and status='published' and (post_type='post' or expires_at>now());
 if v_author is null then raise exception 'المنشور غير متاح'; end if;
 if exists(select 1 from public.marriage_social_likes where post_id=p_post_id and user_id=auth.uid()) then
   delete from public.marriage_social_likes where post_id=p_post_id and user_id=auth.uid(); return false;
 end if;
 insert into public.marriage_social_likes(post_id,user_id) values(p_post_id,auth.uid()) on conflict do nothing;
 if v_author<>auth.uid() then insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(v_author,auth.uid(),'like',p_post_id,'أعجب بمنشورك'); end if;
 return true;
end; $$;
revoke all on function public.marriage_social_toggle_like(uuid) from public,anon;
grant execute on function public.marriage_social_toggle_like(uuid) to authenticated;

create or replace function public.marriage_social_add_comment(p_post_id uuid,p_body text)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_author uuid; v_id uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 if not public.marriage_social_feature_allowed('comments',auth.uid()) then raise exception 'التعليقات متاحة لعضوية VIP'; end if;
 if length(trim(coalesce(p_body,''))) not between 1 and 1000 then raise exception 'التعليق غير صالح'; end if;
 select author_id into v_author from public.marriage_social_posts where id=p_post_id and status='published' and (post_type='post' or expires_at>now());
 if v_author is null then raise exception 'المنشور غير متاح'; end if;
 insert into public.marriage_social_comments(post_id,author_id,body) values(p_post_id,auth.uid(),trim(p_body)) returning id into v_id;
 if v_author<>auth.uid() then insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(v_author,auth.uid(),'comment',p_post_id,'علّق على منشورك'); end if;
 return v_id;
end; $$;
revoke all on function public.marriage_social_add_comment(uuid,text) from public,anon;
grant execute on function public.marriage_social_add_comment(uuid,text) to authenticated;

create or replace function public.marriage_social_follow(p_target_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null or p_target_id=auth.uid() then raise exception 'طلب متابعة غير صالح'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') or not exists(select 1 from public.marriage_members m where m.user_id=p_target_id and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 if not public.marriage_social_feature_allowed('follow',auth.uid()) then raise exception 'المتابعة متاحة لعضوية VIP'; end if;
 if exists(select 1 from public.marriage_social_follows where follower_id=auth.uid() and followed_id=p_target_id) then delete from public.marriage_social_follows where follower_id=auth.uid() and followed_id=p_target_id; return false; end if;
 insert into public.marriage_social_follows(follower_id,followed_id) values(auth.uid(),p_target_id) on conflict do nothing;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,body) values(p_target_id,auth.uid(),'follow','بدأ بمتابعتك');
 return true;
end; $$;
revoke all on function public.marriage_social_follow(uuid) from public,anon;
grant execute on function public.marriage_social_follow(uuid) to authenticated;

create or replace function public.marriage_social_heartbeat(p_active_seconds integer)
returns bigint language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_total bigint; v_last timestamptz;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select last_heartbeat_at into v_last from public.marriage_social_activity where user_id=auth.uid() for update;
 if v_last is not null and v_last>now()-interval '45 seconds' then
   select total_active_seconds into v_total from public.marriage_social_activity where user_id=auth.uid(); return coalesce(v_total,0);
 end if;
 insert into public.marriage_social_activity(user_id,total_active_seconds,last_heartbeat_at,updated_at)
 values(auth.uid(),least(greatest(coalesce(p_active_seconds,0),0),60),now(),now())
 on conflict(user_id) do update set total_active_seconds=marriage_social_activity.total_active_seconds+least(greatest(coalesce(p_active_seconds,0),0),60),last_heartbeat_at=now(),updated_at=now()
 returning total_active_seconds into v_total;
 return v_total;
end; $$;
revoke all on function public.marriage_social_heartbeat(integer) from public,anon;
grant execute on function public.marriage_social_heartbeat(integer) to authenticated;

create or replace function public.marriage_social_create_gift_request(p_recipient_id uuid,p_package_months integer)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_id uuid;
begin
 if auth.uid() is null or p_recipient_id=auth.uid() or p_package_months not in(1,3,6,12) then raise exception 'بيانات الهدية غير صالحة'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') or not exists(select 1 from public.marriage_members m where m.user_id=p_recipient_id and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 insert into public.marriage_social_vip_gift_requests(giver_id,recipient_id,package_months) values(auth.uid(),p_recipient_id,p_package_months) returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.marriage_social_create_gift_request(uuid,integer) from public,anon;
grant execute on function public.marriage_social_create_gift_request(uuid,integer) to authenticated;

-- Private bucket: media is readable only when linked to a visible community item.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('marriage-social-media','marriage-social-media',false,15728640,array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do update set public=false,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists marriage_social_media_upload on storage.objects;
create policy marriage_social_media_upload on storage.objects for insert to authenticated
with check(bucket_id='marriage-social-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
 and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved'));
drop policy if exists marriage_social_media_read on storage.objects;
create policy marriage_social_media_read on storage.objects for select to authenticated
using(bucket_id='marriage-social-media' and exists(select 1 from public.marriage_social_posts p join public.marriage_members m on m.user_id=p.author_id and m.status='approved'
 where p.media_path=name and p.status='published' and (p.post_type='post' or p.expires_at>now())));
drop policy if exists marriage_social_media_delete on storage.objects;
create policy marriage_social_media_delete on storage.objects for delete to authenticated
using(bucket_id='marriage-social-media' and ((storage.foldername(name))[1]=(select auth.uid()::text) or public.marriage_is_admin()));

do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
   if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='marriage_social_posts') then alter publication supabase_realtime add table public.marriage_social_posts; end if;
   if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='marriage_social_notifications') then alter publication supabase_realtime add table public.marriage_social_notifications; end if;
 end if;
end $$;
