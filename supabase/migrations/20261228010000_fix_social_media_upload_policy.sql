-- Fix recursive RLS evaluation in the community media bucket.
-- The old INSERT policy queried storage.objects directly for avatar quota,
-- causing infinite recursion while Storage itself was inserting into objects.

create or replace function public.marriage_social_can_upload_avatar()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth, storage, pg_temp
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.marriage_members m
      where m.user_id = auth.uid() and m.status = 'approved'
    )
    and (
      select count(*)
      from storage.objects o
      where o.bucket_id = 'marriage-social-media'
        and (storage.foldername(o.name))[1] = auth.uid()::text
        and (storage.foldername(o.name))[2] = 'avatars'
        and o.created_at >= now() - interval '1 day'
    ) < 3;
$$;

revoke all on function public.marriage_social_can_upload_avatar() from public, anon;
grant execute on function public.marriage_social_can_upload_avatar() to authenticated;

drop policy if exists marriage_social_media_upload on storage.objects;
create policy marriage_social_media_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'marriage-social-media'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (
    (
      (storage.foldername(name))[2] = 'avatars'
      and public.marriage_social_can_upload_avatar()
    )
    or public.marriage_social_can_upload_media()
  )
);

-- Enforce the media permission for stories too, not only regular posts.
create or replace function public.marriage_social_create_post(
 p_body text,
 p_media_path text default null,
 p_media_type text default null,
 p_is_story boolean default false
) returns uuid
language plpgsql
security definer
set search_path to 'pg_catalog','public','auth','storage','pg_temp'
as $function$
declare v_id uuid; v_limit integer; v_count integer; v_last timestamptz; v_wait integer; v_test boolean:=false;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select exists(select 1 from public.marriage_social_test_access where user_id=auth.uid() and expires_at>now()) into v_test;
 if p_is_story then
   if not public.marriage_social_feature_allowed('stories',auth.uid()) then raise exception 'الستوريات متاحة لعضوية VIP أو خلال التجربة'; end if;
   if p_media_path is not null and not public.marriage_social_feature_allowed('publish_media',auth.uid()) then raise exception 'رفع الوسائط غير متاح لهذه العضوية'; end if;
   if length(trim(coalesce(p_body,'')))>0 and not public.marriage_social_feature_allowed('publish_text',auth.uid()) then raise exception 'نشر النصوص غير متاح لهذه العضوية'; end if;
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
end;
$function$;
