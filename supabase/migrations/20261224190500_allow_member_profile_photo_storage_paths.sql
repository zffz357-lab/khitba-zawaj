drop policy if exists marriage_profiles_insert on public.marriage_member_profiles;
create policy marriage_profiles_insert on public.marriage_member_profiles for insert to authenticated
with check(
 user_id=(select auth.uid()) and exists(
  select 1 from public.marriage_members m where m.user_id=(select auth.uid()) and m.status='approved'
  and (
   (m.gender='female' and (marriage_member_profiles.avatar=any(array['👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽']) or marriage_member_profiles.avatar ~ ('^'||(select auth.uid())::text||'/avatars/[A-Za-z0-9._-]+$')))
   or (m.gender='male' and (marriage_member_profiles.avatar=any(array['👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼']) or marriage_member_profiles.avatar ~ ('^'||(select auth.uid())::text||'/avatars/[A-Za-z0-9._-]+$')))
  )
 )
);
