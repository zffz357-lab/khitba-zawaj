-- Admin settings are only needed by authenticated administrators.
revoke all on table public.marriage_admin_settings from anon;
