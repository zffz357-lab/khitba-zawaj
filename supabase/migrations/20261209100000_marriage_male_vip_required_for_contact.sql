create or replace function public.marriage_can_contact_request(
  p_request_id uuid,
  p_recipient_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select coalesce((
    select
      sender.status = 'approved'
      and recipient.status = 'approved'
      and r.is_published = true
      and r.archived_at is null
      and (r.starts_at is null or r.starts_at <= now())
      and (r.ends_at is null or r.ends_at > now())
      and r.member_id = p_recipient_id
      and r.member_id <> auth.uid()
      and (
        (sender.gender = 'female' and r.gender = 'male')
        or
        (
          sender.gender = 'male'
          and r.gender = 'female'
          and sender.vip_women_access = true
          and exists (
            select 1
            from public.marriage_vip_subscriptions s
            where s.user_id = sender.user_id
              and s.audience = 'male'
              and s.active = true
              and s.payment_status in ('paid', 'waived')
              and s.starts_at <= now()
              and s.ends_at > now()
          )
        )
      )
    from public.marriage_requests r
    join public.marriage_members sender
      on sender.user_id = auth.uid()
    join public.marriage_members recipient
      on recipient.user_id = r.member_id
    where r.id = p_request_id
  ), false);
$$;

revoke all on function public.marriage_can_contact_request(uuid, uuid) from public, anon;
grant execute on function public.marriage_can_contact_request(uuid, uuid) to authenticated;

drop policy if exists marriage_contact_requests_sender_insert
  on public.marriage_contact_requests;

create policy marriage_contact_requests_sender_insert
on public.marriage_contact_requests
for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and public.marriage_can_contact_request(request_id, recipient_id)
);
