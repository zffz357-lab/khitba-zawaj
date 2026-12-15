-- Security: admin invite could be claimed by anyone who signs up with the invited email,
-- because email auto-confirm is on (emails are never verified). Lock it until the owner
-- is granted admin directly by user id.
revoke execute on function public.marriage_claim_admin_invite() from public, anon, authenticated;
