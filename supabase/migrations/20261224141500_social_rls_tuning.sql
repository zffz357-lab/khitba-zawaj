-- Tighten community policies and enforce media entitlement before upload.
create or replace function public.marriage_social_can_upload_media()
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select auth.uid() is not null
 and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved')
 and public.marriage_social_feature_allowed('publish_media',auth.uid());
$$;
revoke all on function public.marriage_social_can_upload_media() from public,anon;
grant execute on function public.marriage_social_can_upload_media() to authenticated;

drop policy if exists marriage_social_settings_read on public.marriage_social_settings;
drop policy if exists marriage_social_settings_admin on public.marriage_social_settings;
create policy marriage_social_settings_read on public.marriage_social_settings for select to authenticated
using(public.marriage_is_admin() or exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'));
create policy marriage_social_settings_admin_update on public.marriage_social_settings for update to authenticated
using(public.marriage_is_admin()) with check(public.marriage_is_admin());
create policy marriage_social_settings_admin_insert on public.marriage_social_settings for insert to authenticated
with check(public.marriage_is_admin());
create policy marriage_social_settings_admin_delete on public.marriage_social_settings for delete to authenticated
using(public.marriage_is_admin());

drop policy if exists marriage_social_posts_read on public.marriage_social_posts;
drop policy if exists marriage_social_posts_admin on public.marriage_social_posts;
create policy marriage_social_posts_read on public.marriage_social_posts for select to authenticated
using(public.marriage_is_admin() or (status='published' and (post_type='post' or (post_type='story' and expires_at>now()))
 and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved')));
create policy marriage_social_posts_admin_insert on public.marriage_social_posts for insert to authenticated with check(public.marriage_is_admin());
create policy marriage_social_posts_admin_update on public.marriage_social_posts for update to authenticated using(public.marriage_is_admin()) with check(public.marriage_is_admin());
create policy marriage_social_posts_admin_delete on public.marriage_social_posts for delete to authenticated using(public.marriage_is_admin());

drop policy if exists marriage_social_likes_read on public.marriage_social_likes;
create policy marriage_social_likes_read on public.marriage_social_likes for select to authenticated
using(exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'));
drop policy if exists marriage_social_comments_read on public.marriage_social_comments;
create policy marriage_social_comments_read on public.marriage_social_comments for select to authenticated
using(status='published' and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'));
drop policy if exists marriage_social_follows_read on public.marriage_social_follows;
create policy marriage_social_follows_read on public.marriage_social_follows for select to authenticated
using(follower_id=(select auth.uid()) or followed_id=(select auth.uid()) or exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'));
drop policy if exists marriage_social_notifications_read on public.marriage_social_notifications;
create policy marriage_social_notifications_read on public.marriage_social_notifications for select to authenticated using(recipient_id=(select auth.uid()));
drop policy if exists marriage_social_notifications_update on public.marriage_social_notifications;
create policy marriage_social_notifications_update on public.marriage_social_notifications for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
drop policy if exists marriage_social_activity_read on public.marriage_social_activity;
create policy marriage_social_activity_read on public.marriage_social_activity for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists marriage_social_catalog_read on public.marriage_social_inventory_catalog;
create policy marriage_social_catalog_read on public.marriage_social_inventory_catalog for select to authenticated
using(active and exists(select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'));
drop policy if exists marriage_social_inventory_read on public.marriage_social_inventory;
create policy marriage_social_inventory_read on public.marriage_social_inventory for select to authenticated using(user_id=(select auth.uid()));

drop policy if exists marriage_social_gifts_read on public.marriage_social_vip_gift_requests;
drop policy if exists marriage_social_gifts_admin on public.marriage_social_vip_gift_requests;
create policy marriage_social_gifts_read on public.marriage_social_vip_gift_requests for select to authenticated
using(giver_id=(select auth.uid()) or recipient_id=(select auth.uid()) or public.marriage_is_admin());
create policy marriage_social_gifts_admin_update on public.marriage_social_vip_gift_requests for update to authenticated
using(public.marriage_is_admin()) with check(public.marriage_is_admin());
create policy marriage_social_gifts_admin_insert on public.marriage_social_vip_gift_requests for insert to authenticated
with check(public.marriage_is_admin());
create policy marriage_social_gifts_admin_delete on public.marriage_social_vip_gift_requests for delete to authenticated
using(public.marriage_is_admin());

drop policy if exists marriage_social_media_upload on storage.objects;
create policy marriage_social_media_upload on storage.objects for insert to authenticated
with check(bucket_id='marriage-social-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
 and public.marriage_social_can_upload_media());
