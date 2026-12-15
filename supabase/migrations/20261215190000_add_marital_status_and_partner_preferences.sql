alter table public.marriage_requests
  add column if not exists marital_status text,
  add column if not exists preferred_partner_statuses text[] not null default '{}',
  add column if not exists accepts_polygamy boolean not null default false;

alter table public.marriage_requests
  drop constraint if exists marriage_requests_marital_status_check,
  add constraint marriage_requests_marital_status_check
    check (marital_status is null
      or (gender = 'male' and marital_status in ('single','divorced','widowed','married'))
      or (gender = 'female' and marital_status in ('single','divorced','widowed'))),
  drop constraint if exists marriage_requests_preferred_partner_statuses_check,
  add constraint marriage_requests_preferred_partner_statuses_check
    check ((gender = 'male' and preferred_partner_statuses <@ array['any','single','divorced','widowed']::text[])
      or (gender = 'female' and preferred_partner_statuses <@ array['any','single','divorced','widowed','married']::text[])),
  drop constraint if exists marriage_requests_accepts_polygamy_check,
  add constraint marriage_requests_accepts_polygamy_check
    check ((gender = 'female' or accepts_polygamy = false)
      and (gender <> 'female' or not ('married' = any(preferred_partner_statuses)) or accepts_polygamy = true));
