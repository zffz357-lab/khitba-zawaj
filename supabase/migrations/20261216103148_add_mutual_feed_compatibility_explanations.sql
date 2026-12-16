-- Calculate compatibility without exposing either member's private preference fields.
create or replace function private.marriage_calculate_compatibility(p_user_a uuid, p_user_b uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare
  v_gender_a text;
  v_gender_b text;
  s private.marriage_member_profile_details%rowtype;
  r private.marriage_member_profile_details%rowtype;
  a1 numeric; a2 numeric; m1 numeric; m2 numeric; rel1 numeric; rel2 numeric;
  child_score numeric; h1 numeric; h2 numeric; location_score numeric;
  age_score numeric; marital_score numeric; religion_score numeric; hobbies_score numeric;
  total_weight numeric := 0; weighted numeric := 0; final_score integer;
  factors jsonb; overlap_count integer;
begin
  if p_user_a is null or p_user_b is null or p_user_a = p_user_b then
    return jsonb_build_object('score',null,'factors','{}'::jsonb,'note','معلومات غير كافية لحساب التوافق حالياً.');
  end if;

  select member_row.gender into v_gender_a
  from public.marriage_members as member_row
  where member_row.user_id = p_user_a and member_row.status = 'approved';

  select member_row.gender into v_gender_b
  from public.marriage_members as member_row
  where member_row.user_id = p_user_b and member_row.status = 'approved';

  if v_gender_a is null or v_gender_b is null or v_gender_a = v_gender_b then
    return jsonb_build_object('score',null,'factors','{}'::jsonb,'note','معلومات غير كافية لحساب التوافق حالياً.');
  end if;

  select * into s from private.marriage_member_profile_details where user_id = p_user_a;
  select * into r from private.marriage_member_profile_details where user_id = p_user_b;

  a1 := null; a2 := null;
  if s.age is not null and (r.preferred_age_min is not null or r.preferred_age_max is not null) then
    a1 := case when (r.preferred_age_min is null or s.age >= r.preferred_age_min)
                    and (r.preferred_age_max is null or s.age <= r.preferred_age_max)
               then 100 else 0 end;
  end if;
  if r.age is not null and (s.preferred_age_min is not null or s.preferred_age_max is not null) then
    a2 := case when (s.preferred_age_min is null or r.age >= s.preferred_age_min)
                    and (s.preferred_age_max is null or r.age <= s.preferred_age_max)
               then 100 else 0 end;
  end if;
  age_score := case when a1 is not null and a2 is not null then (a1+a2)/2 when a1 is not null then a1 else a2 end;

  m1 := null; m2 := null;
  if cardinality(coalesce(r.preferred_partner_statuses,'{}')) > 0 and s.marital_status is not null then
    m1 := case when 'any'=any(r.preferred_partner_statuses) or s.marital_status=any(r.preferred_partner_statuses) then 100 else 0 end;
    if v_gender_a='male' and v_gender_b='female' and s.marital_status='married' and not coalesce(r.accepts_polygamy,false) then m1:=0; end if;
  end if;
  if cardinality(coalesce(s.preferred_partner_statuses,'{}')) > 0 and r.marital_status is not null then
    m2 := case when 'any'=any(s.preferred_partner_statuses) or r.marital_status=any(s.preferred_partner_statuses) then 100 else 0 end;
    if v_gender_a='female' and v_gender_b='male' and r.marital_status='married' and not coalesce(s.accepts_polygamy,false) then m2:=0; end if;
  end if;
  marital_score := case when m1 is not null and m2 is not null then (m1+m2)/2 when m1 is not null then m1 else m2 end;

  rel1 := case
    when coalesce(r.preferred_religion,'')='' or lower(r.preferred_religion) in ('any','لا يهم','لا يهمني') or coalesce(s.religion,'')='' then null
    when lower(trim(r.preferred_religion))=lower(trim(s.religion)) then 100 else 0 end;
  rel2 := case
    when coalesce(s.preferred_religion,'')='' or lower(s.preferred_religion) in ('any','لا يهم','لا يهمني') or coalesce(r.religion,'')='' then null
    when lower(trim(s.preferred_religion))=lower(trim(r.religion)) then 100 else 0 end;
  religion_score := case when rel1 is not null and rel2 is not null then (rel1+rel2)/2 when rel1 is not null then rel1 else rel2 end;

  if s.wants_children is not null and r.wants_children is not null
     and s.wants_children not in ('depends','prefer_not_to_say')
     and r.wants_children not in ('depends','prefer_not_to_say') then
    child_score := case when s.wants_children=r.wants_children then 100 else 0 end;
  else
    child_score := null;
  end if;

  h1 := null; h2 := null;
  if cardinality(coalesce(r.preferred_hobbies,'{}'))>0 and cardinality(coalesce(s.hobbies,'{}'))>0 then
    select count(*) into overlap_count
    from unnest(r.preferred_hobbies) as preferred(hobby)
    where lower(trim(preferred.hobby))=any(
      select lower(trim(actual.hobby)) from unnest(s.hobbies) as actual(hobby)
    );
    h1 := 100.0*overlap_count/cardinality(r.preferred_hobbies);
  end if;
  if cardinality(coalesce(s.preferred_hobbies,'{}'))>0 and cardinality(coalesce(r.hobbies,'{}'))>0 then
    select count(*) into overlap_count
    from unnest(s.preferred_hobbies) as preferred(hobby)
    where lower(trim(preferred.hobby))=any(
      select lower(trim(actual.hobby)) from unnest(r.hobbies) as actual(hobby)
    );
    h2 := 100.0*overlap_count/cardinality(s.preferred_hobbies);
  end if;
  hobbies_score := case when h1 is not null and h2 is not null then (h1+h2)/2 when h1 is not null then h1 else h2 end;

  if coalesce(s.city,'')<>'' and coalesce(r.city,'')<>'' then
    location_score := case
      when lower(trim(s.city))=lower(trim(r.city)) then 100
      when coalesce(s.residence_country,'')<>'' and lower(trim(s.residence_country))=lower(trim(r.residence_country)) then 60
      else 0 end;
  elsif coalesce(s.residence_country,'')<>'' and coalesce(r.residence_country,'')<>'' then
    location_score := case when lower(trim(s.residence_country))=lower(trim(r.residence_country)) then 60 else 0 end;
  else
    location_score := null;
  end if;

  if age_score is not null then total_weight:=total_weight+25; weighted:=weighted+age_score*25; end if;
  if marital_score is not null then total_weight:=total_weight+20; weighted:=weighted+marital_score*20; end if;
  if religion_score is not null then total_weight:=total_weight+15; weighted:=weighted+religion_score*15; end if;
  if child_score is not null then total_weight:=total_weight+15; weighted:=weighted+child_score*15; end if;
  if hobbies_score is not null then total_weight:=total_weight+15; weighted:=weighted+hobbies_score*15; end if;
  if location_score is not null then total_weight:=total_weight+10; weighted:=weighted+location_score*10; end if;

  final_score := case when total_weight=0 then null else round(weighted/total_weight)::integer end;
  factors := jsonb_build_object(
    'age',jsonb_build_object('score',age_score,'label','العمر المناسب'),
    'marital',jsonb_build_object('score',marital_score,'label','الحالة الاجتماعية'),
    'religion',jsonb_build_object('score',religion_score,'label','التوافق الديني'),
    'children',jsonb_build_object('score',child_score,'label','تفضيلات الإنجاب'),
    'hobbies',jsonb_build_object('score',hobbies_score,'label','الهوايات'),
    'location',jsonb_build_object('score',location_score,'label','القرب الجغرافي')
  );
  return jsonb_build_object('score',final_score,'factors',factors,'note','توافق مبدئي يعتمد على المعلومات المتاحة، وليس حكماً نهائياً.');
end;
$$;

revoke all on function private.marriage_calculate_compatibility(uuid,uuid) from public, anon, authenticated;

create or replace function public.marriage_my_feed_compatibility(p_member_ids uuid[])
returns table(member_id uuid, compatibility_score integer, compatibility_factors jsonb)
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth, pg_temp
as $$
declare
  v_my_gender text;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;

  select member_row.gender into v_my_gender
  from public.marriage_members as member_row
  where member_row.user_id=auth.uid() and member_row.status='approved';

  if v_my_gender is null then raise exception 'العضوية غير مفعّلة'; end if;

  return query
  select
    candidates.member_id,
    (calculation.result->>'score')::integer,
    calculation.result->'factors'
  from (
    select distinct request_row.member_id
    from public.marriage_requests as request_row
    join public.marriage_members as candidate_member
      on candidate_member.user_id=request_row.member_id
     and candidate_member.status='approved'
    where request_row.member_id=any(coalesce(p_member_ids,'{}'::uuid[]))
      and request_row.member_id<>auth.uid()
      and request_row.is_published=true
      and candidate_member.gender<>v_my_gender
  ) as candidates
  cross join lateral (
    select private.marriage_calculate_compatibility(auth.uid(),candidates.member_id) as result
  ) as calculation;
end;
$$;

revoke all on function public.marriage_my_feed_compatibility(uuid[]) from public, anon;
grant execute on function public.marriage_my_feed_compatibility(uuid[]) to authenticated;