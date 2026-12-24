drop policy if exists marriage_social_media_upload on storage.objects;
create policy marriage_social_media_upload on storage.objects for insert to authenticated
with check(
 bucket_id='marriage-social-media'
 and (storage.foldername(name))[1]=(select auth.uid()::text)
 and (
  (
   (storage.foldername(name))[2]='avatars'
   and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved')
   and (select count(*) from storage.objects o
     where o.bucket_id='marriage-social-media'
       and (storage.foldername(o.name))[1]=(select auth.uid()::text)
       and (storage.foldername(o.name))[2]='avatars'
       and o.created_at>=now()-interval '1 day')<3
  )
  or public.marriage_social_can_upload_media()
 )
);
