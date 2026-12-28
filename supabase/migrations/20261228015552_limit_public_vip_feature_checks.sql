CREATE OR REPLACE FUNCTION public.marriage_social_has_feature(p_user_id uuid, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_member public.marriage_members%rowtype;
begin
  if auth.uid() is null or p_user_id is null then return false; end if;
  if p_user_id <> auth.uid() and p_feature not in ('priority_profile','exclusive_cosmetics') and not public.marriage_is_admin() then return false; end if;
  if exists(select 1 from public.marriage_social_test_access t
    where t.user_id=p_user_id and t.expires_at>now()) then return true; end if;
  select * into v_member from public.marriage_members
  where user_id=p_user_id and status='approved';
  if not found then return false; end if;
  return exists(
    select 1
    from public.marriage_vip_subscriptions s
    left join public.marriage_vip_packages p on p.id=s.package_id
    where s.user_id=p_user_id and s.active=true
      and s.payment_status in ('paid','waived')
      and s.starts_at<=now() and s.ends_at>now()
      and s.audience=case when v_member.gender='male' then 'male' else 'female' end
      and ((v_member.gender='male' and v_member.vip_women_access)
        or (v_member.gender='female' and v_member.vip_men_access))
      and (s.package_id is null or coalesce((p.feature_flags->>p_feature)::boolean,false))
  );
end;
$function$
;
update public.marriage_social_inventory_catalog set required_vip_feature=null where code='vip-gold-glow';