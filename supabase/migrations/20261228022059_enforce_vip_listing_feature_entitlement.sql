CREATE OR REPLACE FUNCTION public.marriage_viewer_can_access_request(p_request_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
 select public.marriage_is_admin() or exists(
  select 1 from public.marriage_requests r
  join public.marriage_members v on v.user_id=auth.uid()
  where r.id=p_request_id and v.status='approved' and (
    r.member_id=auth.uid() or (
      r.is_published=true and (r.starts_at is null or r.starts_at<=now()) and (r.ends_at is null or r.ends_at>now())
      and (
        (r.request_type='عادي' and r.gender='male' and v.gender='female')
        or (r.request_type='VIP' and r.gender='male' and v.gender='female' and public.marriage_social_has_feature(v.user_id,'view_vip_listings'))
      )
    )
  )
 );
$function$
;
revoke all on function public.marriage_viewer_can_access_request(uuid) from public,anon;
grant execute on function public.marriage_viewer_can_access_request(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.marriage_women_feed()
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_gender text; v_status text; v_has_vip boolean:=false;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  select gender,status into v_gender,v_status from public.marriage_members where user_id=auth.uid();
  if v_status<>'approved' or v_gender<>'male' then raise exception 'هذا القسم متاح للأعضاء الرجال الموافق عليهم فقط'; end if;
  v_has_vip:=public.marriage_social_has_feature(auth.uid(),'view_vip_listings');

  return query
  select case
    when r.request_type='VIP' and not v_has_vip then
      jsonb_build_object(
        'id',r.id,'gender','female','request_type','VIP','is_vip_teaser',true,
        'display_name',coalesce(mp.nickname,'عضوة VIP'),'age',r.age,
        'has_photo',(r.request_photo_url is not null)
      )
    else
      jsonb_build_object(
        'id',r.id,'member_id',r.member_id,'gender',r.gender,'age',r.age,'job',r.job,'city',r.city,
        'religion',r.religion,'hobbies',r.hobbies,'preferred_hobbies',r.preferred_hobbies,
        'education_level',r.education_level,'education_specialty',r.education_specialty,
        'request_photo_url',r.request_photo_url,'weight_kg',r.weight_kg,'weight_accuracy',r.weight_accuracy,
        'height_cm',r.height_cm,'height_accuracy',r.height_accuracy,'wants_children',r.wants_children,
        'has_children',r.has_children,'smoking_status',r.smoking_status,'preferred_religion',r.preferred_religion,
        'age_from',r.age_from,'age_to',r.age_to,'about',r.about,'partner',r.partner,
        'marital_status',r.marital_status,'preferred_partner_statuses',r.preferred_partner_statuses,
        'accepts_polygamy',r.accepts_polygamy,'contact_method',r.contact_method,
        'financial_level',r.financial_level,'request_type',r.request_type,'admin_badge',r.admin_badge,
        'badge_color',r.badge_color,'card_theme',r.card_theme,'banner_mode',r.banner_mode,
        'banner_priority',r.banner_priority,'banner_enabled',r.banner_enabled,'banner_until',r.banner_until,
        'starts_at',r.starts_at,'ends_at',r.ends_at,'created_at',r.created_at,'is_vip_teaser',false
      )
  end
  from public.marriage_requests r
  left join public.marriage_member_profiles mp on mp.user_id=r.member_id
  where r.gender='female' and r.request_type in ('عادي','VIP') and r.is_published=true
    and r.archived_at is null and (r.starts_at is null or r.starts_at<=now())
    and (r.ends_at is null or r.ends_at>now())
  order by r.banner_priority desc,r.created_at desc;
end;
$function$
;
revoke all on function public.marriage_women_feed() from public,anon;
grant execute on function public.marriage_women_feed() to authenticated;