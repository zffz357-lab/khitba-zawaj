drop index if exists public.marriage_social_inventory_catalog_code_uidx;
create index if not exists marriage_social_profile_views_viewer_idx
  on public.marriage_social_profile_views(viewer_id);
create index if not exists marriage_social_profile_view_events_profile_idx
  on public.marriage_social_profile_view_events(profile_id);
