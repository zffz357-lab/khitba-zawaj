-- Keep one SELECT policy per role/action and separate administrator write policies.
drop policy if exists marriage_public_banners_admin_all on public.marriage_public_banners;
drop policy if exists marriage_public_banners_public_read on public.marriage_public_banners;

create policy marriage_public_banners_public_read
on public.marriage_public_banners for select to anon
using (active=true and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()));

create policy marriage_public_banners_authenticated_read
on public.marriage_public_banners for select to authenticated
using (
  public.marriage_is_admin()
  or (active=true and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()))
);

create policy marriage_public_banners_admin_insert
on public.marriage_public_banners for insert to authenticated
with check (public.marriage_is_admin());

create policy marriage_public_banners_admin_update
on public.marriage_public_banners for update to authenticated
using (public.marriage_is_admin())
with check (public.marriage_is_admin());

create policy marriage_public_banners_admin_delete
on public.marriage_public_banners for delete to authenticated
using (public.marriage_is_admin());

drop policy if exists marriage_requests_admin_manage on public.marriage_requests;
drop policy if exists marriage_requests_owner_read on public.marriage_requests;

create policy marriage_requests_member_or_admin_insert
on public.marriage_requests for insert to authenticated
with check (
  public.marriage_is_admin()
  or (
    member_id=(select auth.uid())
    and is_published=false
    and banner_enabled=false
    and banner_mode='none'
    and banner_priority=0
    and admin_badge is null
    and exists(
      select 1 from public.marriage_members m
      where m.user_id=(select auth.uid())
        and m.status='approved'
        and m.gender=marriage_requests.gender
    )
  )
);

create policy marriage_requests_admin_update
on public.marriage_requests for update to authenticated
using (public.marriage_is_admin())
with check (public.marriage_is_admin());

create policy marriage_requests_admin_delete
on public.marriage_requests for delete to authenticated
using (public.marriage_is_admin());

drop policy if exists marriage_packages_admin_manage on public.marriage_vip_packages;

create policy marriage_packages_admin_insert
on public.marriage_vip_packages for insert to authenticated
with check (public.marriage_is_admin());

create policy marriage_packages_admin_update
on public.marriage_vip_packages for update to authenticated
using (public.marriage_is_admin())
with check (public.marriage_is_admin());

create policy marriage_packages_admin_delete
on public.marriage_vip_packages for delete to authenticated
using (public.marriage_is_admin());

drop policy if exists marriage_subscriptions_admin_manage on public.marriage_vip_subscriptions;

create policy marriage_subscriptions_admin_insert
on public.marriage_vip_subscriptions for insert to authenticated
with check (public.marriage_is_admin());

create policy marriage_subscriptions_admin_update
on public.marriage_vip_subscriptions for update to authenticated
using (public.marriage_is_admin())
with check (public.marriage_is_admin());

create policy marriage_subscriptions_admin_delete
on public.marriage_vip_subscriptions for delete to authenticated
using (public.marriage_is_admin());
