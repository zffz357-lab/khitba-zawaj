-- Profile nickname: one user change every 15 days, enforced in the database.
alter table public.marriage_member_profiles
  add column if not exists nickname_changed_at timestamptz;

create or replace function public.marriage_profile_nickname_cooldown()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    new.nickname_changed_at := coalesce(new.nickname_changed_at, now());
    return new;
  end if;

  if new.nickname is distinct from old.nickname then
    if not coalesce(public.marriage_is_admin(), false)
       and old.nickname_changed_at is not null
       and old.nickname_changed_at > now() - interval '15 days' then
      raise exception 'يمكن تغيير الاسم المستعار مرة واحدة كل 15 يوماً. إذا كان التغيير ضرورياً قبل ذلك، تواصل مع الإدارة.';
    end if;
    new.nickname_changed_at := now();
  else
    new.nickname_changed_at := old.nickname_changed_at;
  end if;
  return new;
end;
$$;

drop trigger if exists marriage_profile_nickname_cooldown on public.marriage_member_profiles;
create trigger marriage_profile_nickname_cooldown
before insert or update of nickname on public.marriage_member_profiles
for each row execute function public.marriage_profile_nickname_cooldown();

-- Snapshot the chosen account identity on each request and keep the optional portrait path.
alter table public.marriage_requests
  add column if not exists display_name text,
  add column if not exists display_avatar text,
  add column if not exists photo_path text;

update public.marriage_requests r
set display_name = p.nickname,
    display_avatar = p.avatar
from public.marriage_member_profiles p
where p.user_id = r.member_id
  and (r.display_name is null or r.display_avatar is null);

create or replace function public.marriage_attach_request_profile_identity()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  profile_name text;
  profile_avatar text;
begin
  select nickname, avatar
    into profile_name, profile_avatar
  from public.marriage_member_profiles
  where user_id = new.member_id;

  if profile_name is null or profile_avatar is null then
    raise exception 'يرجى حفظ الاسم المستعار والرمز من إعدادات حسابي قبل إرسال الطلب.';
  end if;

  new.display_name := profile_name;
  new.display_avatar := profile_avatar;

  if new.photo_path is not null then
    if split_part(new.photo_path, '/', 1) <> new.member_id::text
       or new.photo_path !~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$' then
      raise exception 'مسار الصورة الشخصية غير صالح.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists marriage_attach_request_profile_identity on public.marriage_requests;
create trigger marriage_attach_request_profile_identity
before insert or update of member_id, display_name, display_avatar, photo_path
on public.marriage_requests
for each row execute function public.marriage_attach_request_profile_identity();

-- Public read access is intentional: these are photos users explicitly choose to show on public cards.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marriage-request-photos',
  'marriage-request-photos',
  true,
  4194304,
  array['image/jpeg','image/png','image/webp']::text[]
)
on conflict (id) do update
set public = true,
    file_size_limit = 4194304,
    allowed_mime_types = array['image/jpeg','image/png','image/webp']::text[];

drop policy if exists marriage_request_photos_public_read on storage.objects;
create policy marriage_request_photos_public_read
on storage.objects for select
to public
using (bucket_id = 'marriage-request-photos');

drop policy if exists marriage_request_photos_owner_upload on storage.objects;
create policy marriage_request_photos_owner_upload
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'marriage-request-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists marriage_request_photos_owner_delete on storage.objects;
create policy marriage_request_photos_owner_delete
on storage.objects for delete
to authenticated
using (
  bucket_id = 'marriage-request-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
