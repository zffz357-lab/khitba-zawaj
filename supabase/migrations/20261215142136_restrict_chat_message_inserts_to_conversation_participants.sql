-- Only the sender or recipient of an accepted conversation may insert chat messages.
-- Previously, any approved authenticated member who knew a conversation UUID
-- could inject a message into that conversation using their own sender_id.

drop policy if exists marriage_chat_messages_participant_insert on public.marriage_chat_messages;

create policy marriage_chat_messages_participant_insert
on public.marriage_chat_messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1
    from public.marriage_contact_requests c
    join public.marriage_members s on s.user_id = c.sender_id
    join public.marriage_members r on r.user_id = c.recipient_id
    where c.id = marriage_chat_messages.contact_request_id
      and c.status = 'accepted'
      and (c.sender_id = (select auth.uid()) or c.recipient_id = (select auth.uid()))
      and s.status = 'approved'
      and r.status = 'approved'
  )
);
