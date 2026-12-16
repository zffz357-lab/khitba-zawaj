-- Anonymous visitors should only read public banners and submit support messages.
revoke all on table
  public.marriage_admin_invites,
  public.marriage_admins,
  public.marriage_device_locks,
  public.marriage_legacy_import,
  public.marriage_member_profiles,
  public.marriage_members,
  public.marriage_request_likes,
  public.marriage_request_views,
  public.marriage_requests,
  public.marriage_vip_packages,
  public.marriage_vip_subscriptions
from anon;
