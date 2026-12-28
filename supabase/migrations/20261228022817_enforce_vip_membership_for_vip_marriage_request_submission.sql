drop policy if exists marriage_requests_member_or_admin_insert on public.marriage_requests;
create policy marriage_requests_member_or_admin_insert
on public.marriage_requests
for insert
to authenticated
with check (
  public.marriage_is_admin()
  or (
    member_id=(select auth.uid())
    and is_published=false
    and banner_enabled=false
    and banner_mode='none'
    and banner_priority=0
    and admin_badge is null
    and exists (
      select 1 from public.marriage_members m
      where m.user_id=(select auth.uid())
        and m.status='approved'
        and m.gender=marriage_requests.gender
    )
    and (
      (marriage_requests.gender='female' and marriage_requests.request_type='VIP')
      or
      (marriage_requests.gender='male' and marriage_requests.request_type='عادي')
      or
      (marriage_requests.gender='male' and marriage_requests.request_type='VIP'
        and public.marriage_social_has_feature((select auth.uid()),'publish_text'))
    )
  )
);
