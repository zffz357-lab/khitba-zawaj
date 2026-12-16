-- Trigger functions are invoked by PostgreSQL triggers, not exposed as RPC endpoints.
revoke all on function public.marriage_guard_nickname_change() from public, anon, authenticated;
revoke all on function public.marriage_profile_nickname_cooldown() from public, anon, authenticated;
