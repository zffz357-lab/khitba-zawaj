-- Anonymous visitors may read active banners, but cannot modify them.
revoke all on table public.marriage_public_banners from anon;
grant select on table public.marriage_public_banners to anon;
