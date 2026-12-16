-- Add covering indexes for foreign keys flagged by the database advisor.
create index if not exists marriage_request_private_contacts_member_id_idx on private.marriage_request_private_contacts(member_id);
create index if not exists marriage_chat_messages_sender_id_idx on public.marriage_chat_messages(sender_id);
create index if not exists marriage_request_likes_user_id_idx on public.marriage_request_likes(user_id);
create index if not exists marriage_support_messages_user_id_idx on public.marriage_support_messages(user_id);
create index if not exists marriage_vip_subscriptions_package_id_idx on public.marriage_vip_subscriptions(package_id);

-- Evaluate auth.uid() once per statement rather than once per candidate row.
drop policy if exists marriage_admins_read_self on public.marriage_admins;
create policy marriage_admins_read_self on public.marriage_admins for select to authenticated using (user_id=(select auth.uid()));

drop policy if exists marriage_members_read_own_or_admin on public.marriage_members;
create policy marriage_members_read_own_or_admin on public.marriage_members for select to authenticated using ((user_id=(select auth.uid())) or public.marriage_is_admin());

drop policy if exists marriage_members_insert_own on public.marriage_members;
create policy marriage_members_insert_own on public.marriage_members for insert to authenticated
with check (user_id=(select auth.uid()) and status='pending' and vip_women_access=false and vip_men_access=false and adult_confirmed is true and terms_version='2026-12-15-v1' and terms_accepted_at is not null);

drop policy if exists marriage_profiles_insert on public.marriage_member_profiles;
create policy marriage_profiles_insert on public.marriage_member_profiles for insert to authenticated
with check (
 user_id=(select auth.uid()) and exists(
  select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'
   and ((m.gender='female' and marriage_member_profiles.avatar=any(array['👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽']::text[]))
     or (m.gender='male' and marriage_member_profiles.avatar=any(array['👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼']::text[])))
 )
);

drop policy if exists marriage_profiles_update on public.marriage_member_profiles;
create policy marriage_profiles_update on public.marriage_member_profiles for update to authenticated
using ((user_id=(select auth.uid())) or public.marriage_is_admin())
with check (
 ((user_id=(select auth.uid())) or public.marriage_is_admin())
 and (public.marriage_is_admin() or exists(
  select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'
   and ((m.gender='female' and marriage_member_profiles.avatar=any(array['👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽']::text[]))
     or (m.gender='male' and marriage_member_profiles.avatar=any(array['👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼']::text[])))
 ))
);

drop policy if exists marriage_likes_self_insert on public.marriage_request_likes;
create policy marriage_likes_self_insert on public.marriage_request_likes for insert to authenticated
with check (user_id=(select auth.uid()) and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved') and public.marriage_viewer_can_access_request(request_id));

drop policy if exists marriage_likes_self_delete on public.marriage_request_likes;
create policy marriage_likes_self_delete on public.marriage_request_likes for delete to authenticated using (user_id=(select auth.uid()));

drop policy if exists marriage_packages_read on public.marriage_vip_packages;
create policy marriage_packages_read on public.marriage_vip_packages for select to authenticated
using (public.marriage_is_admin() or (active=true and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')));

drop policy if exists marriage_subscriptions_read_own_or_admin on public.marriage_vip_subscriptions;
create policy marriage_subscriptions_read_own_or_admin on public.marriage_vip_subscriptions for select to authenticated using ((user_id=(select auth.uid())) or public.marriage_is_admin());
