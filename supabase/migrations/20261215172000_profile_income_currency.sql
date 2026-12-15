alter table private.marriage_member_profile_details add column if not exists annual_income_currency text not null default 'USD';
alter table private.marriage_member_profile_details drop constraint if exists marriage_profile_income_currency_check;
alter table private.marriage_member_profile_details add constraint marriage_profile_income_currency_check
check (annual_income_currency in ('USD','SYP','EUR','TRY','SAR','AED','other'));

create or replace function public.marriage_get_my_profile_details()
returns table(residence_country text,residence_city text,origin_city text,occupation text,annual_income_range text,annual_income_currency text,profile_bio text,share_income boolean)
language plpgsql stable security definer
set search_path = pg_catalog, public, private, auth
as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 return query select d.residence_country,d.residence_city,d.origin_city,d.occupation,d.annual_income_range,d.annual_income_currency,d.profile_bio,d.share_income
 from private.marriage_member_profile_details d where d.user_id=auth.uid();
end;
$$;

create or replace function public.marriage_save_my_profile_details(
 p_residence_country text,p_residence_city text,p_origin_city text,p_occupation text,
 p_annual_income_range text,p_annual_income_currency text,p_profile_bio text,p_share_income boolean
)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'الملف متاح للأعضاء الموافق عليهم فقط'; end if;
 if coalesce(char_length(p_residence_country),0)>80 or coalesce(char_length(p_residence_city),0)>80 or coalesce(char_length(p_origin_city),0)>100 or coalesce(char_length(p_occupation),0)>100 or coalesce(char_length(p_profile_bio),0)>700 then raise exception 'تجاوز أحد الحقول الحد المسموح'; end if;
 if p_annual_income_range is not null and p_annual_income_range not in ('prefer_not','under_5000','5000_15000','15000_30000','30000_60000','60000_plus') then raise exception 'نطاق الدخل غير صالح'; end if;
 if p_annual_income_currency not in ('USD','SYP','EUR','TRY','SAR','AED','other') then raise exception 'عملة الدخل غير صالحة'; end if;
 insert into private.marriage_member_profile_details(user_id,residence_country,residence_city,origin_city,occupation,annual_income_range,annual_income_currency,profile_bio,share_income,updated_at)
 values(auth.uid(),nullif(btrim(p_residence_country),''),nullif(btrim(p_residence_city),''),nullif(btrim(p_origin_city),''),nullif(btrim(p_occupation),''),p_annual_income_range,p_annual_income_currency,nullif(btrim(p_profile_bio),''),coalesce(p_share_income,false),now())
 on conflict(user_id) do update set residence_country=excluded.residence_country,residence_city=excluded.residence_city,origin_city=excluded.origin_city,occupation=excluded.occupation,annual_income_range=excluded.annual_income_range,annual_income_currency=excluded.annual_income_currency,profile_bio=excluded.profile_bio,share_income=excluded.share_income,updated_at=now();
 return true;
end;
$$;
revoke all on function public.marriage_get_my_profile_details() from public,anon;
grant execute on function public.marriage_get_my_profile_details() to authenticated;
revoke all on function public.marriage_save_my_profile_details(text,text,text,text,text,text,text,boolean) from public,anon;
grant execute on function public.marriage_save_my_profile_details(text,text,text,text,text,text,text,boolean) to authenticated;
