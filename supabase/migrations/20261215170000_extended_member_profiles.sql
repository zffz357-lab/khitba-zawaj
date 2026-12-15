alter table public.marriage_member_profiles
  add column if not exists residence_country text,
  add column if not exists residence_city text,
  add column if not exists origin_city text,
  add column if not exists occupation text,
  add column if not exists annual_income_range text,
  add column if not exists profile_bio text;

alter table public.marriage_member_profiles
  drop constraint if exists marriage_member_profiles_income_range_check;
alter table public.marriage_member_profiles
  add constraint marriage_member_profiles_income_range_check
  check (annual_income_range is null or annual_income_range in
    ('prefer_not','under_5000','5000_15000','15000_30000','30000_60000','60000_plus'));

alter table public.marriage_member_profiles
  drop constraint if exists marriage_member_profiles_profile_lengths_check;
alter table public.marriage_member_profiles
  add constraint marriage_member_profiles_profile_lengths_check
  check (
    (residence_country is null or char_length(residence_country) <= 80) and
    (residence_city is null or char_length(residence_city) <= 80) and
    (origin_city is null or char_length(origin_city) <= 100) and
    (occupation is null or char_length(occupation) <= 100) and
    (profile_bio is null or char_length(profile_bio) <= 700)
  );
