-- Let admins choose a free or VIP category for each woman's request.
create or replace function public.marriage_enforce_request_category()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare v_gender text; v_member_status text; v_has_active_vip boolean:=false;
begin
  select gender,status into v_gender,v_member_status from public.marriage_members where user_id=new.member_id;
  if not found then raise exception 'صاحب الطلب غير موجود'; end if;
  if v_gender='female' then
    new.gender:='female';
    if public.marriage_is_admin() then
      if new.request_type not in ('VIP','عادي') then new.request_type:='عادي'; end if;
    else
      if auth.uid()=new.member_id and v_member_status<>'approved' then raise exception 'يجب أن تكون العضوية مفعّلة لإرسال طلب الزواج'; end if;
      new.request_type:='عادي';
    end if;
  elsif v_gender='male' then
    new.gender:='male';
    if auth.uid() is not null and auth.uid()=new.member_id then
      if v_member_status<>'approved' then raise exception 'يجب أن تكون العضوية مفعّلة لإرسال طلب الزواج'; end if;
      select exists(select 1 from public.marriage_vip_subscriptions s where s.user_id=new.member_id and s.audience='male' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()) into v_has_active_vip;
      if not v_has_active_vip then new.request_type:='عادي';
      elsif new.request_type not in ('VIP','عادي') then new.request_type:='عادي'; end if;
    elsif new.request_type not in ('VIP','عادي') then new.request_type:='عادي';
    end if;
  else raise exception 'نوع الحساب غير صالح لإرسال طلب الزواج';
  end if;
  return new;
end;
$$;

-- Do not expose raw female request rows (which contain legacy contact_phone) through direct table reads.
-- Women requests are delivered through marriage_women_feed(), a safe projection without phone fields.
create or replace function public.marriage_viewer_can_access_request(p_request_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
 select public.marriage_is_admin() or exists(
  select 1 from public.marriage_requests r join public.marriage_members v on v.user_id=auth.uid()
  where r.id=p_request_id and v.status='approved' and (
    r.member_id=auth.uid() or (
      r.is_published and (r.starts_at is null or r.starts_at<=now()) and (r.ends_at is null or r.ends_at>now())
      and ((r.request_type='عادي' and r.gender='male' and v.gender='female')
        or (r.request_type='VIP' and r.gender='male' and v.gender='female' and exists(
          select 1 from public.marriage_vip_subscriptions s where s.user_id=v.user_id and s.audience='female' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()
        )))
    )
  )
 );
$$;

create or replace function public.marriage_can_interact_request(p_request_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
 select exists(
  select 1 from public.marriage_requests r join public.marriage_members v on v.user_id=auth.uid()
  where r.id=p_request_id and v.status='approved' and (
    r.member_id=auth.uid() or (
      r.is_published and r.archived_at is null and (r.starts_at is null or r.starts_at<=now()) and (r.ends_at is null or r.ends_at>now())
      and ((r.request_type='عادي' and r.gender='male' and v.gender='female')
        or (r.request_type='عادي' and r.gender='female' and v.gender='male')
        or (r.request_type='VIP' and r.gender='female' and v.gender='male' and exists(
          select 1 from public.marriage_vip_subscriptions s where s.user_id=v.user_id and s.audience='male' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()
        ))
        or (r.request_type='VIP' and r.gender='male' and v.gender='female' and exists(
          select 1 from public.marriage_vip_subscriptions s where s.user_id=v.user_id and s.audience='female' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()
        )))
    )
  )
 );
$$;

create or replace function public.marriage_can_contact_request(p_request_id uuid,p_recipient_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
 select coalesce((select sender.status='approved' and recipient.status='approved'
  and r.is_published and r.archived_at is null and (r.starts_at is null or r.starts_at<=now()) and (r.ends_at is null or r.ends_at>now())
  and r.member_id=p_recipient_id and r.member_id<>auth.uid()
  and ((sender.gender='female' and r.gender='male' and (r.request_type='عادي' or exists(
    select 1 from public.marriage_vip_subscriptions s where s.user_id=sender.user_id and s.audience='female' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()
  ))) or (sender.gender='male' and r.gender='female' and (r.request_type='عادي' or exists(
    select 1 from public.marriage_vip_subscriptions s where s.user_id=sender.user_id and s.audience='male' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()
  ))))
  from public.marriage_requests r join public.marriage_members sender on sender.user_id=auth.uid()
  join public.marriage_members recipient on recipient.user_id=r.member_id where r.id=p_request_id),false);
$$;

create or replace function public.marriage_toggle_like(p_request_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
 if auth.uid() is null or not public.marriage_can_interact_request(p_request_id) then raise exception 'غير مسموح بالإعجاب بهذا الطلب'; end if;
 delete from public.marriage_request_likes where request_id=p_request_id and user_id=auth.uid();
 if found then return false; end if;
 insert into public.marriage_request_likes(request_id,user_id) values(p_request_id,auth.uid()) on conflict(request_id,user_id) do nothing;
 return true;
end;
$$;

create or replace function public.marriage_request_like_count(p_request_id uuid)
returns bigint language plpgsql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
 if not public.marriage_can_interact_request(p_request_id) then raise exception 'غير مسموح بعرض هذا الطلب'; end if;
 return (select count(*) from public.marriage_request_likes where request_id=p_request_id);
end;
$$;

create or replace function public.marriage_user_liked_request(p_request_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
 select public.marriage_can_interact_request(p_request_id) and exists(select 1 from public.marriage_request_likes where request_id=p_request_id and user_id=auth.uid());
$$;

create or replace function public.marriage_record_request_view(p_request_id uuid,p_visitor_token uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
 if p_visitor_token is null or not public.marriage_can_interact_request(p_request_id) then raise exception 'غير مسموح بتسجيل مشاهدة هذا الطلب'; end if;
 insert into public.marriage_request_views(request_id,visitor_token) values(p_request_id,p_visitor_token) on conflict(request_id,visitor_token) do nothing;
end;
$$;

create or replace function public.marriage_women_feed()
returns setof jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare v_gender text; v_status text; v_has_vip boolean:=false;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select gender,status into v_gender,v_status from public.marriage_members where user_id=auth.uid();
 if v_status<>'approved' or v_gender<>'male' then raise exception 'هذا القسم متاح للأعضاء الرجال الموافق عليهم فقط'; end if;
 select exists(select 1 from public.marriage_vip_subscriptions s where s.user_id=auth.uid() and s.audience='male' and s.active and s.payment_status in ('paid','waived') and s.starts_at<=now() and s.ends_at>now()) into v_has_vip;
 return query
 select case when r.request_type='VIP' and not v_has_vip then
  jsonb_build_object('id',r.id,'gender','female','request_type','VIP','is_vip_teaser',true,'display_name',coalesce(mp.nickname,'عضوة VIP'),'age',r.age,'has_photo',r.request_photo_url is not null)
 else
  jsonb_build_object('id',r.id,'member_id',r.member_id,'gender',r.gender,'age',r.age,'job',r.job,'city',r.city,'religion',r.religion,'hobbies',r.hobbies,'preferred_hobbies',r.preferred_hobbies,'education_level',r.education_level,'education_specialty',r.education_specialty,'request_photo_url',r.request_photo_url,'weight_kg',r.weight_kg,'weight_accuracy',r.weight_accuracy,'height_cm',r.height_cm,'height_accuracy',r.height_accuracy,'wants_children',r.wants_children,'has_children',r.has_children,'smoking_status',r.smoking_status,'preferred_religion',r.preferred_religion,'age_from',r.age_from,'age_to',r.age_to,'about',r.about,'partner',r.partner,'marital_status',r.marital_status,'preferred_partner_statuses',r.preferred_partner_statuses,'accepts_polygamy',r.accepts_polygamy,'contact_method',r.contact_method,'financial_level',r.financial_level,'request_type',r.request_type,'admin_badge',r.admin_badge,'badge_color',r.badge_color,'card_theme',r.card_theme,'banner_mode',r.banner_mode,'banner_priority',r.banner_priority,'banner_enabled',r.banner_enabled,'banner_until',r.banner_until,'starts_at',r.starts_at,'ends_at',r.ends_at,'created_at',r.created_at,'is_vip_teaser',false)
 end
 from public.marriage_requests r left join public.marriage_member_profiles mp on mp.user_id=r.member_id
 where r.gender='female' and r.request_type in ('عادي','VIP') and r.is_published and r.archived_at is null
 and (r.starts_at is null or r.starts_at<=now()) and (r.ends_at is null or r.ends_at>now())
 order by r.banner_priority desc,r.created_at desc;
end;
$$;

revoke all on function public.marriage_can_interact_request(uuid) from public,anon;
grant execute on function public.marriage_can_interact_request(uuid) to authenticated;
revoke all on function public.marriage_women_feed() from public,anon;
grant execute on function public.marriage_women_feed() to authenticated;
revoke all on function public.marriage_viewer_can_access_request(uuid) from public,anon;
grant execute on function public.marriage_viewer_can_access_request(uuid) to authenticated;
revoke all on function public.marriage_can_contact_request(uuid,uuid) from public,anon;
grant execute on function public.marriage_can_contact_request(uuid,uuid) to authenticated;
revoke all on function public.marriage_toggle_like(uuid) from public,anon;
grant execute on function public.marriage_toggle_like(uuid) to authenticated;
revoke all on function public.marriage_request_like_count(uuid) from public,anon;
grant execute on function public.marriage_request_like_count(uuid) to authenticated;
revoke all on function public.marriage_user_liked_request(uuid) from public,anon;
grant execute on function public.marriage_user_liked_request(uuid) to authenticated;
revoke all on function public.marriage_record_request_view(uuid,uuid) from public,anon;
grant execute on function public.marriage_record_request_view(uuid,uuid) to authenticated;
