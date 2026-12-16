-- Allow the public site to read only the latest approved update announcement.
-- Drafts and announcement history remain visible only through the existing admin-only policy.
drop policy if exists marriage_public_clock_settings_read on public.marriage_admin_settings;
drop policy if exists marriage_public_site_settings_read on public.marriage_admin_settings;
create policy marriage_public_site_settings_read
on public.marriage_admin_settings
for select
to anon, authenticated
using (setting_key in ('timezone','clock_display','clock_position','latest_update_announcement'));
grant select on table public.marriage_admin_settings to anon, authenticated;
