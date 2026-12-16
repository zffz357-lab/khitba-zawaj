-- Keep marriage request photos private and authorize only members who can view the linked request.
update storage.buckets set public = false where id = 'marriage-request-photos';

drop policy if exists "marriage request photos public read" on storage.objects;
drop policy if exists marriage_request_photos_public_read on storage.objects;
drop policy if exists "marriage request photos owner upload" on storage.objects;
drop policy if exists "marriage request photos owner update" on storage.objects;
drop policy if exists "marriage request photos owner delete" on storage.objects;
drop policy if exists marriage_request_photos_owner_insert on storage.objects;
drop policy if exists marriage_request_photos_owner_update on storage.objects;
drop policy if exists marriage_request_photos_owner_delete on storage.objects;

drop policy if exists marriage_request_photos_authorized_read on storage.objects;
drop policy if exists marriage_request_photos_owner_upload on storage.objects;
drop policy if exists marriage_request_photos_owner_update on storage.objects;
drop policy if exists marriage_request_photos_owner_delete on storage.objects;

create policy marriage_request_photos_authorized_read
on storage.objects for select to authenticated
using (
  bucket_id = 'marriage-request-photos'
  and (
    public.marriage_is_admin()
    or exists (
      select 1 from public.marriage_requests r
      where (
        r.request_photo_url = storage.objects.name
        or r.request_photo_url like '%/marriage-request-photos/' || storage.objects.name
      )
      and (
        (r.member_id = (select auth.uid())
          and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'))
        or public.marriage_can_contact_request(r.id,r.member_id)
      )
    )
  )
);

create policy marriage_request_photos_owner_upload
on storage.objects for insert to authenticated
with check (
  bucket_id='marriage-request-photos'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')
);

create policy marriage_request_photos_owner_update
on storage.objects for update to authenticated
using (
  bucket_id='marriage-request-photos'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')
)
with check (
  bucket_id='marriage-request-photos'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')
);

create policy marriage_request_photos_owner_delete
on storage.objects for delete to authenticated
using (
  bucket_id='marriage-request-photos'
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')
);
