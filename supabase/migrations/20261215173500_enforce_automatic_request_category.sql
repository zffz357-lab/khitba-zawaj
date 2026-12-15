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
  -- Enforce automatic classification for member-owned submissions only.
  -- Admin dashboard actions remain under the existing admin workflow.
  if auth.uid() is not null and auth.uid() = new.member_id then
    select m.gender, m.status
      into v_gender, v_member_status
    from public.marriage_members m
    where m.user_id = auth.uid();

    if not found or v_member_status <> 'approved' then
      raise exception 'يجب أن تكون العضوية مفعّلة لإرسال طلب الزواج';
    end if;

    new.gender := v_gender;

    if v_gender = 'female' then
      -- Women's requests always belong to the women's VIP section.
      new.request_type := 'VIP';
    elsif v_gender = 'male' then
      -- A male account may choose VIP only while its male VIP subscription is active.
      select exists (
        select 1
        from public.marriage_vip_subscriptions s
        where s.user_id = auth.uid()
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
    else
      raise exception 'نوع الحساب غير صالح لإرسال طلب الزواج';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function public.marriage_enforce_request_category() from public, anon, authenticated;

-- Allow members to check their own active package; existing RLS limits rows to owner/admin.
grant select on public.marriage_vip_subscriptions to authenticated;

drop trigger if exists marriage_enforce_request_category on public.marriage_requests;
create trigger marriage_enforce_request_category
before insert or update of member_id, gender, request_type
on public.marriage_requests
for each row
execute function public.marriage_enforce_request_category();