-- Fix the PL/pgSQL output-column collision on created_at in contact requests.
create or replace function public.marriage_my_contact_requests_v3()
returns table(
  id uuid,
  request_id uuid,
  is_incoming boolean,
  other_label text,
  other_avatar text,
  identity_revealed boolean,
  message text,
  status text,
  created_at timestamptz,
  other_age integer,
  other_city text,
  other_job text,
  profile_viewed_at timestamptz,
  read_at timestamptz,
  compatibility_score integer,
  compatibility_factors jsonb
)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول';
  end if;

  if not exists (
    select 1
    from public.marriage_members as member_row
    where member_row.user_id = auth.uid()
      and member_row.status = 'approved'
  ) then
    raise exception 'العضوية غير مفعّلة';
  end if;

  update public.marriage_contact_requests as contact_row
  set read_at = now()
  where contact_row.recipient_id = auth.uid()
    and contact_row.read_at is null;

  return query
  select
    contact_row.id,
    contact_row.request_id,
    (contact_row.recipient_id = auth.uid()),
    coalesce(profile_row.nickname, 'عضو مسجل'),
    coalesce(profile_row.avatar, '👤'),
    contact_row.identity_revealed,
    contact_row.message,
    contact_row.status,
    contact_row.created_at,
    coalesce(details_row.age, latest_request.age),
    coalesce(details_row.city, details_row.residence_city, latest_request.city),
    coalesce(details_row.occupation, latest_request.job, ''),
    contact_row.profile_viewed_at,
    contact_row.read_at,
    (compatibility.result->>'score')::integer,
    compatibility.result->'factors'
  from public.marriage_contact_requests as contact_row
  left join public.marriage_member_profiles as profile_row
    on profile_row.user_id = case
      when contact_row.recipient_id = auth.uid() then contact_row.sender_id
      else contact_row.recipient_id
    end
  left join private.marriage_member_profile_details as details_row
    on details_row.user_id = case
      when contact_row.recipient_id = auth.uid() then contact_row.sender_id
      else contact_row.recipient_id
    end
  left join lateral (
    select request_row.age, request_row.city, request_row.job
    from public.marriage_requests as request_row
    where request_row.member_id = case
      when contact_row.recipient_id = auth.uid() then contact_row.sender_id
      else contact_row.recipient_id
    end
    order by request_row.created_at desc
    limit 1
  ) as latest_request on true
  left join lateral (
    select public.marriage_contact_compatibility(contact_row.id) as result
  ) as compatibility on true
  where contact_row.sender_id = auth.uid()
     or contact_row.recipient_id = auth.uid()
  order by contact_row.created_at desc;
end;
$$;

revoke all on function public.marriage_my_contact_requests_v3() from public, anon;
grant execute on function public.marriage_my_contact_requests_v3() to authenticated;
