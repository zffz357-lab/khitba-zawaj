alter table public.marriage_requests
  add column if not exists weight_kg numeric(5,1),
  add column if not exists weight_accuracy text,
  add column if not exists height_cm numeric(5,1),
  add column if not exists height_accuracy text;

alter table public.marriage_requests
  drop constraint if exists marriage_requests_weight_range,
  add constraint marriage_requests_weight_range
    check (weight_kg is null or weight_kg between 25 and 350),
  drop constraint if exists marriage_requests_weight_accuracy,
  add constraint marriage_requests_weight_accuracy
    check ((weight_kg is null and weight_accuracy is null) or
           (weight_kg is not null and weight_accuracy in ('exact','approximate'))),
  drop constraint if exists marriage_requests_height_range,
  add constraint marriage_requests_height_range
    check (height_cm is null or height_cm between 100 and 250),
  drop constraint if exists marriage_requests_height_accuracy,
  add constraint marriage_requests_height_accuracy
    check ((height_cm is null and height_accuracy is null) or
           (height_cm is not null and height_accuracy in ('exact','approximate')));
