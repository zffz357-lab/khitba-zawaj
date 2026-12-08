alter table public.marriage_contact_requests add column if not exists identity_revealed boolean not null default false;
create table if not exists public.marriage_chat_messages (
 id uuid primary key default gen_random_uuid(),
 contact_request_id uuid not null references public.marriage_contact_requests(id) on delete cascade,
 sender_id uuid not null references public.marriage_members(user_id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists marriage_chat_messages_conversation_idx on public.marriage_chat_messages(contact_request_id,created_at);
alter table public.marriage_chat_messages enable row level security;
drop policy if exists marriage_chat_messages_participant_read on public.marriage_chat_messages;
create policy marriage_chat_messages_participant_read on public.marriage_chat_messages for select to authenticated using (
 exists(select 1 from public.marriage_contact_requests c where c.id=contact_request_id and (c.sender_id=(select auth.uid()) or c.recipient_id=(select auth.uid())))
 or public.marriage_is_admin()
);
drop policy if exists marriage_chat_messages_participant_insert on public.marriage_chat_messages;
create policy marriage_chat_messages_participant_insert on public.marriage_chat_messages for insert to authenticated with check (
 sender_id=(select auth.uid()) and exists(
  select 1 from public.marriage_contact_requests c
  join public.marriage_members s on s.user_id=c.sender_id
  join public.marriage_members r on r.user_id=c.recipient_id
  where c.id=contact_request_id and c.status='accepted' and s.status='approved' and r.status='approved'
 )
);
revoke select,update,delete on public.marriage_contact_requests from authenticated;
grant insert(request_id,sender_id,recipient_id,message,identity_revealed) on public.marriage_contact_requests to authenticated;
revoke all on public.marriage_chat_messages from authenticated;
grant select(id,contact_request_id,body,created_at) on public.marriage_chat_messages to authenticated;
grant insert(contact_request_id,sender_id,body) on public.marriage_chat_messages to authenticated;
create or replace function public.marriage_my_contact_requests()
returns table(id uuid,request_id uuid,is_incoming boolean,other_label text,other_avatar text,identity_revealed boolean,message text,status text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $function$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 return query select c.id,c.request_id,c.recipient_id=auth.uid(),
 case when c.recipient_id=auth.uid() and not c.identity_revealed then
  case when sm.gender='female' then 'عضوة لا ترغب بالكشف عن هويتها' else 'عضو لا يرغب بالكشف عن هويته' end
 when c.recipient_id=auth.uid() then coalesce(sp.nickname,'عضو مسجل') else coalesce(rp.nickname,'صاحب الإعلان') end,
 case when c.recipient_id=auth.uid() and not c.identity_revealed then '🔒'
 when c.recipient_id=auth.uid() then coalesce(sp.avatar,'👤') else coalesce(rp.avatar,'👤') end,
 c.identity_revealed,c.message,c.status,c.created_at
 from public.marriage_contact_requests c
 left join public.marriage_members sm on sm.user_id=c.sender_id
 left join public.marriage_member_profiles sp on sp.user_id=c.sender_id
 left join public.marriage_member_profiles rp on rp.user_id=c.recipient_id
 where c.sender_id=auth.uid() or c.recipient_id=auth.uid() order by c.created_at desc;
end;$function$;
revoke all on function public.marriage_my_contact_requests() from public;
grant execute on function public.marriage_my_contact_requests() to authenticated;
create or replace function public.marriage_admin_contact_requests()
returns table(id uuid,request_id uuid,sender_id uuid,recipient_id uuid,sender_name text,sender_avatar text,sender_phone text,recipient_name text,recipient_avatar text,recipient_phone text,identity_revealed boolean,message text,status text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $function$
begin
 if not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 return query select c.id,c.request_id,c.sender_id,c.recipient_id,coalesce(sp.nickname,'عضو'),coalesce(sp.avatar,'👤'),sm.phone,coalesce(rp.nickname,'عضو'),coalesce(rp.avatar,'👤'),rm.phone,c.identity_revealed,c.message,c.status,c.created_at
 from public.marriage_contact_requests c
 left join public.marriage_member_profiles sp on sp.user_id=c.sender_id
 left join public.marriage_member_profiles rp on rp.user_id=c.recipient_id
 left join public.marriage_members sm on sm.user_id=c.sender_id
 left join public.marriage_members rm on rm.user_id=c.recipient_id order by c.created_at desc;
end;$function$;
revoke all on function public.marriage_admin_contact_requests() from public;
grant execute on function public.marriage_admin_contact_requests() to authenticated;
create or replace function public.marriage_my_chat_messages(p_contact_request_id uuid)
returns table(id uuid,sender_is_me boolean,sender_label text,body text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $function$
declare c public.marriage_contact_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select * into c from public.marriage_contact_requests where id=p_contact_request_id;
 if c.id is null or auth.uid() not in(c.sender_id,c.recipient_id) then raise exception 'غير مصرح'; end if;
 if c.status<>'accepted' then raise exception 'المحادثة متاحة بعد قبول طلب التواصل'; end if;
 return query select m.id,m.sender_id=auth.uid(),
 case when m.sender_id=auth.uid() then 'أنت'
 when m.sender_id=c.sender_id and c.recipient_id=auth.uid() and not c.identity_revealed then
  case when (select gender from public.marriage_members where user_id=c.sender_id)='female' then 'عضوة لا ترغب بالكشف عن هويتها' else 'عضو لا يرغب بالكشف عن هويته' end
 else coalesce(p.nickname,'عضو') end,
 m.body,m.created_at from public.marriage_chat_messages m
 left join public.marriage_member_profiles p on p.user_id=m.sender_id
 where m.contact_request_id=p_contact_request_id order by m.created_at;
end;$function$;
revoke all on function public.marriage_my_chat_messages(uuid) from public;
grant execute on function public.marriage_my_chat_messages(uuid) to authenticated;
create or replace function public.marriage_admin_chat_messages(p_contact_request_id uuid)
returns table(id uuid,sender_id uuid,sender_name text,sender_phone text,body text,created_at timestamptz)
language plpgsql security definer set search_path=public,auth,pg_temp as $function$
begin
 if not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 if not exists(select 1 from public.marriage_contact_requests where id=p_contact_request_id) then raise exception 'المحادثة غير موجودة'; end if;
 return query select m.id,m.sender_id,coalesce(p.nickname,'عضو'),mm.phone,m.body,m.created_at
 from public.marriage_chat_messages m left join public.marriage_member_profiles p on p.user_id=m.sender_id
 left join public.marriage_members mm on mm.user_id=m.sender_id where m.contact_request_id=p_contact_request_id order by m.created_at;
end;$function$;
revoke all on function public.marriage_admin_chat_messages(uuid) from public;
grant execute on function public.marriage_admin_chat_messages(uuid) to authenticated;
create or replace function public.marriage_admin_set_contact_status(p_contact_request_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=public,auth,pg_temp as $function$
begin
 if not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 if p_status not in('accepted','declined','closed') then raise exception 'حالة غير صالحة'; end if;
 update public.marriage_contact_requests set status=p_status,updated_at=now() where id=p_contact_request_id;
 return found;
end;$function$;
revoke all on function public.marriage_admin_set_contact_status(uuid,text) from public;
grant execute on function public.marriage_admin_set_contact_status(uuid,text) to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='marriage_chat_messages') then
  alter publication supabase_realtime add table public.marriage_chat_messages;
 end if;
end $$;
