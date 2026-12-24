create or replace function public.marriage_social_is_vip(p_user_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select exists(
   select 1
   from public.marriage_members m
   join public.marriage_vip_subscriptions s on s.user_id=m.user_id
   where m.user_id=p_user_id and m.status='approved'
     and s.active=true and s.payment_status in('paid','waived')
     and now()>=s.starts_at and now()<s.ends_at
     and s.audience=case when m.gender='male' then 'male' else 'female' end
     and ((m.gender='male' and m.vip_women_access) or (m.gender='female' and m.vip_men_access))
 );
$$;
revoke all on function public.marriage_social_is_vip(uuid) from public,anon,authenticated;
