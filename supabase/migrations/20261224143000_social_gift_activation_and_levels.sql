-- Gift attribution, admin activation and configurable level thresholds.
alter table public.marriage_social_settings
  add column if not exists level_thresholds jsonb not null default '[]'::jsonb;
alter table public.marriage_social_vip_gift_requests
  alter column giver_id drop not null,
  add column if not exists giver_label text;
alter table public.marriage_vip_subscriptions
  add column if not exists source_type text not null default 'self_purchase',
  add column if not exists gift_request_id uuid references public.marriage_social_vip_gift_requests(id) on delete set null,
  add column if not exists gifted_by uuid references public.marriage_members(user_id) on delete set null;
alter table public.marriage_vip_subscriptions
  drop constraint if exists marriage_vip_subscriptions_source_type_check;
alter table public.marriage_vip_subscriptions
  add constraint marriage_vip_subscriptions_source_type_check
  check(source_type in('self_purchase','member_gift','admin_gift','admin_grant'));

create or replace function public.marriage_social_is_vip(p_user_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select exists(select 1 from public.marriage_vip_subscriptions s where s.user_id=p_user_id and s.active=true and s.ends_at>now() and s.payment_status in ('paid','confirmed','waived'))
 or exists(select 1 from public.marriage_members m where m.user_id=p_user_id and (m.vip_men_access or m.vip_women_access));
$$;
revoke all on function public.marriage_social_is_vip(uuid) from public,anon,authenticated;

create or replace function public.marriage_social_admin_activate_gift(p_gift_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare g public.marriage_social_vip_gift_requests%rowtype;
       v_gender text; v_audience text; v_package uuid; v_base timestamptz; v_end timestamptz; v_days integer;
begin
 if auth.uid() is null or not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 select * into g from public.marriage_social_vip_gift_requests where id=p_gift_id for update;
 if g.id is null then raise exception 'طلب الهدية غير موجود'; end if;
 if g.activation_status='activated' then return true; end if;
 if g.payment_status not in('confirmed','paid') then raise exception 'يجب تأكيد الدفع أولاً'; end if;
 select gender into v_gender from public.marriage_members where user_id=g.recipient_id and status='approved';
 if v_gender is null then raise exception 'المستلم غير نشط'; end if;
 v_audience:=case when v_gender='male' then 'male' else 'female' end;
 v_days:=case g.package_months when 1 then 30 when 3 then 90 when 6 then 180 else 365 end;
 select id into v_package from public.marriage_vip_packages where active=true and audience=v_audience order by abs(duration_days-v_days),created_at desc limit 1;
 if v_package is null then raise exception 'لا توجد باقة VIP مناسبة لهذا الحساب؛ أضف باقة من لوحة الإدارة أولاً'; end if;
 select greatest(now(),coalesce(max(ends_at) filter(where active and ends_at>now() and payment_status in('paid','confirmed','waived')),now()))
 into v_base from public.marriage_vip_subscriptions where user_id=g.recipient_id;
 v_end:=v_base+make_interval(months=>g.package_months);
 insert into public.marriage_vip_subscriptions(user_id,package_id,audience,starts_at,ends_at,payment_status,active,admin_note,source_type,gift_request_id,gifted_by)
 values(g.recipient_id,v_package,v_audience,v_base,v_end,'paid',true,'إهداء VIP عبر المجتمع','member_gift',g.id,g.giver_id);
 update public.marriage_members set
   vip_women_access=case when v_audience='male' then true else vip_women_access end,
   vip_men_access=case when v_audience='female' then true else vip_men_access end
 where user_id=g.recipient_id;
 update public.marriage_social_vip_gift_requests set activation_status='activated',activated_at=now() where id=g.id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(g.recipient_id,g.giver_id,'gift',g.id,
   case when g.source='admin' then 'أُهديت لك عضوية VIP من إدارة الموقع'
        else 'أُهديت لك عضوية VIP من '+coalesce(g.giver_label,(select nickname from public.marriage_member_profiles where user_id=g.giver_id),'أحد الأعضاء') end);
 return true;
end; $$;
revoke all on function public.marriage_social_admin_activate_gift(uuid) from public,anon;
grant execute on function public.marriage_social_admin_activate_gift(uuid) to authenticated;

create or replace function public.marriage_social_admin_create_gift(p_recipient_id uuid,p_package_months integer,p_giver_label text default null,p_note text default null)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_id uuid;
begin
 if auth.uid() is null or not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 if p_package_months not in(1,3,6,12) then raise exception 'مدة الباقة غير صالحة'; end if;
 if not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'المستلم غير نشط'; end if;
 insert into public.marriage_social_vip_gift_requests(giver_id,recipient_id,package_months,source,payment_status,giver_label,admin_note)
 values(null,p_recipient_id,p_package_months,'admin','confirmed',nullif(trim(p_giver_label),''),nullif(trim(p_note),'')) returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.marriage_social_admin_create_gift(uuid,integer,text,text) from public,anon;
grant execute on function public.marriage_social_admin_create_gift(uuid,integer,text,text) to authenticated;
