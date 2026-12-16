-- Enforce separate monthly introduction quotas and keep participants informed of status changes.
alter table public.marriage_contact_requests
  add column if not exists quota_category text;

update public.marriage_contact_requests c
set quota_category = case when r.request_type = 'VIP' then 'VIP' else 'عادي' end
from public.marriage_requests r
where r.id = c.request_id and c.quota_category is null;

update public.marriage_contact_requests
set quota_category = 'عادي'
where quota_category is null;

alter table public.marriage_contact_requests
  alter column quota_category set default 'عادي',
  alter column quota_category set not null;

alter table public.marriage_contact_requests
  drop constraint if exists marriage_contact_requests_quota_category_check,
  add constraint marriage_contact_requests_quota_category_check
    check (quota_category in ('VIP','عادي'));

drop index if exists public.marriage_contact_requests_sender_created_idx;
create index if not exists marriage_contact_requests_sender_quota_created_idx
  on public.marriage_contact_requests(sender_id, quota_category, created_at desc);

create or replace function private.marriage_enforce_contact_request_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request_type text;
  v_setting_key text;
  v_raw_limit text;
  v_limit integer;
  v_used integer;
begin
  if public.marriage_is_admin() then
    return new;
  end if;

  if auth.uid() is null or new.sender_id is distinct from auth.uid() then
    raise exception 'لا يمكن إرسال طلب تعارف باسم عضو آخر';
  end if;

  if not public.marriage_can_contact_request(new.request_id, new.recipient_id) then
    raise exception 'لا تملك صلاحية إرسال طلب التعارف لهذا الإعلان';
  end if;

  select r.request_type
    into v_request_type
  from public.marriage_requests r
  where r.id = new.request_id
    and r.member_id = new.recipient_id;

  if not found or coalesce(v_request_type,'') not in ('VIP','عادي') then
    raise exception 'إعلان الزواج غير موجود أو نوعه غير صالح';
  end if;

  new.quota_category := case when v_request_type = 'VIP' then 'VIP' else 'عادي' end;

  v_setting_key := case when v_request_type = 'VIP'
    then 'intro_quota_vip_monthly'
    else 'intro_quota_free_monthly'
  end;

  select s.setting_value
    into v_raw_limit
  from public.marriage_admin_settings s
  where s.setting_key = v_setting_key;

  if nullif(btrim(v_raw_limit), '') is null then
    return new;
  end if;

  begin
    v_limit := v_raw_limit::integer;
  exception when others then
    raise exception 'إعداد حصة طلبات التعارف غير صالح؛ راجع لوحة الإدارة';
  end;

  if v_limit < 0 then
    return new;
  end if;
  if v_limit > 1000 then
    raise exception 'إعداد حصة طلبات التعارف يتجاوز الحد المسموح';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      new.sender_id::text || ':' || v_setting_key || ':' || date_trunc('month', now())::text,
      0
    )
  );

  select count(*)::integer
    into v_used
  from public.marriage_contact_requests c
  where c.sender_id = new.sender_id
    and c.quota_category = new.quota_category
    and c.created_at >= date_trunc('month', now());

  if v_used >= v_limit then
    if v_request_type = 'VIP' then
      raise exception 'وصلت إلى حصة طلبات التعارف VIP لهذا الشهر';
    else
      raise exception 'وصلت إلى حصة طلبات التعارف المجانية لهذا الشهر';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists marriage_contact_request_quota on public.marriage_contact_requests;
create trigger marriage_contact_request_quota
before insert on public.marriage_contact_requests
for each row execute function private.marriage_enforce_contact_request_quota();

create or replace function public.marriage_save_my_profile_details_v2(p_details jsonb)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare
 v_gender text; v_marital text; v_hobbies text[]; v_preferred_statuses text[]; v_preferred_hobbies text[];
 v_accepts_polygamy boolean:=false; v_nickname text; v_avatar text;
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
 if 'any'=any(v_preferred_statuses) and cardinality(v_preferred_statuses)>1 then raise exception 'اختر الكل وحده أو حدد الحالات بشكل منفصل'; end if;
 if v_gender='male' and 'married'=any(v_preferred_statuses) then raise exception 'حالة المتزوج غير متاحة ضمن تفضيلات الشريك لهذا الحساب'; end if;
 v_accepts_polygamy:=case when v_gender='female' then coalesce((p_details->>'accepts_polygamy')::boolean,false) else false end;
 if v_gender='female' and 'married'=any(v_preferred_statuses) and not v_accepts_polygamy then raise exception 'قبول المتزوج يتطلب الموافقة الصريحة على التعدد'; end if;

 v_nickname:=nullif(btrim(p_details->>'nickname'),'');
 v_avatar:=nullif(p_details->>'avatar','');
 if v_avatar is null then raise exception 'اختر رمزاً مناسباً لنوع حسابك'; end if;
 if v_nickname is null or char_length(v_nickname) not between 2 and 24 then
   raise exception 'الاسم المستعار يجب أن يكون بين حرفين و24 حرفاً';
 end if;
 if v_gender='male' and v_avatar not in ('👨🏻','👨🏽‍🦱','🧑🏻','🧔🏻','👨🏼') then
   raise exception 'رمز الحساب غير مناسب';
 elsif v_gender='female' and v_avatar not in ('👩🏻','👩🏼','👩🏽‍🦱','🧕🏻','🧕🏽') then
   raise exception 'رمز الحساب غير مناسب';
 end if;

 insert into public.marriage_member_profiles(user_id,nickname,avatar,updated_at)
 values(auth.uid(),v_nickname,v_avatar,now())
 on conflict(user_id) do update set
   nickname=excluded.nickname,avatar=excluded.avatar,updated_at=now();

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
revoke all on public.marriage_contact_requests from anon;
grant select, insert, update, delete on public.marriage_contact_requests to authenticated;

-- Restore only the table privileges needed by existing authenticated workflows.
-- RLS remains the authority: members read only their own membership and permitted request rows;
-- chat messages remain visible/insertable only to approved participants in accepted conversations.
revoke all on public.marriage_chat_messages from anon;
grant select, insert on public.marriage_chat_messages to authenticated;
grant select on public.marriage_members to authenticated;
grant select on public.marriage_requests to authenticated;

-- Consolidate contact-request policies so each action has one clear authorization path.
drop policy if exists marriage_contact_requests_admin_manage on public.marriage_contact_requests;
drop policy if exists marriage_contact_requests_read_parties on public.marriage_contact_requests;
drop policy if exists marriage_contact_requests_sender_insert on public.marriage_contact_requests;

drop policy if exists marriage_contact_requests_select_parties_or_admin on public.marriage_contact_requests;
drop policy if exists marriage_contact_requests_insert_sender_or_admin on public.marriage_contact_requests;
drop policy if exists marriage_contact_requests_admin_update on public.marriage_contact_requests;
drop policy if exists marriage_contact_requests_admin_delete on public.marriage_contact_requests;

create policy marriage_contact_requests_select_parties_or_admin
on public.marriage_contact_requests
for select to authenticated
using (
  sender_id = (select auth.uid())
  or recipient_id = (select auth.uid())
  or public.marriage_is_admin()
);

create policy marriage_contact_requests_insert_sender_or_admin
on public.marriage_contact_requests
for insert to authenticated
with check (
  public.marriage_is_admin()
  or (
    sender_id = (select auth.uid())
    and public.marriage_can_contact_request(request_id, recipient_id)
  )
);

create policy marriage_contact_requests_admin_update
on public.marriage_contact_requests
for update to authenticated
using (public.marriage_is_admin())
with check (public.marriage_is_admin());

create policy marriage_contact_requests_admin_delete
on public.marriage_contact_requests
for delete to authenticated
using (public.marriage_is_admin());

revoke all on function private.marriage_enforce_contact_request_quota() from public, anon, authenticated;
revoke all on function public.marriage_guard_nickname_change() from public, anon, authenticated;
revoke all on function public.marriage_profile_nickname_cooldown() from public, anon, authenticated;
