create table if not exists public.marriage_social_story_views (
 story_id uuid not null references public.marriage_social_posts(id) on delete cascade,
 viewer_id uuid not null references public.marriage_members(user_id) on delete cascade,
 viewed_at timestamptz not null default now(),
 primary key(story_id,viewer_id)
);
create index if not exists marriage_social_story_views_story_idx on public.marriage_social_story_views(story_id,viewed_at desc);
alter table public.marriage_social_story_views enable row level security;
revoke all on public.marriage_social_story_views from public,anon,authenticated;

create or replace function public.marriage_social_record_story_view(p_story_id uuid)
returns integer language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_author uuid; v_count integer;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select author_id into v_author from public.marriage_social_posts where id=p_story_id and post_type='story' and status='published' and expires_at>now();
 if v_author is null then raise exception 'الستوري غير متاحة'; end if;
 if v_author<>auth.uid() then
  insert into public.marriage_social_story_views(story_id,viewer_id) values(p_story_id,auth.uid()) on conflict(story_id,viewer_id) do nothing;
 end if;
 select count(*) into v_count from public.marriage_social_story_views where story_id=p_story_id;
 return v_count;
end; $$;
revoke all on function public.marriage_social_record_story_view(uuid) from public,anon;
grant execute on function public.marriage_social_record_story_view(uuid) to authenticated;

create or replace function public.marriage_social_get_story_viewers(p_story_id uuid)
returns table(viewer_id uuid,nickname text,avatar text,viewed_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'يلزم تسجيل الدخول'; end if;
 if not exists(select 1 from public.marriage_social_posts p where p.id=p_story_id and p.author_id=auth.uid() and p.post_type='story') then raise exception 'يمكن لصاحب الستوري فقط مشاهدة قائمة المشاهدين'; end if;
 return query
 select v.viewer_id,coalesce(mp.nickname,'عضو المجتمع'),mp.avatar,v.viewed_at
 from public.marriage_social_story_views v
 left join public.marriage_member_profiles mp on mp.user_id=v.viewer_id
 where v.story_id=p_story_id
 order by v.viewed_at desc;
end; $$;
revoke all on function public.marriage_social_get_story_viewers(uuid) from public,anon;
grant execute on function public.marriage_social_get_story_viewers(uuid) to authenticated;

create or replace function public.marriage_social_create_post(p_body text,p_media_path text default null,p_media_type text default null,p_is_story boolean default false)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,storage,pg_temp as $$
declare v_id uuid; v_limit integer; v_count integer; v_last timestamptz; v_wait integer;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 if p_is_story then
   if not public.marriage_social_feature_allowed('stories',auth.uid()) then raise exception 'الستوريات متاحة لعضوية VIP أو خلال التجربة'; end if;
 else
   if p_media_path is null then
     if not public.marriage_social_feature_allowed('publish_text',auth.uid()) then raise exception 'نشر النصوص متاح لعضوية VIP أو خلال التجربة'; end if;
   else
     if not public.marriage_social_feature_allowed('publish_media',auth.uid()) then raise exception 'رفع الوسائط متاح لعضوية VIP أو خلال التجربة'; end if;
     if length(trim(coalesce(p_body,'')))>0 and not public.marriage_social_feature_allowed('publish_text',auth.uid()) then raise exception 'نشر النصوص غير متاح لهذه العضوية'; end if;
   end if;
 end if;
 if length(coalesce(p_body,''))>2000 then raise exception 'النص أطول من المسموح'; end if;
 if coalesce(length(trim(p_body)),0)=0 and p_media_path is null then raise exception 'أضف نصاً أو صورة أو فيديو'; end if;
 if p_media_type is not null and p_media_type not in('image','video') then raise exception 'نوع الوسائط غير مدعوم'; end if;
 if p_media_path is not null then
   if (storage.foldername(p_media_path))[1]<>(select auth.uid()::text) then raise exception 'مسار الوسائط غير صالح'; end if;
   if not exists(select 1 from storage.objects where bucket_id='marriage-social-media' and name=p_media_path) then raise exception 'ملف الوسائط غير موجود'; end if;
   if p_media_type is null then raise exception 'حدد نوع الوسائط'; end if;
 end if;
 if p_is_story then
   select daily_story_limit into v_limit from public.marriage_social_settings where id=true;
   select count(*) into v_count from public.marriage_social_posts where author_id=auth.uid() and post_type='story' and created_at>=date_trunc('day',now());
   if v_count>=coalesce(v_limit,3) then raise exception 'وصلت إلى حد الستوري اليومي'; end if;
 else
   perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
   select created_at into v_last from public.marriage_social_posts
    where author_id=auth.uid() and post_type='post' and status<>'removed'
    order by created_at desc limit 1;
   if v_last is not null and v_last>now()-interval '1 hour' then
     v_wait:=greatest(1,ceil(extract(epoch from (interval '1 hour'-(now()-v_last)))/60)::integer);
     raise exception 'يمكنك نشر منشور جديد بعد % دقيقة. يمكنك تعديل منشورك الحالي بأي وقت.',v_wait;
   end if;
 end if;
 insert into public.marriage_social_posts(author_id,body,media_path,media_type,post_type,expires_at)
 values(auth.uid(),coalesce(trim(p_body),''),p_media_path,p_media_type,case when p_is_story then 'story' else 'post' end,case when p_is_story then now()+interval '12 hours' else null end)
 returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.marriage_social_create_post(text,text,text,boolean) from public,anon;
grant execute on function public.marriage_social_create_post(text,text,text,boolean) to authenticated;

drop policy if exists marriage_social_media_read on storage.objects;
create policy marriage_social_media_read on storage.objects for select to authenticated
using(bucket_id='marriage-social-media' and (
 exists(select 1 from public.marriage_social_posts p join public.marriage_members m on m.user_id=p.author_id and m.status='approved'
   where p.media_path=objects.name and p.status='published' and (p.post_type='post' or p.expires_at>now()))
 or exists(select 1 from public.marriage_member_profiles mp join public.marriage_members m on m.user_id=mp.user_id and m.status='approved' where mp.avatar=objects.name)
));

drop policy if exists marriage_profiles_update on public.marriage_member_profiles;
create policy marriage_profiles_update on public.marriage_member_profiles for update to authenticated
using(user_id=(select auth.uid()) or public.marriage_is_admin())
with check(
 (user_id=(select auth.uid()) or public.marriage_is_admin())
 and (public.marriage_is_admin() or exists(
  select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'
  and (
   (m.gender='female' and (marriage_member_profiles.avatar=any(array['👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽']) or marriage_member_profiles.avatar ~ ('^'||(select auth.uid())::text||'/avatars/[A-Za-z0-9._-]+$')))
   or (m.gender='male' and (marriage_member_profiles.avatar=any(array['👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼']) or marriage_member_profiles.avatar ~ ('^'||(select auth.uid())::text||'/avatars/[A-Za-z0-9._-]+$')))
  )
 ))
);

create or replace function public.marriage_social_get_orphan_media_paths()
returns text[] language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_paths text[];
begin
 if auth.role()<>'service_role' then raise exception 'غير مصرح'; end if;
 select coalesce(array_agg(x.name),'{}'::text[]) into v_paths
 from (
   select o.name from storage.objects o
   where o.bucket_id='marriage-social-media' and o.created_at<now()-interval '24 hours'
    and not exists(select 1 from public.marriage_social_posts p where p.media_path=o.name)
    and not exists(select 1 from public.marriage_member_profiles mp where mp.avatar=o.name)
   order by o.created_at limit 200
 ) x;
 return v_paths;
end; $$;
revoke all on function public.marriage_social_get_orphan_media_paths() from public,anon,authenticated;
grant execute on function public.marriage_social_get_orphan_media_paths() to service_role;
