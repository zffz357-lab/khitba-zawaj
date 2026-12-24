create or replace function public.marriage_social_update_post(p_post_id uuid,p_body text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 if length(coalesce(p_body,''))>2000 then raise exception 'النص أطول من المسموح'; end if;
 update public.marriage_social_posts set body=coalesce(trim(p_body),'') where id=p_post_id and author_id=auth.uid() and status='published';
 if not found then raise exception 'المنشور غير موجود أو لا تملك صلاحية تعديله'; end if;
 return true;
end; $$;
create or replace function public.marriage_social_delete_post(p_post_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,storage,pg_temp as $$
declare v_media_path text;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select media_path into v_media_path from public.marriage_social_posts where id=p_post_id and author_id=auth.uid() for update;
 if not found then raise exception 'المنشور غير موجود أو لا تملك صلاحية حذفه'; end if;
 if v_media_path is not null then delete from storage.objects where bucket_id='marriage-social-media' and name=v_media_path; end if;
 delete from public.marriage_social_posts where id=p_post_id and author_id=auth.uid();
 return true;
end; $$;
revoke all on function public.marriage_social_update_post(uuid,text) from public,anon;
revoke all on function public.marriage_social_delete_post(uuid) from public,anon;
grant execute on function public.marriage_social_update_post(uuid,text) to authenticated;
grant execute on function public.marriage_social_delete_post(uuid) to authenticated;
update storage.buckets set allowed_mime_types=array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/3gpp2','video/x-m4v'] where id='marriage-social-media';