alter table public.marriage_members
  alter column terms_accepted_at set default now();
