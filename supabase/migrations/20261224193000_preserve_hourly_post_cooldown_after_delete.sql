create or replace function public.marriage_social_delete_post(p_post_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,storage,pg_temp as $$
declare v_media_path text;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select media_path into v_media_path from public.marriage_social_posts where id=p_post_id and author_id=auth.uid() and post_type='post' for update;
 if not found then raise exception 'المنشور غير موجود أو لا تملك صلاحية حذفه'; end if;
 if v_media_path is not null then delete from storage.objects where bucket_id='marriage-social-media' and name=v_media_path; end if;
 delete from public.marriage_social_likes where post_id=p_post_id;
 delete from public.marriage_social_comments where post_id=p_post_id;
 update public.marriage_social_posts set status='removed',body='',media_path=null,media_type=null where id=p_post_id and author_id=auth.uid();
 return true;
end; $$;
revoke all on function public.marriage_social_delete_post(uuid) from public,anon;
grant execute on function public.marriage_social_delete_post(uuid) to authenticated;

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
   select created_at into v_last from public.marriage_social_posts where author_id=auth.uid() and post_type='post' order by created_at desc limit 1;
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
