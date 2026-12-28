
create table if not exists public.marriage_social_launch_settings (
 id boolean primary key default true check (id),
 community_enabled boolean not null default true,
 release_at timestamptz,
 teaser text not null default 'زواج بوك يستعد لاستقبالكم. نلتقي قريباً!',
 updated_at timestamptz not null default now()
);
insert into public.marriage_social_launch_settings(id,community_enabled)
values(true,true) on conflict(id) do nothing;
alter table public.marriage_social_launch_settings enable row level security;
revoke all on public.marriage_social_launch_settings from anon,authenticated;
grant select on public.marriage_social_launch_settings to anon,authenticated;
grant update on public.marriage_social_launch_settings to authenticated;
drop policy if exists marriage_social_launch_public_read on public.marriage_social_launch_settings;
create policy marriage_social_launch_public_read on public.marriage_social_launch_settings
for select to anon,authenticated using (true);
drop policy if exists marriage_social_launch_admin_update on public.marriage_social_launch_settings;
create policy marriage_social_launch_admin_update on public.marriage_social_launch_settings
for update to authenticated using (public.marriage_is_admin()) with check (public.marriage_is_admin());
