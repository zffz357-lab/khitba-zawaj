-- The combined member/admin insert policy already preserves the member checks.
drop policy if exists marriage_requests_member_insert on public.marriage_requests;
