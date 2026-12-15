-- RLS on marriage_vip_subscriptions limits authenticated reads to the member's own rows or admins.
grant select on public.marriage_vip_subscriptions to authenticated;