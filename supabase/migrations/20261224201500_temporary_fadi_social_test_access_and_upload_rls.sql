create table if not exists public.marriage_social_test_access (
 user_id uuid primary key references public.marriage_members(user_id) on delete cascade,
 expires_at timestamptz not null,
 allow_publish_text boolean not null default false,
 allow_publish_media boolean not null default false,
 allow_stories boolean not null default false,
 allow_comments boolean not null default false,
 allow_follow boolean not null default false,
 bypass_hourly_post_limit boolean not null default false,
 bypass_daily_upload_limit boolean not null default false,
 bypass_daily_story_limit boolean not null default false,
 note text,
 created_at timestamptz not null default now()
);
alter table public.marriage_social_test_access enable row level security;
revoke all on public.marriage_social_test_access from public,anon,authenticated;

insert into public.marriage_social_test_access
(user_id,expires_at,allow_publish_text,allow_publish_media,allow_stories,allow_comments,allow_follow,bypass_hourly_post_limit,bypass_daily_upload_limit,bypass_daily_story_limit,note)
values ('4e5d809a-0d6b-466f-a9e1-6d75fb462b1a',now()+interval '7 days',true,true,true,true,true,true,true,true,'Temporary Fadi account testing grant')
on conflict(user_id) do update set expires_at=excluded.expires_at,allow_publish_text=true,allow_publish_media=true,allow_stories=true,allow_comments=true,allow_follow=true,bypass_hourly_post_limit=true,bypass_daily_upload_limit=true,bypass_daily_story_limit=true,note=excluded.note;

create or replace function public.marriage_social_test_access_active(p_user_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select exists(select 1 from public.marriage_social_test_access t join public.marriage_members m on m.user_id=t.user_id and m.status='approved' where t.user_id=p_user_id and t.expires_at>now());
$$;
revoke all on function public.marriage_social_test_access_active(uuid) from public,anon,authenticated;

create or replace function public.marriage_social_is_test_mode()
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select exists(select 1 from public.marriage_social_test_access t join public.marriage_members m on m.user_id=t.user_id and m.status='approved' where t.user_id=auth.uid() and t.expires_at>now());
$$;
revoke all on function public.marriage_social_is_test_mode() from public,anon;
grant execute on function public.marriage_social_is_test_mode() to authenticated;

create or replace function public.marriage_social_feature_allowed(p_feature text,p_user_id uuid)
returns boolean language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare s public.marriage_social_settings%rowtype; t public.marriage_social_test_access%rowtype;
begin
 select * into t from public.marriage_social_test_access where user_id=p_user_id and expires_at>now();
 if found then
  return case p_feature when 'publish_text' then t.allow_publish_text when 'publish_media' then t.allow_publish_media when 'stories' then t.allow_stories when 'comments' then t.allow_comments when 'follow' then t.allow_follow else false end;
 end if;
 select * into s from public.marriage_social_settings where id=true;
 if s.id is null then return false; end if;
 if s.trial_enabled and now() between s.trial_started_at and s.trial_ends_at then return coalesce((s.feature_flags->>p_feature)::boolean,false); end if;
 return public.marriage_social_is_vip(p_user_id) and coalesce((s.feature_flags->>p_feature)::boolean,false);
end; $$;
revoke all on function public.marriage_social_feature_allowed(text,uuid) from public,anon;
grant execute on function public.marriage_social_feature_allowed(text,uuid) to authenticated;

create or replace function public.marriage_social_can_upload_media()
returns boolean language plpgsql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare s public.marriage_social_settings%rowtype; v_count integer; v_bytes bigint; v_uid uuid:=auth.uid(); v_test boolean:=false;
begin
 if v_uid is null or not exists(select 1 from public.marriage_members m where m.user_id=v_uid and m.status='approved') or not public.marriage_social_feature_allowed('publish_media',v_uid) then return false; end if;
 select * into s from public.marriage_social_settings where id=true;
 if s.id is null then return false; end if;
 select exists(select 1 from public.marriage_social_test_access where user_id=v_uid and expires_at>now() and bypass_daily_upload_limit) into v_test;
 select count(*),coalesce(sum(coalesce(nullif(o.metadata->>'size','')::bigint,0)),0) into v_count,v_bytes
 from storage.objects o where o.bucket_id='marriage-social-media' and (storage.foldername(o.name))[1]=v_uid::text and o.created_at>=date_trunc('day',now());
 if v_bytes>=s.max_member_media_bytes then return false; end if;
 if v_test then return true; end if;
 if v_count>=s.daily_media_upload_limit then return false; end if;
 return true;
end; $$;
revoke all on function public.marriage_social_can_upload_media() from public,anon;
grant execute on function public.marriage_social_can_upload_media() to authenticated;

create or replace function public.marriage_social_create_post(p_body text,p_media_path text default null,p_media_type text default null,p_is_story boolean default false)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,storage,pg_temp as $$
declare v_id uuid; v_limit integer; v_count integer; v_last timestamptz; v_wait integer; v_test boolean:=false;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select exists(select 1 from public.marriage_social_test_access where user_id=auth.uid() and expires_at>now()) into v_test;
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
  if not v_test then
   select count(*) into v_count from public.marriage_social_posts where author_id=auth.uid() and post_type='story' and created_at>=date_trunc('day',now());
   if v_count>=coalesce(v_limit,3) then raise exception 'وصلت إلى حد الستوري اليومي'; end if;
  end if;
 else
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if not v_test then
   select created_at into v_last from public.marriage_social_posts where author_id=auth.uid() and post_type='post' order by created_at desc limit 1;
   if v_last is not null and v_last>now()-interval '1 hour' then
    v_wait:=greatest(1,ceil(extract(epoch from (interval '1 hour'-(now()-v_last)))/60)::integer);
    raise exception 'يمكنك نشر منشور جديد بعد % دقيقة. يمكنك تعديل منشورك الحالي بأي وقت.',v_wait;
   end if;
  end if;
 end if;
 insert into public.marriage_social_posts(author_id,body,media_path,media_type,post_type,expires_at)
 values(auth.uid(),coalesce(trim(p_body),''),p_media_path,p_media_type,case when p_is_story then 'story' else 'post' end,case when p_is_story then now()+interval '12 hours' else null end)
 returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.marriage_social_create_post(text,text,text,boolean) from public,anon;
grant execute on function public.marriage_social_create_post(text,text,text,boolean) to authenticated;

drop policy if exists marriage_social_media_upload on storage.objects;
create policy marriage_social_media_upload on storage.objects for insert to authenticated
with check (
 bucket_id='marriage-social-media'
 and (storage.foldername(name))[1]=(select auth.uid()::text)
 and (
  ((storage.foldername(name))[2]='avatars'
   and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved')
   and (select count(*) from storage.objects o where o.bucket_id='marriage-social-media' and (storage.foldername(o.name))[1]=(select auth.uid()::text) and (storage.foldername(o.name))[2]='avatars' and o.created_at>=now()-interval '1 day')<3)
  or public.marriage_social_can_upload_media()
 )
);
