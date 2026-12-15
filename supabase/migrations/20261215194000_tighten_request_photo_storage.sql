update storage.buckets set file_size_limit=5242880 where id='marriage-request-photos';
drop policy if exists "marriage request photos owner upload" on storage.objects;
drop policy if exists "marriage request photos owner update" on storage.objects;
drop policy if exists "marriage request photos owner delete" on storage.objects;
drop policy if exists "marriage request photos public read" on storage.objects;