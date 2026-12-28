-- New accounts are active immediately. Moderation remains on marriage_requests.
alter table public.marriage_members
  alter column status set default 'approved';

drop policy if exists marriage_members_insert_own on public.marriage_members;
create policy marriage_members_insert_own
on public.marriage_members
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'approved'
  and vip_women_access is false
  and vip_men_access is false
  and adult_confirmed is true
  and terms_version = '2026-12-15-v1'
  and terms_accepted_at is not null
);

-- Activate previously pending accounts only when age and terms consent were recorded.
update public.marriage_members
set status='approved',
    reviewed_at=coalesce(reviewed_at,now())
where status='pending'
  and adult_confirmed is true
  and terms_version='2026-12-15-v1'
  and terms_accepted_at is not null;

-- Legacy account restoration must not reintroduce the old pending-membership gate.
create or replace function public.marriage_restore_legacy_member()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  legacy public.marriage_legacy_import%rowtype;
  legacy_status text;
begin
  select * into legacy
  from public.marriage_legacy_import
  where phone = new.phone and restored_at is null
  limit 1;

  if not found then return new; end if;

  legacy_status := coalesce(legacy.member_data->>'status','pending');

  update public.marriage_members
  set status = case when legacy_status='pending' then 'approved' else legacy_status end,
      vip_women_access=coalesce((legacy.member_data->>'vip_women_access')::boolean,false),
      vip_men_access=coalesce((legacy.member_data->>'vip_men_access')::boolean,false),
      admin_note=legacy.member_data->>'admin_note',
      created_at=coalesce((legacy.member_data->>'created_at')::timestamptz,new.created_at),
      reviewed_at=case
        when legacy_status='pending' then coalesce((legacy.member_data->>'reviewed_at')::timestamptz,now())
        else nullif(legacy.member_data->>'reviewed_at','')::timestamptz
      end
  where user_id=new.user_id;

  if legacy.profile_data is not null then
    insert into public.marriage_member_profiles(user_id,nickname,avatar,updated_at)
    values(new.user_id,legacy.profile_data->>'nickname',legacy.profile_data->>'avatar',
      coalesce((legacy.profile_data->>'updated_at')::timestamptz,now()))
    on conflict(user_id) do update
      set nickname=excluded.nickname,avatar=excluded.avatar,updated_at=excluded.updated_at;
  end if;

  if legacy.device_data is not null then
    update public.marriage_device_locks
    set device_id=legacy.device_data->>'device_id',
        created_at=coalesce((legacy.device_data->>'created_at')::timestamptz,created_at)
    where user_id=new.user_id;
    if not found then
      insert into public.marriage_device_locks(device_id,user_id,created_at)
      values(legacy.device_data->>'device_id',new.user_id,
        coalesce((legacy.device_data->>'created_at')::timestamptz,now()))
      on conflict(device_id) do nothing;
    end if;
  end if;

  insert into public.marriage_vip_subscriptions
    (id,user_id,package_id,audience,starts_at,ends_at,payment_status,active,admin_note,created_at)
  select (x->>'id')::uuid,new.user_id,nullif(x->>'package_id','')::uuid,x->>'audience',
         (x->>'starts_at')::timestamptz,(x->>'ends_at')::timestamptz,
         x->>'payment_status',(x->>'active')::boolean,x->>'admin_note',
         coalesce((x->>'created_at')::timestamptz,now())
  from jsonb_array_elements(coalesce(legacy.subscriptions,'[]'::jsonb)) x
  on conflict(id) do nothing;

  update public.marriage_legacy_import
  set restored_at=now()
  where legacy_user_id=legacy.legacy_user_id;

  return new;
end;
$function$;
