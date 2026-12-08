revoke execute on function public.marriage_respond_contact_request(uuid,text) from anon,public;
grant execute on function public.marriage_respond_contact_request(uuid,text) to authenticated;
revoke execute on function public.marriage_request_owner_stats(uuid) from anon,public;
grant execute on function public.marriage_request_owner_stats(uuid) to authenticated;
