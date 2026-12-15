alter table public.marriage_requests
  add column if not exists wants_children text,
  add column if not exists has_children text,
  add column if not exists smoking_status text;

alter table public.marriage_requests
  drop constraint if exists marriage_requests_wants_children_check,
  add constraint marriage_requests_wants_children_check
    check (wants_children is null or wants_children in ('yes','no','depends','prefer_not_to_say')),
  drop constraint if exists marriage_requests_has_children_check,
  add constraint marriage_requests_has_children_check
    check (has_children is null or has_children in ('yes','no','prefer_not_to_say')),
  drop constraint if exists marriage_requests_smoking_status_check,
  add constraint marriage_requests_smoking_status_check
    check (smoking_status is null or smoking_status in ('smoker','non_smoker','prefer_not_to_say'));
