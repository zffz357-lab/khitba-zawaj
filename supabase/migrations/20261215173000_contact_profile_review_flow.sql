-- Extended private member profiles and reviewed introduction requests.
alter table private.marriage_member_profile_details
  add column if not exists age integer,
  add column if not exists city text,
  add column if not exists marital_status text,
  add column if not exists education_level text,
  add column if not exists education_specialty text,
  add column if not exists height_cm numeric,
  add column if not exists height_accuracy text,
  add column if not exists weight_kg numeric,
  add column if not exists weight_accuracy text,
  add column if not exists wants_children text,
  add column if not exists has_children text,
  add column if not exists smoking_status text,
  add column if not exists hobbies text[] not null default '{}',
  add column if not exists religion text,
  add column if not exists financial_level text;

alter table private.marriage_member_profile_details
  drop constraint if exists marriage_profile_age_check,
  drop constraint if exists marriage_profile_marital_status_check,
  drop constraint if exists marriage_profile_education_check,
  drop constraint if exists marriage_profile_height_check,
  drop constraint if exists marriage_profile_height_accuracy_check,
  drop constraint if exists marriage_profile_weight_check,
  drop constraint if exists marriage_profile_weight_accuracy_check,
  drop constraint if exists marriage_profile_children_check,
  drop constraint if exists marriage_profile_smoking_check,
  drop constraint if exists marriage_profile_hobbies_check,
  drop constraint if exists marriage_profile_extra_lengths_check;

alter table private.marriage_member_profile_details
  add constraint marriage_profile_age_check check (age is null or age between 18 and 90),
  add constraint marriage_profile_marital_status_check check (marital_status is null or marital_status in ('single','divorced','widowed','married')),
  add constraint marriage_profile_education_check check (education_level is null or education_level in ('ابتدائي','إعدادي','ثانوي','جامعي','primary','preparatory','secondary','university')),
  add constraint marriage_profile_height_check check (height_cm is null or height_cm between 100 and 250),
  add constraint marriage_profile_height_accuracy_check check ((height_cm is null and height_accuracy is null) or (height_cm is not null and height_accuracy in ('exact','approximate'))),
  add constraint marriage_profile_weight_check check (weight_kg is null or weight_kg between 25 and 350),
  add constraint marriage_profile_weight_accuracy_check check ((weight_kg is null and weight_accuracy is null) or (weight_kg is not null and weight_accuracy in ('exact','approximate'))),
  add constraint marriage_profile_children_check check ((wants_children is null or wants_children in ('yes','no','depends','prefer_not_to_say')) and (has_children is null or has_children in ('yes','no','prefer_not_to_say'))),
  add constraint marriage_profile_smoking_check check (smoking_status is null or smoking_status in ('smoker','non_smoker','prefer_not_to_say')),
  add constraint marriage_profile_hobbies_check check (cardinality(hobbies) <= 5),
  add constraint marriage_profile_extra_lengths_check check (
    (city is null or char_length(city)<=80) and (education_specialty is null or char_length(education_specialty)<=120)
    and (religion is null or char_length(religion)<=80) and (financial_level is null or char_length(financial_level)<=80)
  );

alter table public.marriage_contact_requests
  add column if not exists profile_viewed_at timestamptz,
  add column if not exists read_at timestamptz;

create or replace function public.marriage_get_my_profile_details_v2()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  return coalesce((select to_jsonb(d)-'user_id'-'updated_at' from private.marriage_member_profile_details d where d.user_id=auth.uid()),'{}'::jsonb);
end;
$$;

create or replace function public.marriage_save_my_profile_details_v2(p_details jsonb)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare v_gender text; v_marital text; v_hobbies text[];
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  select gender into v_gender from public.marriage_members where user_id=auth.uid() and status='approved';
  if not found then raise exception 'الملف متاح للأعضاء الموافق عليهم فقط'; end if;
  v_marital:=nullif(p_details->>'marital_status','');
  if v_marital is not null and not ((v_gender='male' and v_marital in ('single','divorced','widowed','married')) or (v_gender='female' and v_marital in ('single','divorced','widowed'))) then raise exception 'الحالة الاجتماعية غير مناسبة لنوع الحساب'; end if;
  if coalesce(char_length(p_details->>'residence_country'),0)>80 or coalesce(char_length(p_details->>'residence_city'),0)>80 or coalesce(char_length(p_details->>'origin_city'),0)>100 or coalesce(char_length(p_details->>'city'),0)>80 or coalesce(char_length(p_details->>'occupation'),0)>100 or coalesce(char_length(p_details->>'education_specialty'),0)>120 or coalesce(char_length(p_details->>'profile_bio'),0)>700 then raise exception 'تجاوز أحد الحقول الحد المسموح'; end if;
  if nullif(p_details->>'annual_income_range','') is not null and p_details->>'annual_income_range' not in ('prefer_not','under_5000','5000_15000','15000_30000','30000_60000','60000_plus') then raise exception 'نطاق الدخل غير صالح'; end if;
  if nullif(p_details->>'annual_income_currency','') is not null and p_details->>'annual_income_currency' not in ('USD','SYP','EUR','TRY','SAR','AED','other') then raise exception 'عملة الدخل غير صالحة'; end if;
  if nullif(p_details->>'education_level','') is not null and p_details->>'education_level' not in ('ابتدائي','إعدادي','ثانوي','جامعي','primary','preparatory','secondary','university') then raise exception 'المستوى التعليمي غير صالح'; end if;
  if nullif(p_details->>'height_accuracy','') is not null and p_details->>'height_accuracy' not in ('exact','approximate') then raise exception 'دقة الطول غير صالحة'; end if;
  if nullif(p_details->>'weight_accuracy','') is not null and p_details->>'weight_accuracy' not in ('exact','approximate') then raise exception 'دقة الوزن غير صالحة'; end if;
  if nullif(p_details->>'wants_children','') is not null and p_details->>'wants_children' not in ('yes','no','depends','prefer_not_to_say') then raise exception 'قيمة تفضيل الأطفال غير صالحة'; end if;
  if nullif(p_details->>'has_children','') is not null and p_details->>'has_children' not in ('yes','no','prefer_not_to_say') then raise exception 'قيمة وجود أطفال غير صالحة'; end if;
  if nullif(p_details->>'smoking_status','') is not null and p_details->>'smoking_status' not in ('smoker','non_smoker','prefer_not_to_say') then raise exception 'حالة التدخين غير صالحة'; end if;
  select coalesce(array_agg(value),'{}') into v_hobbies from jsonb_array_elements_text(coalesce(p_details->'hobbies','[]'::jsonb)) as x(value);
  if cardinality(v_hobbies)>5 then raise exception 'يمكن اختيار خمس هوايات كحد أقصى'; end if;
  insert into private.marriage_member_profile_details(user_id,age,city,residence_country,residence_city,origin_city,occupation,annual_income_range,annual_income_currency,share_income,profile_bio,marital_status,education_level,education_specialty,height_cm,height_accuracy,weight_kg,weight_accuracy,wants_children,has_children,smoking_status,hobbies,religion,financial_level,updated_at)
  values(auth.uid(),nullif(p_details->>'age','')::integer,nullif(btrim(p_details->>'city'),''),nullif(btrim(p_details->>'residence_country'),''),nullif(btrim(p_details->>'residence_city'),''),nullif(btrim(p_details->>'origin_city'),''),nullif(btrim(p_details->>'occupation'),''),nullif(p_details->>'annual_income_range',''),coalesce(nullif(p_details->>'annual_income_currency',''),'USD'),coalesce((p_details->>'share_income')::boolean,false),nullif(btrim(p_details->>'profile_bio'),''),v_marital,nullif(p_details->>'education_level',''),nullif(btrim(p_details->>'education_specialty'),''),nullif(p_details->>'height_cm','')::numeric,nullif(p_details->>'height_accuracy',''),nullif(p_details->>'weight_kg','')::numeric,nullif(p_details->>'weight_accuracy',''),nullif(p_details->>'wants_children',''),nullif(p_details->>'has_children',''),nullif(p_details->>'smoking_status',''),v_hobbies,nullif(btrim(p_details->>'religion'),''),nullif(btrim(p_details->>'financial_level'),''),now())
  on conflict(user_id) do update set age=excluded.age,city=excluded.city,residence_country=excluded.residence_country,residence_city=excluded.residence_city,origin_city=excluded.origin_city,occupation=excluded.occupation,annual_income_range=excluded.annual_income_range,annual_income_currency=excluded.annual_income_currency,share_income=excluded.share_income,profile_bio=excluded.profile_bio,marital_status=excluded.marital_status,education_level=excluded.education_level,education_specialty=excluded.education_specialty,height_cm=excluded.height_cm,height_accuracy=excluded.height_accuracy,weight_kg=excluded.weight_kg,weight_accuracy=excluded.weight_accuracy,wants_children=excluded.wants_children,has_children=excluded.has_children,smoking_status=excluded.smoking_status,hobbies=excluded.hobbies,religion=excluded.religion,financial_level=excluded.financial_level,updated_at=now();
  return true;
end;
$$;

create or replace function public.marriage_get_contact_sender_profile(p_contact_request_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare v_sender uuid; v_profile jsonb;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
  update public.marriage_contact_requests set profile_viewed_at=coalesce(profile_viewed_at,now())
   where id=p_contact_request_id and recipient_id=auth.uid() and status='pending' returning sender_id into v_sender;
  if v_sender is null then raise exception 'طلب التعارف غير موجود أو لم يعد بانتظار الرد'; end if;
  select jsonb_build_object(
    'nickname',mp.nickname,'avatar',mp.avatar,'gender',m.gender,
    'age',coalesce(d.age,r.age),'city',coalesce(d.city,d.residence_city,r.city),
    'residence_country',d.residence_country,'residence_city',d.residence_city,'origin_city',d.origin_city,
    'occupation',coalesce(d.occupation,r.job),
    'annual_income_range',case when d.share_income then d.annual_income_range else null end,
    'annual_income_currency',case when d.share_income then d.annual_income_currency else null end,
    'profile_bio',coalesce(d.profile_bio,r.about),
    'marital_status',coalesce(d.marital_status,r.marital_status),
    'education_level',coalesce(d.education_level,r.education_level),
    'education_specialty',coalesce(d.education_specialty,r.education_specialty),
    'height_cm',coalesce(d.height_cm,r.height_cm),'height_accuracy',coalesce(d.height_accuracy,r.height_accuracy),
    'weight_kg',coalesce(d.weight_kg,r.weight_kg),'weight_accuracy',coalesce(d.weight_accuracy,r.weight_accuracy),
    'wants_children',coalesce(d.wants_children,r.wants_children),'has_children',coalesce(d.has_children,r.has_children),
    'smoking_status',coalesce(d.smoking_status,r.smoking_status),
    'hobbies',case when cardinality(coalesce(d.hobbies,'{}'))>0 then d.hobbies else coalesce(r.hobbies,'{}') end,
    'religion',coalesce(d.religion,r.religion),'financial_level',coalesce(d.financial_level,r.financial_level)
  ) into v_profile
  from public.marriage_members m
  left join public.marriage_member_profiles mp on mp.user_id=m.user_id
  left join private.marriage_member_profile_details d on d.user_id=m.user_id
  left join lateral (
    select age,city,job,about,marital_status,education_level,education_specialty,height_cm,height_accuracy,
      weight_kg,weight_accuracy,wants_children,has_children,smoking_status,hobbies,religion,financial_level
    from public.marriage_requests where member_id=m.user_id order by created_at desc limit 1
  ) r on true
  where m.user_id=v_sender and m.status='approved';
  if v_profile is null then raise exception 'تعذر تحميل الملف الشخصي'; end if;
  return v_profile;
end;
$$;

create or replace function public.marriage_my_contact_requests_v2()
returns table(id uuid,request_id uuid,is_incoming boolean,other_label text,other_avatar text,identity_revealed boolean,message text,status text,created_at timestamptz,other_age integer,other_city text,other_job text,profile_viewed_at timestamptz,read_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
  update public.marriage_contact_requests set read_at=now() where recipient_id=auth.uid() and read_at is null;
  return query select c.id,c.request_id,(c.recipient_id=auth.uid()),coalesce(mp.nickname,'عضو مسجل'),coalesce(mp.avatar,'👤'),
    c.identity_revealed,c.message,c.status,c.created_at,coalesce(d.age,r.age),coalesce(d.city,d.residence_city,r.city),
    coalesce(d.occupation,r.job,''),c.profile_viewed_at,c.read_at
  from public.marriage_contact_requests c
  left join public.marriage_member_profiles mp on mp.user_id=case when c.recipient_id=auth.uid() then c.sender_id else c.recipient_id end
  left join private.marriage_member_profile_details d on d.user_id=case when c.recipient_id=auth.uid() then c.sender_id else c.recipient_id end
  left join lateral (
    select age,city,job from public.marriage_requests
    where member_id=case when c.recipient_id=auth.uid() then c.sender_id else c.recipient_id end
    order by created_at desc limit 1
  ) r on true
  where c.sender_id=auth.uid() or c.recipient_id=auth.uid() order by c.created_at desc;
end;
$$;

create or replace function public.marriage_my_contact_unread_count()
returns integer language sql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
  select count(*)::integer from public.marriage_contact_requests c
  where c.recipient_id=auth.uid() and c.status='pending' and c.read_at is null and auth.uid() is not null
  and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved');
$$;

create or replace function public.marriage_respond_contact_request(p_contact_request_id uuid,p_status text)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if p_status not in ('accepted','declined') then raise exception 'الحالة المطلوبة غير صالحة'; end if;
  update public.marriage_contact_requests c set status=p_status,updated_at=now()
  where c.id=p_contact_request_id and c.recipient_id=auth.uid() and c.status='pending' and c.profile_viewed_at is not null
  and exists(select 1 from public.marriage_members m where m.user_id=c.recipient_id and m.status='approved')
  and exists(select 1 from public.marriage_members m where m.user_id=c.sender_id and m.status='approved');
  if found then return true; end if;
  if exists(select 1 from public.marriage_contact_requests where id=p_contact_request_id and recipient_id=auth.uid() and status='pending' and profile_viewed_at is null) then raise exception 'يجب عرض الملف الشخصي كاملاً قبل قبول الطلب أو رفضه'; end if;
  return false;
end;
$$;

create or replace function public.marriage_my_contact_requests()
returns table(id uuid,request_id uuid,is_incoming boolean,other_label text,other_avatar text,identity_revealed boolean,message text,status text,created_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  return query select c.id,c.request_id,(c.recipient_id=auth.uid()),
    case when c.recipient_id=auth.uid() then coalesce(sp.nickname,'عضو مسجل') else coalesce(rp.nickname,'صاحب الإعلان') end,
    case when c.recipient_id=auth.uid() then coalesce(sp.avatar,'👤') else coalesce(rp.avatar,'👤') end,
    c.identity_revealed,c.message,c.status,c.created_at
  from public.marriage_contact_requests c
  left join public.marriage_member_profiles sp on sp.user_id=c.sender_id
  left join public.marriage_member_profiles rp on rp.user_id=c.recipient_id
  where c.sender_id=auth.uid() or c.recipient_id=auth.uid() order by c.created_at desc;
end;
$$;

revoke all on function public.marriage_get_my_profile_details_v2() from public,anon;
grant execute on function public.marriage_get_my_profile_details_v2() to authenticated;
revoke all on function public.marriage_save_my_profile_details_v2(jsonb) from public,anon;
grant execute on function public.marriage_save_my_profile_details_v2(jsonb) to authenticated;
revoke all on function public.marriage_get_contact_sender_profile(uuid) from public,anon;
grant execute on function public.marriage_get_contact_sender_profile(uuid) to authenticated;
revoke all on function public.marriage_my_contact_requests_v2() from public,anon;
grant execute on function public.marriage_my_contact_requests_v2() to authenticated;
revoke all on function public.marriage_my_contact_unread_count() from public,anon;
grant execute on function public.marriage_my_contact_unread_count() to authenticated;
revoke all on function public.marriage_respond_contact_request(uuid,text) from public,anon;
grant execute on function public.marriage_respond_contact_request(uuid,text) to authenticated;
revoke all on function public.marriage_my_contact_requests() from public,anon;
grant execute on function public.marriage_my_contact_requests() to authenticated;