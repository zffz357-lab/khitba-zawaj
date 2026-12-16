-- Enforce separate monthly introduction quotas and keep participants informed of status changes.
alter table public.marriage_contact_requests
  add column if not exists quota_category text;

update public.marriage_contact_requests c
set quota_category = case when r.request_type = 'VIP' then 'VIP' else 'عادي' end
from public.marriage_requests r
where r.id = c.request_id and c.quota_category is null;

update public.marriage_contact_requests
set quota_category = 'عادي'
where quota_category is null;

alter table public.marriage_contact_requests
  alter column quota_category set default 'عادي',
  alter column quota_category set not null;

alter table public.marriage_contact_requests
  drop constraint if exists marriage_contact_requests_quota_category_check,
  add constraint marriage_contact_requests_quota_category_check
    check (quota_category in ('VIP','عادي'));

drop index if exists public.marriage_contact_requests_sender_created_idx;
create index if not exists marriage_contact_requests_sender_quota_created_idx
  on public.marriage_contact_requests(sender_id, quota_category, created_at desc);

create or replace function private.marriage_enforce_contact_request_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request_type text;
  v_setting_key text;
  v_raw_limit text;
  v_limit integer;
  v_used integer;
begin
  if public.marriage_is_admin() then
    return new;
  end if;

  if auth.uid() is null or new.sender_id is distinct from auth.uid() then
    raise exception 'لا يمكن إرسال طلب تعارف باسم عضو آخر';
  end if;

  if not public.marriage_can_contact_request(new.request_id, new.recipient_id) then
    raise exception 'لا تملك صلاحية إرسال طلب التعارف لهذا الإعلان';
  end if;

  select r.request_type
    into v_request_type
  from public.marriage_requests r
  where r.id = new.request_id
    and r.member_id = new.recipient_id;

  if not found or v_request_type not in ('VIP','عادي') then
    raise exception 'إعلان الزواج غير موجود أو نوعه غير صالح';
  end if;

  new.quota_category := case when v_request_type = 'VIP' then 'VIP' else 'عادي' end;

  v_setting_key := case when v_request_type = 'VIP'
    then 'intro_quota_vip_monthly'
    else 'intro_quota_free_monthly'
  end;

  select s.setting_value
    into v_raw_limit
  from public.marriage_admin_settings s
  where s.setting_key = v_setting_key;

  if nullif(btrim(v_raw_limit), '') is null then
    return new;
  end if;

  begin
    v_limit := v_raw_limit::integer;
  exception when others then
    raise exception 'إعداد حصة طلبات التعارف غير صالح؛ راجع لوحة الإدارة';
  end;

  if v_limit < 0 then
    return new;
  end if;
  if v_limit > 1000 then
    raise exception 'إعداد حصة طلبات التعارف يتجاوز الحد المسموح';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      new.sender_id::text || ':' || v_setting_key || ':' || date_trunc('month', now())::text,
      0
    )
  );

  select count(*)::integer
    into v_used
  from public.marriage_contact_requests c
  where c.sender_id = new.sender_id
    and c.quota_category = new.quota_category
    and c.created_at >= date_trunc('month', now());

  if v_used >= v_limit then
    if v_request_type = 'VIP' then
      raise exception 'وصلت إلى حصة طلبات التعارف VIP لهذا الشهر';
    else
      raise exception 'وصلت إلى حصة طلبات التعارف المجانية لهذا الشهر';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists marriage_contact_request_quota on public.marriage_contact_requests;
create trigger marriage_contact_request_quota
before insert on public.marriage_contact_requests
for each row execute function private.marriage_enforce_contact_request_quota();

revoke all on function private.marriage_enforce_contact_request_quota() from public, anon, authenticated;
revoke all on function public.marriage_guard_nickname_change() from public, anon, authenticated;
revoke all on function public.marriage_profile_nickname_cooldown() from public, anon, authenticated;
