
drop policy if exists marriage_packages_read on public.marriage_vip_packages;
create policy marriage_packages_read on public.marriage_vip_packages
for select to authenticated
using (
 (select public.marriage_is_admin())
 or (
  exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')
  and (
   active=true or exists(
    select 1 from public.marriage_vip_subscriptions s
    where s.package_id=marriage_vip_packages.id and s.user_id=(select auth.uid())
      and s.active=true and s.payment_status in ('paid','waived')
      and s.starts_at<=now() and s.ends_at>now()
   )
  )
 )
);
