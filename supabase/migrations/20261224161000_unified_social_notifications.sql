create or replace function public.marriage_social_contact_notification_trigger()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if tg_op='INSERT' then
   insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
   values(new.recipient_id,new.sender_id,'introduction',new.id,'وصلك طلب تعارف جديد');
 elsif tg_op='UPDATE' and old.status is distinct from new.status and new.status in('accepted','declined') then
   insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
   values(new.sender_id,new.recipient_id,'introduction',new.id,
     case when new.status='accepted' then 'تم قبول طلب التعارف' else 'تم رفض طلب التعارف' end);
 end if;
 return new;
end; $$;
revoke all on function public.marriage_social_contact_notification_trigger() from public,anon,authenticated;
drop trigger if exists marriage_social_contact_notification on public.marriage_contact_requests;
create trigger marriage_social_contact_notification after insert or update of status on public.marriage_contact_requests
for each row execute function public.marriage_social_contact_notification_trigger();

create or replace function public.marriage_social_private_chat_notification_trigger()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if tg_op='INSERT' then
   insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
   values(new.recipient_id,new.requester_id,'private_chat',new.contact_request_id,'أرسل لك طلب بدء محادثة خاصة');
 elsif tg_op='UPDATE' and old.status is distinct from new.status and new.status in('accepted','declined') then
   insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
   values(new.requester_id,new.recipient_id,'private_chat',new.contact_request_id,
     case when new.status='accepted' then 'تم قبول طلب المحادثة الخاصة' else 'تم رفض طلب المحادثة الخاصة' end);
 end if;
 return new;
end; $$;
revoke all on function public.marriage_social_private_chat_notification_trigger() from public,anon,authenticated;
drop trigger if exists marriage_social_private_chat_notification on public.marriage_private_chat_requests;
create trigger marriage_social_private_chat_notification after insert or update of status on public.marriage_private_chat_requests
for each row execute function public.marriage_social_private_chat_notification_trigger();

create or replace function public.marriage_social_message_notification_trigger()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_recipient uuid;
begin
 select case when new.sender_id=cr.sender_id then cr.recipient_id else cr.sender_id end
 into v_recipient
 from public.marriage_contact_requests cr
 where cr.id=new.contact_request_id
 and new.sender_id in(cr.sender_id,cr.recipient_id);
 if v_recipient is not null then
   insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
   values(v_recipient,new.sender_id,'message',new.contact_request_id,'وصلتك رسالة جديدة');
 end if;
 return new;
end; $$;
revoke all on function public.marriage_social_message_notification_trigger() from public,anon,authenticated;
drop trigger if exists marriage_social_message_notification on public.marriage_chat_messages;
create trigger marriage_social_message_notification after insert on public.marriage_chat_messages
for each row execute function public.marriage_social_message_notification_trigger();

create or replace function public.marriage_social_request_introduction(p_recipient_id uuid,p_message text default 'لفتني منشورك وأرغب بالتعرف عليك باحترام.')
returns uuid language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare v_request_id uuid; v_contact_id uuid;
begin
 if auth.uid() is null or p_recipient_id=auth.uid() then raise exception 'طلب التعارف غير صالح'; end if;
 if not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved')
 or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'يجب أن يكون الطرفان عضوين معتمدين'; end if;
 if length(trim(coalesce(p_message,''))) not between 1 and 500 then raise exception 'اكتب رسالة قصيرة لطلب التعارف'; end if;
 if exists(select 1 from public.marriage_contact_requests where sender_id=auth.uid() and recipient_id=p_recipient_id) then
   raise exception 'سبق إرسال طلب تعارف لهذا العضو؛ لا يمكن تكرار الطلب';
 end if;
 select id into v_request_id from public.marriage_requests
 where member_id=p_recipient_id and is_published=true and (ends_at is null or ends_at>now())
 order by created_at desc limit 1;
 if v_request_id is null then raise exception 'هذا العضو لم ينشر طلب زواج معتمداً يمكن ربط طلب التعارف به حالياً'; end if;
 insert into public.marriage_contact_requests(request_id,sender_id,recipient_id,message,identity_revealed)
 values(v_request_id,auth.uid(),p_recipient_id,trim(p_message),false) returning id into v_contact_id;
 return v_contact_id;
end; $$;
revoke all on function public.marriage_social_request_introduction(uuid,text) from public,anon;
grant execute on function public.marriage_social_request_introduction(uuid,text) to authenticated;
