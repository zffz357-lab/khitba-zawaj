create table if not exists public.marriage_contact_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.marriage_requests(id) on delete cascade,
  sender_id uuid not null references public.marriage_members(user_id) on delete cascade,
  recipient_id uuid not null references public.marriage_members(user_id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 5 and 600),
  status text not null default 'pending' check (status in ('pending','accepted','declined','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marriage_contact_requests_unique_sender unique(request_id,sender_id),
  constraint marriage_contact_requests_distinct_users check(sender_id <> recipient_id)
);
create index if not exists marriage_contact_requests_recipient_idx on public.marriage_contact_requests(recipient_id, created_at desc);
create index if not exists marriage_contact_requests_sender_idx on public.marriage_contact_requests(sender_id, created_at desc);
alter table public.marriage_contact_requests enable row level security;
drop policy if exists marriage_contact_requests_read_parties on public.marriage_contact_requests;
create policy marriage_contact_requests_read_parties on public.marriage_contact_requests for select to authenticated
using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()) or public.marriage_is_admin());
drop policy if exists marriage_contact_requests_sender_insert on public.marriage_contact_requests;
create policy marriage_contact_requests_sender_insert on public.marriage_contact_requests for insert to authenticated
with check (
 sender_id = (select auth.uid())
 and exists (select 1 from public.marriage_members m where m.user_id = (select auth.uid()) and m.status = 'approved')
 and exists (select 1 from public.marriage_members recipient where recipient.user_id = recipient_id and recipient.status = 'approved')
 and exists (select 1 from public.marriage_requests r where r.id = request_id and r.member_id = recipient_id and r.is_published = true)
);
drop policy if exists marriage_contact_requests_admin_manage on public.marriage_contact_requests;
create policy marriage_contact_requests_admin_manage on public.marriage_contact_requests for all to authenticated
using (public.marriage_is_admin()) with check (public.marriage_is_admin());
drop policy if exists marriage_requests_owner_read on public.marriage_requests;
create policy marriage_requests_owner_read on public.marriage_requests for select to authenticated
using (member_id = (select auth.uid()));
create or replace function public.marriage_request_owner_stats(p_request_id uuid)
returns table(likes_count bigint, views_count bigint, contact_requests_count bigint)
language plpgsql stable security definer set search_path = public, auth, pg_temp
as $function$
declare owner_id uuid;
begin
 select r.member_id into owner_id from public.marriage_requests r where r.id = p_request_id;
 if owner_id is null then raise exception 'الطلب غير موجود'; end if;
 if owner_id <> auth.uid() and not public.marriage_is_admin() then raise exception 'غير مسموح بعرض إحصائيات هذا الطلب'; end if;
 return query select
  (select count(*) from public.marriage_request_likes l where l.request_id = p_request_id),
  (select count(*) from public.marriage_request_views v where v.request_id = p_request_id),
  (select count(*) from public.marriage_contact_requests c where c.request_id = p_request_id);
end;
$function$;
revoke all on function public.marriage_request_owner_stats(uuid) from public;
grant execute on function public.marriage_request_owner_stats(uuid) to authenticated;
create or replace function public.marriage_respond_contact_request(p_contact_request_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path = public, auth, pg_temp
as $function$
begin
 if p_status not in ('accepted','declined') then raise exception 'الحالة المطلوبة غير صالحة'; end if;
 update public.marriage_contact_requests set status=p_status,updated_at=now()
 where id=p_contact_request_id and recipient_id=auth.uid() and status='pending';
 return found;
end;
$function$;
revoke all on function public.marriage_respond_contact_request(uuid,text) from public;
grant execute on function public.marriage_respond_contact_request(uuid,text) to authenticated;
grant select,insert on public.marriage_contact_requests to authenticated;
