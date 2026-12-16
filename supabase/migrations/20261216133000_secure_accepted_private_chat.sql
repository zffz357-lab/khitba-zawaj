-- Restrict private chat reads to accepted conversations between approved members.
create or replace function public.marriage_my_chat_messages(p_contact_request_id uuid)
returns table(id uuid,sender_is_me boolean,sender_label text,body text,created_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare c public.marriage_contact_requests%rowtype;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  select * into c from public.marriage_contact_requests where id=p_contact_request_id;
  if c.id is null or auth.uid() not in (c.sender_id,c.recipient_id) then raise exception 'غير مصرح'; end if;
  if c.status <> 'accepted' then raise exception 'المحادثة متاحة بعد قبول طلب التواصل'; end if;
  if not exists(select 1 from public.marriage_members where user_id=c.sender_id and status='approved')
     or not exists(select 1 from public.marriage_members where user_id=c.recipient_id and status='approved') then
    raise exception 'المحادثة متاحة للأعضاء الموافق عليهم فقط';
  end if;
  return query
  select m.id,m.sender_id=auth.uid(),
    case when m.sender_id=auth.uid() then 'أنت'
      when m.sender_id=c.sender_id and c.recipient_id=auth.uid() and not c.identity_revealed then
        case when (select gender from public.marriage_members where user_id=c.sender_id)='female'
          then 'عضوة لا ترغب بالكشف عن هويتها' else 'عضو لا يرغب بالكشف عن هويته' end
      else coalesce(p.nickname,'عضو') end,
    m.body,m.created_at
  from public.marriage_chat_messages m
  left join public.marriage_member_profiles p on p.user_id=m.sender_id
  where m.contact_request_id=p_contact_request_id order by m.created_at;
end;
$$;

create or replace function public.marriage_my_contact_requests()
returns table(id uuid,request_id uuid,is_incoming boolean,other_label text,other_avatar text,identity_revealed boolean,message text,status text,created_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
  return query
  select c.id,c.request_id,(c.recipient_id=auth.uid()),
    case when c.recipient_id=auth.uid() then coalesce(sp.nickname,'عضو مسجل') else coalesce(rp.nickname,'صاحب الإعلان') end,
    case when c.recipient_id=auth.uid() then coalesce(sp.avatar,'👤') else coalesce(rp.avatar,'👤') end,
    c.identity_revealed,c.message,c.status,c.created_at
  from public.marriage_contact_requests c
  left join public.marriage_member_profiles sp on sp.user_id=c.sender_id
  left join public.marriage_member_profiles rp on rp.user_id=c.recipient_id
  where c.sender_id=auth.uid() or c.recipient_id=auth.uid() order by c.created_at desc;
end;
$$;

drop policy if exists marriage_chat_messages_participant_read on public.marriage_chat_messages;
create policy marriage_chat_messages_participant_read on public.marriage_chat_messages
for select to authenticated using (
 exists (
  select 1 from public.marriage_contact_requests c
  join public.marriage_members s on s.user_id=c.sender_id and s.status='approved'
  join public.marriage_members r on r.user_id=c.recipient_id and r.status='approved'
  where c.id=marriage_chat_messages.contact_request_id and c.status='accepted'
   and (c.sender_id=(select auth.uid()) or c.recipient_id=(select auth.uid()))
 ) or public.marriage_is_admin()
);

revoke all on function public.marriage_my_chat_messages(uuid) from public,anon;
grant execute on function public.marriage_my_chat_messages(uuid) to authenticated;
revoke all on function public.marriage_my_contact_requests() from public,anon;
grant execute on function public.marriage_my_contact_requests() to authenticated;
