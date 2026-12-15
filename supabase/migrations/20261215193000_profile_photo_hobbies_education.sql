alter table public.marriage_requests
  add column if not exists hobbies text[] not null default '{}',
  add column if not exists preferred_hobbies text[] not null default '{}',
  add column if not exists education_level text,
  add column if not exists education_specialty text,
  add column if not exists request_photo_url text;

alter table public.marriage_member_profiles
  add column if not exists nickname_changed_at timestamptz;

alter table public.marriage_requests
  drop constraint if exists marriage_requests_hobbies_limit,
  add constraint marriage_requests_hobbies_limit check (cardinality(hobbies) <= 5),
  drop constraint if exists marriage_requests_preferred_hobbies_limit,
  add constraint marriage_requests_preferred_hobbies_limit check (cardinality(preferred_hobbies) <= 5),
  drop constraint if exists marriage_requests_education_level_check,
  add constraint marriage_requests_education_level_check
    check (education_level is null or education_level in ('primary','preparatory','secondary','university'));

create or replace function public.marriage_profile_nickname_cooldown()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  if new.nickname is distinct from old.nickname then
    if auth.uid() = old.user_id and not public.marriage_is_admin()
       and old.nickname_changed_at is not null
       and old.nickname_changed_at > now() - interval '15 days' then
      raise exception 'يمكن تغيير الاسم المستعار مرة واحدة كل 15 يوماً. راجع الإدارة للتغيير الاستثنائي.';
    end if;
    new.nickname_changed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists marriage_profile_nickname_cooldown on public.marriage_member_profiles;
create trigger marriage_profile_nickname_cooldown
before update on public.marriage_member_profiles
for each row execute function public.marriage_profile_nickname_cooldown();

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('marriage-request-photos','marriage-request-photos',true,8388608,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=8388608,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists marriage_request_photos_public_read on storage.objects;
create policy marriage_request_photos_public_read on storage.objects
for select using (bucket_id='marriage-request-photos');

drop policy if exists marriage_request_photos_owner_insert on storage.objects;
create policy marriage_request_photos_owner_insert on storage.objects
for insert to authenticated
with check (
  bucket_id='marriage-request-photos'
  and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.marriage_members m
    where m.user_id=auth.uid() and m.status='approved')
);

drop policy if exists marriage_request_photos_owner_update on storage.objects;
create policy marriage_request_photos_owner_update on storage.objects
for update to authenticated
using (bucket_id='marriage-request-photos' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='marriage-request-photos' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists marriage_request_photos_owner_delete on storage.objects;
create policy marriage_request_photos_owner_delete on storage.objects
for delete to authenticated
using (bucket_id='marriage-request-photos' and (storage.foldername(name))[1]=auth.uid()::text);
