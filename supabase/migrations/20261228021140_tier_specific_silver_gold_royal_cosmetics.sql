CREATE OR REPLACE FUNCTION public.marriage_social_has_feature(p_user_id uuid, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_member public.marriage_members%rowtype;
begin
  if auth.uid() is null or p_user_id is null then return false; end if;
  if p_user_id <> auth.uid() and p_feature not in ('profile_visitors','advanced_search','priority_profile','exclusive_cosmetics') and not public.marriage_is_admin() then return false; end if;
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
update public.marriage_social_inventory_catalog set required_vip_feature='advanced_search' where code in ('vip-gold-name','vip-gold-glow');
insert into public.marriage_social_inventory_catalog
 (code,name,category,level_required,vip_only,visual,active,giftable,required_vip_feature)
values
 ('vip-silver-name','لون الاسم الفضي','name_color',1,true,'{"color":"#bfc9d7"}',true,false,null),
 ('vip-silver-glow','وهج فضي ناعم','glow',1,true,'{"tone":"silver"}',true,false,null),
 ('vip-gold-frame','إطار ذهبي فاخر','avatar_frame',1,true,'{"tone":"gold","frame":"gold"}',true,false,'advanced_search'),
 ('vip-gold-crown','تاج ذهبي','crown',1,true,'{"tone":"gold","crown":"gold"}',true,false,'advanced_search')
on conflict(code) do nothing;
