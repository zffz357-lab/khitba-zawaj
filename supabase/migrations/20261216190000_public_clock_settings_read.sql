-- Public visitors may read only the three non-sensitive clock display settings.
-- All other admin settings remain protected by the existing admin-only RLS policy.
grant select on table public.marriage_admin_settings to anon;
drop policy if exists marriage_public_clock_settings_read on public.marriage_admin_settings;
create policy marriage_public_clock_settings_read
on public.marriage_admin_settings
for select
to anon
using (setting_key in ('timezone','clock_display','clock_position'));
