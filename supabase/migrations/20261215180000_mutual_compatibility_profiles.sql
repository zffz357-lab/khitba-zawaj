-- Store both sides' partner preferences and calculate a transparent preliminary compatibility score.
alter table private.marriage_member_profile_details
  add column if not exists preferred_age_min integer,
  add column if not exists preferred_age_max integer,
  add column if not exists preferred_partner_statuses text[] not null default '{}',
  add column if not exists preferred_religion text,
  add column if not exists preferred_hobbies text[] not null default '{}',
  add column if not exists accepts_polygamy boolean not null default false;

alter table private.marriage_member_profile_details
  drop constraint if exists marriage_profile_preferred_age_check,
  drop constraint if exists marriage_profile_preferred_statuses_check,
  drop constraint if exists marriage_profile_preferred_hobbies_check,
  drop constraint if exists marriage_profile_preference_lengths_check;
alter table private.marriage_member_profile_details
  add constraint marriage_profile_preferred_age_check check (
    (preferred_age_min is null or preferred_age_min between 18 and 90) and
    (preferred_age_max is null or preferred_age_max between 18 and 90) and
    (preferred_age_min is null or preferred_age_max is null or preferred_age_min<=preferred_age_max)
  ),
  add constraint marriage_profile_preferred_statuses_check check (preferred_partner_statuses <@ array['any','single','divorced','widowed','married']::text[]),
  add constraint marriage_profile_preferred_hobbies_check check (cardinality(preferred_hobbies)<=5),
  add constraint marriage_profile_preference_lengths_check check (preferred_religion is null or char_length(preferred_religion)<=80);

create or replace function public.marriage_save_my_profile_details_v2(p_details jsonb)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare
 v_gender text; v_marital text; v_hobbies text[]; v_preferred_statuses text[]; v_preferred_hobbies text[];
 v_accepts_polygamy boolean:=false;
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
 if coalesce(p_details->>'preferred_religion','')<>'' and char_length(p_details->>'preferred_religion')>80 then raise exception 'تفضيل الدين طويل جداً'; end if;
 if (nullif(p_details->>'preferred_age_min','') is not null and (p_details->>'preferred_age_min')::integer not between 18 and 90)
  or (nullif(p_details->>'preferred_age_max','') is not null and (p_details->>'preferred_age_max')::integer not between 18 and 90) then raise exception 'نطاق عمر الشريك غير صالح'; end if;
 if nullif(p_details->>'preferred_age_min','') is not null and nullif(p_details->>'preferred_age_max','') is not null and (p_details->>'preferred_age_min')::integer>(p_details->>'preferred_age_max')::integer then raise exception 'الحد الأدنى لعمر الشريك أكبر من الحد الأعلى'; end if;
 select coalesce(array_agg(value),'{}') into v_hobbies from jsonb_array_elements_text(coalesce(p_details->'hobbies','[]'::jsonb)) as x(value);
 select coalesce(array_agg(value),'{}') into v_preferred_statuses from jsonb_array_elements_text(coalesce(p_details->'preferred_partner_statuses','[]'::jsonb)) as x(value);
 select coalesce(array_agg(value),'{}') into v_preferred_hobbies from jsonb_array_elements_text(coalesce(p_details->'preferred_hobbies','[]'::jsonb)) as x(value);
 if cardinality(v_hobbies)>5 or cardinality(v_preferred_hobbies)>5 then raise exception 'يمكن اختيار خمس هوايات كحد أقصى'; end if;
 if not (v_preferred_statuses <@ array['any','single','divorced','widowed','married']::text[]) then raise exception 'تفضيلات الحالة الاجتماعية غير صالحة'; end if;
 v_accepts_polygamy:=case when v_gender='female' then coalesce((p_details->>'accepts_polygamy')::boolean,false) else false end;
 if v_gender='female' and 'married'=any(v_preferred_statuses) and not v_accepts_polygamy then raise exception 'قبول المتزوج يتطلب الموافقة الصريحة على التعدد'; end if;
 insert into private.marriage_member_profile_details(
  user_id,age,city,residence_country,residence_city,origin_city,occupation,annual_income_range,annual_income_currency,share_income,profile_bio,
  marital_status,education_level,education_specialty,height_cm,height_accuracy,weight_kg,weight_accuracy,wants_children,has_children,smoking_status,
  hobbies,religion,financial_level,preferred_age_min,preferred_age_max,preferred_partner_statuses,preferred_religion,preferred_hobbies,accepts_polygamy,updated_at
 ) values (
  auth.uid(),nullif(p_details->>'age','')::integer,nullif(btrim(p_details->>'city'),''),nullif(btrim(p_details->>'residence_country'),''),nullif(btrim(p_details->>'residence_city'),''),nullif(btrim(p_details->>'origin_city'),''),nullif(btrim(p_details->>'occupation'),''),
  nullif(p_details->>'annual_income_range',''),coalesce(nullif(p_details->>'annual_income_currency',''),'USD'),coalesce((p_details->>'share_income')::boolean,false),nullif(btrim(p_details->>'profile_bio'),''),
  v_marital,nullif(p_details->>'education_level',''),nullif(btrim(p_details->>'education_specialty'),''),nullif(p_details->>'height_cm','')::numeric,nullif(p_details->>'height_accuracy',''),nullif(p_details->>'weight_kg','')::numeric,nullif(p_details->>'weight_accuracy',''),
  nullif(p_details->>'wants_children',''),nullif(p_details->>'has_children',''),nullif(p_details->>'smoking_status',''),v_hobbies,nullif(btrim(p_details->>'religion'),''),nullif(btrim(p_details->>'financial_level'),''),
  nullif(p_details->>'preferred_age_min','')::integer,nullif(p_details->>'preferred_age_max','')::integer,v_preferred_statuses,nullif(btrim(p_details->>'preferred_religion'),''),v_preferred_hobbies,v_accepts_polygamy,now()
 )
 on conflict(user_id) do update set
  age=excluded.age,city=excluded.city,residence_country=excluded.residence_country,residence_city=excluded.residence_city,origin_city=excluded.origin_city,occupation=excluded.occupation,
  annual_income_range=excluded.annual_income_range,annual_income_currency=excluded.annual_income_currency,share_income=excluded.share_income,profile_bio=excluded.profile_bio,
  marital_status=excluded.marital_status,education_level=excluded.education_level,education_specialty=excluded.education_specialty,height_cm=excluded.height_cm,height_accuracy=excluded.height_accuracy,
  weight_kg=excluded.weight_kg,weight_accuracy=excluded.weight_accuracy,wants_children=excluded.wants_children,has_children=excluded.has_children,smoking_status=excluded.smoking_status,
  hobbies=excluded.hobbies,religion=excluded.religion,financial_level=excluded.financial_level,
  preferred_age_min=excluded.preferred_age_min,preferred_age_max=excluded.preferred_age_max,preferred_partner_statuses=excluded.preferred_partner_statuses,
  preferred_religion=excluded.preferred_religion,preferred_hobbies=excluded.preferred_hobbies,accepts_polygamy=excluded.accepts_polygamy,updated_at=now();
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
 select jsonb_build_object('nickname',mp.nickname,'avatar',mp.avatar,'gender',m.gender,'age',coalesce(d.age,r.age),'city',coalesce(d.city,d.residence_city,r.city),
  'residence_country',d.residence_country,'residence_city',d.residence_city,'origin_city',d.origin_city,'occupation',coalesce(d.occupation,r.job),
  'annual_income_range',case when d.share_income then d.annual_income_range else null end,'annual_income_currency',case when d.share_income then d.annual_income_currency else null end,
  'profile_bio',coalesce(d.profile_bio,r.about),'marital_status',coalesce(d.marital_status,r.marital_status),'education_level',coalesce(d.education_level,r.education_level),
  'education_specialty',coalesce(d.education_specialty,r.education_specialty),'height_cm',coalesce(d.height_cm,r.height_cm),'height_accuracy',coalesce(d.height_accuracy,r.height_accuracy),
  'weight_kg',coalesce(d.weight_kg,r.weight_kg),'weight_accuracy',coalesce(d.weight_accuracy,r.weight_accuracy),'wants_children',coalesce(d.wants_children,r.wants_children),
  'has_children',coalesce(d.has_children,r.has_children),'smoking_status',coalesce(d.smoking_status,r.smoking_status),
  'hobbies',case when cardinality(coalesce(d.hobbies,'{}'))>0 then d.hobbies else coalesce(r.hobbies,'{}') end,
  'religion',coalesce(d.religion,r.religion),'financial_level',coalesce(d.financial_level,r.financial_level),
  'preferred_age_min',d.preferred_age_min,'preferred_age_max',d.preferred_age_max,'preferred_partner_statuses',d.preferred_partner_statuses,
  'preferred_religion',d.preferred_religion,'preferred_hobbies',d.preferred_hobbies,'accepts_polygamy',d.accepts_polygamy)
 into v_profile from public.marriage_members m
 left join public.marriage_member_profiles mp on mp.user_id=m.user_id
 left join private.marriage_member_profile_details d on d.user_id=m.user_id
 left join lateral (select age,city,job,about,marital_status,education_level,education_specialty,height_cm,height_accuracy,weight_kg,weight_accuracy,wants_children,has_children,smoking_status,hobbies,religion,financial_level from public.marriage_requests where member_id=m.user_id order by created_at desc limit 1) r on true
 where m.user_id=v_sender and m.status='approved';
 if v_profile is null then raise exception 'تعذر تحميل الملف الشخصي'; end if;
 return v_profile;
end;
$$;

create or replace function public.marriage_contact_compatibility(p_contact_request_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare
 v_sender uuid; v_recipient uuid; v_sender_gender text; v_recipient_gender text;
 s private.marriage_member_profile_details%rowtype; r private.marriage_member_profile_details%rowtype;
 a1 numeric; a2 numeric; m1 numeric; m2 numeric; rel1 numeric; rel2 numeric; child_score numeric;
 h1 numeric; h2 numeric; location_score numeric; age_score numeric; marital_score numeric; religion_score numeric; hobbies_score numeric;
 total_weight numeric:=0; weighted numeric:=0; final_score integer; factors jsonb; overlap_count integer;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select sender_id,recipient_id into v_sender,v_recipient from public.marriage_contact_requests where id=p_contact_request_id and (sender_id=auth.uid() or recipient_id=auth.uid());
 if v_sender is null then raise exception 'طلب التعارف غير موجود'; end if;
 select gender into v_sender_gender from public.marriage_members where user_id=v_sender and status='approved';
 select gender into v_recipient_gender from public.marriage_members where user_id=v_recipient and status='approved';
 if v_sender_gender is null or v_recipient_gender is null then
  return jsonb_build_object('score',null,'factors','{}'::jsonb,'note','معلومات غير كافية لحساب التوافق حالياً.');
 end if;
 select * into s from private.marriage_member_profile_details where user_id=v_sender;
 select * into r from private.marriage_member_profile_details where user_id=v_recipient;
 a1:=null; a2:=null;
 if s.age is not null and (r.preferred_age_min is not null or r.preferred_age_max is not null) then a1:=case when (r.preferred_age_min is null or s.age>=r.preferred_age_min) and (r.preferred_age_max is null or s.age<=r.preferred_age_max) then 100 else 0 end; end if;
 if r.age is not null and (s.preferred_age_min is not null or s.preferred_age_max is not null) then a2:=case when (s.preferred_age_min is null or r.age>=s.preferred_age_min) and (s.preferred_age_max is null or r.age<=s.preferred_age_max) then 100 else 0 end; end if;
 age_score:=case when a1 is not null and a2 is not null then (a1+a2)/2 when a1 is not null then a1 else a2 end;
 m1:=null; m2:=null;
 if cardinality(coalesce(r.preferred_partner_statuses,'{}'))>0 and s.marital_status is not null then
  m1:=case when 'any'=any(r.preferred_partner_statuses) or s.marital_status=any(r.preferred_partner_statuses) then 100 else 0 end;
  if v_sender_gender='male' and v_recipient_gender='female' and s.marital_status='married' and not coalesce(r.accepts_polygamy,false) then m1:=0; end if;
 end if;
 if cardinality(coalesce(s.preferred_partner_statuses,'{}'))>0 and r.marital_status is not null then
  m2:=case when 'any'=any(s.preferred_partner_statuses) or r.marital_status=any(s.preferred_partner_statuses) then 100 else 0 end;
  if v_sender_gender='female' and v_recipient_gender='male' and r.marital_status='married' and not coalesce(s.accepts_polygamy,false) then m2:=0; end if;
 end if;
 marital_score:=case when m1 is not null and m2 is not null then (m1+m2)/2 when m1 is not null then m1 else m2 end;
 rel1:=case when coalesce(r.preferred_religion,'')='' or lower(r.preferred_religion) in ('any','لا يهم','لا يهمني') or coalesce(s.religion,'')='' then null when lower(trim(r.preferred_religion))=lower(trim(s.religion)) then 100 else 0 end;
 rel2:=case when coalesce(s.preferred_religion,'')='' or lower(s.preferred_religion) in ('any','لا يهم','لا يهمني') or coalesce(r.religion,'')='' then null when lower(trim(s.preferred_religion))=lower(trim(r.religion)) then 100 else 0 end;
 religion_score:=case when rel1 is not null and rel2 is not null then (rel1+rel2)/2 when rel1 is not null then rel1 else rel2 end;
 if s.wants_children is not null and r.wants_children is not null and s.wants_children not in ('depends','prefer_not_to_say') and r.wants_children not in ('depends','prefer_not_to_say') then child_score:=case when s.wants_children=r.wants_children then 100 else 0 end; else child_score:=null; end if;
 h1:=null; h2:=null;
 if cardinality(coalesce(r.preferred_hobbies,'{}'))>0 and cardinality(coalesce(s.hobbies,'{}'))>0 then select count(*) into overlap_count from unnest(r.preferred_hobbies) x where lower(x)=any(select lower(y) from unnest(s.hobbies) y); h1:=100.0*overlap_count/cardinality(r.preferred_hobbies); end if;
 if cardinality(coalesce(s.preferred_hobbies,'{}'))>0 and cardinality(coalesce(r.hobbies,'{}'))>0 then select count(*) into overlap_count from unnest(s.preferred_hobbies) x where lower(x)=any(select lower(y) from unnest(r.hobbies) y); h2:=100.0*overlap_count/cardinality(s.preferred_hobbies); end if;
 hobbies_score:=case when h1 is not null and h2 is not null then (h1+h2)/2 when h1 is not null then h1 else h2 end;
 if coalesce(s.city,'')<>'' and coalesce(r.city,'')<>'' then location_score:=case when lower(trim(s.city))=lower(trim(r.city)) then 100 when coalesce(s.residence_country,'')<>'' and lower(trim(s.residence_country))=lower(trim(r.residence_country)) then 60 else 0 end;
 elsif coalesce(s.residence_country,'')<>'' and coalesce(r.residence_country,'')<>'' then location_score:=case when lower(trim(s.residence_country))=lower(trim(r.residence_country)) then 60 else 0 end;
 else location_score:=null; end if;
 if age_score is not null then total_weight:=total_weight+25; weighted:=weighted+age_score*25; end if;
 if marital_score is not null then total_weight:=total_weight+20; weighted:=weighted+marital_score*20; end if;
 if religion_score is not null then total_weight:=total_weight+15; weighted:=weighted+religion_score*15; end if;
 if child_score is not null then total_weight:=total_weight+15; weighted:=weighted+child_score*15; end if;
 if hobbies_score is not null then total_weight:=total_weight+15; weighted:=weighted+hobbies_score*15; end if;
 if location_score is not null then total_weight:=total_weight+10; weighted:=weighted+location_score*10; end if;
 final_score:=case when total_weight=0 then null else round(weighted/total_weight)::integer end;
 factors:=jsonb_build_object('age',jsonb_build_object('score',age_score,'label','العمر المناسب'),'marital',jsonb_build_object('score',marital_score,'label','الحالة الاجتماعية'),'religion',jsonb_build_object('score',religion_score,'label','التوافق الديني'),'children',jsonb_build_object('score',child_score,'label','تفضيلات الإنجاب'),'hobbies',jsonb_build_object('score',hobbies_score,'label','الهوايات'),'location',jsonb_build_object('score',location_score,'label','القرب الجغرافي'));
 return jsonb_build_object('score',final_score,'factors',factors,'note','توافق مبدئي يعتمد على المعلومات المتاحة، وليس حكماً نهائياً.');
end;
$$;

create or replace function public.marriage_my_contact_requests_v3()
returns table(id uuid,request_id uuid,is_incoming boolean,other_label text,other_avatar text,identity_revealed boolean,message text,status text,created_at timestamptz,other_age integer,other_city text,other_job text,profile_viewed_at timestamptz,read_at timestamptz,compatibility_score integer,compatibility_factors jsonb)
language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 update public.marriage_contact_requests set read_at=now() where recipient_id=auth.uid() and read_at is null;
 return query
 select c.id,c.request_id,(c.recipient_id=auth.uid()),coalesce(mp.nickname,'عضو مسجل'),coalesce(mp.avatar,'👤'),c.identity_revealed,c.message,c.status,c.created_at,
  coalesce(d.age,lr.age),coalesce(d.city,d.residence_city,lr.city),coalesce(d.occupation,lr.job,''),c.profile_viewed_at,c.read_at,
  (cmp.result->>'score')::integer,cmp.result->'factors'
 from public.marriage_contact_requests c
 left join public.marriage_member_profiles mp on mp.user_id=case when c.recipient_id=auth.uid() then c.sender_id else c.recipient_id end
 left join private.marriage_member_profile_details d on d.user_id=case when c.recipient_id=auth.uid() then c.sender_id else c.recipient_id end
 left join lateral (select age,city,job from public.marriage_requests where member_id=case when c.recipient_id=auth.uid() then c.sender_id else c.recipient_id end order by created_at desc limit 1) lr on true
 left join lateral (select public.marriage_contact_compatibility(c.id) as result) cmp on true
 where c.sender_id=auth.uid() or c.recipient_id=auth.uid() order by c.created_at desc;
end;
$$;

revoke all on function public.marriage_contact_compatibility(uuid) from public,anon;
grant execute on function public.marriage_contact_compatibility(uuid) to authenticated;
revoke all on function public.marriage_my_contact_requests_v3() from public,anon;
grant execute on function public.marriage_my_contact_requests_v3() to authenticated;