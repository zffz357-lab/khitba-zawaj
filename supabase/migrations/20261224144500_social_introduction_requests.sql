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
 where member_id=p_recipient_id and is_published=true
 and (ends_at is null or ends_at>now())
 order by created_at desc limit 1;
 if v_request_id is null then raise exception 'هذا العضو لم ينشر طلب زواج معتمداً يمكن ربط طلب التعارف به حالياً'; end if;
 insert into public.marriage_contact_requests(request_id,sender_id,recipient_id,message,identity_revealed)
 values(v_request_id,auth.uid(),p_recipient_id,trim(p_message),false) returning id into v_contact_id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(p_recipient_id,auth.uid(),'introduction',v_contact_id,'وصلك طلب تعارف جديد من أحد أعضاء المجتمع');
 return v_contact_id;
end; $$;
revoke all on function public.marriage_social_request_introduction(uuid,text) from public,anon;
grant execute on function public.marriage_social_request_introduction(uuid,text) to authenticated;
