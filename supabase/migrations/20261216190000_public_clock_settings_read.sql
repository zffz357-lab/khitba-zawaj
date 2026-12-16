-- Public visitors may read only the three non-sensitive clock display settings.
-- All other admin settings remain protected by the existing admin-only RLS policy.
grant select on table public.marriage_admin_settings to anon;
drop policy if exists marriage_public_clock_settings_read on public.marriage_admin_settings;
create policy marriage_public_clock_settings_read
on public.marriage_admin_settings
for select
to anon
using (setting_key in ('timezone','clock_display','clock_position'));

insert into public.marriage_admin_settings (setting_key,setting_value,updated_at)
values
 ('timezone','Asia/Damascus',now()),
 ('clock_display','true',now()),
 ('clock_position','top',now())
on conflict (setting_key) do nothing;
