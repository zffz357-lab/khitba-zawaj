-- Qualify the membership status column to avoid collision with the RETURNS TABLE output column.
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
    c.id,
    c.request_id,
    (c.recipient_id = auth.uid()),
    coalesce(mp.nickname, 'عضو مسجل'),
    coalesce(mp.avatar, '👤'),
    c.identity_revealed,
    c.message,
    c.status,
    c.created_at,
    coalesce(d.age, lr.age),
    coalesce(d.city, d.residence_city, lr.city),
    coalesce(d.occupation, lr.job, ''),
    c.profile_viewed_at,
    c.read_at,
    (cmp.result->>'score')::integer,
    cmp.result->'factors'
  from public.marriage_contact_requests as c
  left join public.marriage_member_profiles as mp
    on mp.user_id = case when c.recipient_id = auth.uid() then c.sender_id else c.recipient_id end
  left join private.marriage_member_profile_details as d
    on d.user_id = case when c.recipient_id = auth.uid() then c.sender_id else c.recipient_id end
  left join lateral (
    select age, city, job
    from public.marriage_requests
    where member_id = case when c.recipient_id = auth.uid() then c.sender_id else c.recipient_id end
    order by created_at desc
    limit 1
  ) as lr on true
  left join lateral (
    select public.marriage_contact_compatibility(c.id) as result
  ) as cmp on true
  where c.sender_id = auth.uid()
     or c.recipient_id = auth.uid()
  order by c.created_at desc;
end;
$$;

revoke all on function public.marriage_my_contact_requests_v3() from public, anon;
grant execute on function public.marriage_my_contact_requests_v3() to authenticated;