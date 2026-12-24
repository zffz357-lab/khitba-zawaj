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
 values(g.recipient_id,v_package,v_audience,v_base,v_end,'paid',true,
   case when g.source='admin' then 'إهداء VIP من إدارة الموقع' else 'إهداء VIP عبر المجتمع' end,
   case when g.source='admin' then 'admin_gift' else 'member_gift' end,g.id,g.giver_id);
 update public.marriage_members set
   vip_women_access=case when v_audience='male' then true else vip_women_access end,
   vip_men_access=case when v_audience='female' then true else vip_men_access end
 where user_id=g.recipient_id;
 update public.marriage_social_vip_gift_requests set activation_status='activated',activated_at=now() where id=g.id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(g.recipient_id,g.giver_id,'gift',g.id,
   case when g.source='admin' then
      case when nullif(trim(g.giver_label),'') is null then 'أُهديت لك عضوية VIP من إدارة الموقع'
           else 'أُهديت لك عضوية VIP من '||trim(g.giver_label)||' بإهداء من إدارة الموقع' end
        else 'أُهديت لك عضوية VIP من '||coalesce(g.giver_label,(select nickname from public.marriage_member_profiles where user_id=g.giver_id),'أحد الأعضاء') end);
 return true;
end; $$;
revoke all on function public.marriage_social_admin_activate_gift(uuid) from public,anon;
grant execute on function public.marriage_social_admin_activate_gift(uuid) to authenticated;
