create or replace function public.marriage_enforce_request_category()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_gender text;
  v_member_status text;
  v_has_active_vip boolean := false;
begin
  select m.gender, m.status
    into v_gender, v_member_status
  from public.marriage_members m
  where m.user_id = new.member_id;

  if not found then
    raise exception 'صاحب الطلب غير موجود';
  end if;

  if v_gender = 'female' then
    -- Every woman's request is always routed to the women's VIP section.
    new.gender := 'female';
    new.request_type := 'VIP';
  elsif v_gender = 'male' then
    new.gender := 'male';

    -- Enforce the subscription restriction on member-submitted requests.
    -- Admins retain their existing manual moderation controls.
    if auth.uid() is not null and auth.uid() = new.member_id then
      if v_member_status <> 'approved' then
        raise exception 'يجب أن تكون العضوية مفعّلة لإرسال طلب الزواج';
      end if;

      select exists (
        select 1
        from public.marriage_vip_subscriptions s
        where s.user_id = new.member_id
          and s.audience = 'male'
          and s.active = true
          and s.payment_status in ('paid', 'waived')
          and s.starts_at <= now()
          and s.ends_at > now()
      ) into v_has_active_vip;

      if not v_has_active_vip then
        new.request_type := 'عادي';
      elsif new.request_type not in ('VIP', 'عادي') then
        new.request_type := 'عادي';
      end if;
    end if;
  else
    raise exception 'نوع الحساب غير صالح لإرسال طلب الزواج';
  end if;

  return new;
end;
$function$;

revoke all on function public.marriage_enforce_request_category() from public, anon, authenticated;
drop trigger if exists marriage_enforce_request_category on public.marriage_requests;
create trigger marriage_enforce_request_category
before insert or update of member_id, gender, request_type
on public.marriage_requests
for each row execute function public.marriage_enforce_request_category();