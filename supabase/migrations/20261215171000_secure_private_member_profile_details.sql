create schema if not exists private;

create table if not exists private.marriage_member_profile_details (
  user_id uuid primary key references auth.users(id) on delete cascade,
  residence_country text,
  residence_city text,
  origin_city text,
  occupation text,
  annual_income_range text,
  profile_bio text,
  share_income boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint marriage_profile_income_range_check check (
    annual_income_range is null or annual_income_range in
    ('prefer_not','under_5000','5000_15000','15000_30000','30000_60000','60000_plus')
  ),
  constraint marriage_profile_detail_lengths_check check (
    (residence_country is null or char_length(residence_country) <= 80) and
    (residence_city is null or char_length(residence_city) <= 80) and
    (origin_city is null or char_length(origin_city) <= 100) and
    (occupation is null or char_length(occupation) <= 100) and
    (profile_bio is null or char_length(profile_bio) <= 700)
  )
);

alter table private.marriage_member_profile_details enable row level security;
revoke all on private.marriage_member_profile_details from public, anon, authenticated;

alter table public.marriage_member_profiles
  drop column if exists residence_country,
  drop column if exists residence_city,
  drop column if exists origin_city,
  drop column if exists occupation,
  drop column if exists annual_income_range,
  drop column if exists profile_bio;

create or replace function public.marriage_get_my_profile_details()
returns table(residence_country text,residence_city text,origin_city text,occupation text,annual_income_range text,profile_bio text,share_income boolean)
language plpgsql stable security definer
set search_path = pg_catalog, public, private, auth
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  return query select d.residence_country,d.residence_city,d.origin_city,d.occupation,d.annual_income_range,d.profile_bio,d.share_income
  from private.marriage_member_profile_details d where d.user_id=auth.uid();
end;
$$;

create or replace function public.marriage_save_my_profile_details(
  p_residence_country text,p_residence_city text,p_origin_city text,p_occupation text,
  p_annual_income_range text,p_profile_bio text,p_share_income boolean
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then
    raise exception 'الملف متاح للأعضاء الموافق عليهم فقط';
  end if;
  if coalesce(char_length(p_residence_country),0)>80 or coalesce(char_length(p_residence_city),0)>80 or
     coalesce(char_length(p_origin_city),0)>100 or coalesce(char_length(p_occupation),0)>100 or
     coalesce(char_length(p_profile_bio),0)>700 then raise exception 'تجاوز أحد الحقول الحد المسموح'; end if;
  if p_annual_income_range is not null and p_annual_income_range not in
    ('prefer_not','under_5000','5000_15000','15000_30000','30000_60000','60000_plus') then
    raise exception 'نطاق الدخل غير صالح';
  end if;
  insert into private.marriage_member_profile_details(user_id,residence_country,residence_city,origin_city,occupation,annual_income_range,profile_bio,share_income,updated_at)
  values(auth.uid(),nullif(btrim(p_residence_country),''),nullif(btrim(p_residence_city),''),nullif(btrim(p_origin_city),''),nullif(btrim(p_occupation),''),p_annual_income_range,nullif(btrim(p_profile_bio),''),coalesce(p_share_income,false),now())
  on conflict(user_id) do update set residence_country=excluded.residence_country,residence_city=excluded.residence_city,
  origin_city=excluded.origin_city,occupation=excluded.occupation,annual_income_range=excluded.annual_income_range,
  profile_bio=excluded.profile_bio,share_income=excluded.share_income,updated_at=now();
  return true;
end;
$$;

revoke all on function public.marriage_get_my_profile_details() from public,anon;
grant execute on function public.marriage_get_my_profile_details() to authenticated;
revoke all on function public.marriage_save_my_profile_details(text,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.marriage_save_my_profile_details(text,text,text,text,text,text,boolean) to authenticated;
