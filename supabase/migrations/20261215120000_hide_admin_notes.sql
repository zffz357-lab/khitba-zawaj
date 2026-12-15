-- Hide internal admin notes from regular members.
-- Members that can view other people's published requests could previously
-- read admin_note on those rows. Column-level grants now exclude admin_note;
-- the admin panel reads notes through an admin-only function instead.
-- Rollback: grant select on the three tables to authenticated, drop the function.

revoke select on public.marriage_requests from anon, authenticated;
grant select (id, member_id, gender, age, job, city, religion, preferred_religion,
  age_from, age_to, about, partner, contact_method, financial_level, request_type,
  is_published, starts_at, ends_at, admin_badge, badge_color, card_theme, banner_mode,
  banner_priority, banner_until, created_at, updated_at, archived_at, banner_enabled)
  on public.marriage_requests to authenticated;

revoke select on public.marriage_members from anon, authenticated;
grant select (user_id, phone, gender, status, vip_women_access, vip_men_access,
  created_at, reviewed_at) on public.marriage_members to authenticated;

revoke select on public.marriage_vip_subscriptions from anon, authenticated;
grant select (id, user_id, package_id, audience, starts_at, ends_at, payment_status,
  active, created_at) on public.marriage_vip_subscriptions to authenticated;

create or replace function public.marriage_admin_request_notes()
returns table(id uuid, admin_note text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select r.id, r.admin_note from public.marriage_requests r
  where public.marriage_is_admin();
$$;
revoke all on function public.marriage_admin_request_notes() from public, anon;
grant execute on function public.marriage_admin_request_notes() to authenticated;
