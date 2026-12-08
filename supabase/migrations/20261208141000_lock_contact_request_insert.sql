revoke insert on public.marriage_contact_requests from authenticated;
grant insert(request_id,sender_id,recipient_id,message,identity_revealed)
  on public.marriage_contact_requests to authenticated;
