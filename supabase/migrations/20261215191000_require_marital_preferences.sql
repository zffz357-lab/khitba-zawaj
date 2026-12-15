alter table public.marriage_requests
  alter column marital_status set not null;

alter table public.marriage_requests
  drop constraint if exists marriage_requests_preferred_statuses_required_check,
  add constraint marriage_requests_preferred_statuses_required_check
    check (cardinality(preferred_partner_statuses) > 0);
