-- VIP tier quotas: daily introduction requests and concurrent accepted chats.
-- Free members retain the existing two-introductions-per-week rule and no new chat cap.

create or replace function public.marriage_social_request_introduction(
  p_recipient_id uuid,
  p_message text default 'لفتني منشورك وأرغب بالتعرف عليك باحترام.'
) returns uuid
language plpgsql
security definer
set search_path = 'pg_catalog','public','auth','pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_request_id uuid;
  v_contact_id uuid;
  v_tier text;
  v_daily_limit integer;
  v_used integer := 0;
  v_test boolean := false;
begin
  if v_uid is null or p_recipient_id = v_uid then raise exception 'طلب التعارف غير صالح'; end if;
  if not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved')
     or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then
    raise exception 'يجب أن يكون الطرفان عضوين معتمدين';
  end if;
  if length(trim(coalesce(p_message,''))) not between 1 and 500 then raise exception 'اكتب رسالة قصيرة لطلب التعارف'; end if;
  if exists(select 1 from public.marriage_contact_requests where sender_id=v_uid and recipient_id=p_recipient_id) then
    raise exception 'سبق إرسال طلب تعارف لهذا العضو؛ لا يمكن تكرار الطلب';
  end if;
  v_test := public.marriage_social_is_test_mode();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text || ':social-introductions:' || date_trunc('day',now())::text,0));

  select p.tier into v_tier
  from public.marriage_vip_subscriptions s
  join public.marriage_vip_packages p on p.id=s.package_id
  join public.marriage_members m on m.user_id=s.user_id
  where s.user_id=v_uid and s.active=true and s.payment_status in ('paid','waived')
    and s.starts_at<=now() and s.ends_at>now()
    and s.audience=case when m.gender='male' then 'male' else 'female' end
    and ((m.gender='male' and m.vip_women_access) or (m.gender='female' and m.vip_men_access))
  order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 0 end desc limit 1;

  if v_tier is null and not v_test then
    select count(*)::integer into v_used from public.marriage_contact_requests
    where sender_id=v_uid and created_at>=date_trunc('week',now());
    if v_used>=2 then raise exception 'استخدمت طلبَي التعارف المجانيين لهذا الأسبوع. فعّل VIP لإرسال طلبات أكثر.'; end if;
  else
    v_daily_limit := case v_tier when 'royal' then 30 when 'gold' then 15 when 'silver' then 5 else 30 end;
    select count(*)::integer into v_used from public.marriage_contact_requests
    where sender_id=v_uid and created_at>=date_trunc('day',now());
    if v_used>=v_daily_limit and not v_test then raise exception 'وصلت إلى الحد اليومي لطلبات التعارف في باقتك. حاول غداً.'; end if;
  end if;

  select id into v_request_id from public.marriage_requests
  where member_id=p_recipient_id and is_published=true and (ends_at is null or ends_at>now())
  order by created_at desc limit 1;
  if v_request_id is null then raise exception 'هذا العضو لم ينشر طلب زواج معتمداً يمكن ربط طلب التعارف به حالياً'; end if;
  insert into public.marriage_contact_requests(request_id,sender_id,recipient_id,message,identity_revealed)
  values(v_request_id,v_uid,p_recipient_id,trim(p_message),false) returning id into v_contact_id;
  return v_contact_id;
end;
$function$;

create or replace function public.marriage_request_private_chat(p_contact_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = 'pg_catalog','public','auth','pg_temp'
as $function$
declare
  c public.marriage_contact_requests%rowtype;
  v_tier text;
  v_chat_limit integer;
  v_active_chats integer;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
  select * into c from public.marriage_contact_requests cr where cr.id=p_contact_request_id;
  if c.id is null or c.sender_id<>auth.uid() then raise exception 'طلب المراسلة متاح لصاحب طلب التعارف فقط'; end if;
  if c.status<>'accepted' then raise exception 'يجب قبول طلب التعارف أولاً'; end if;
  if not exists(select 1 from public.marriage_members m where m.user_id=c.recipient_id and m.status='approved') then raise exception 'الطرف الآخر غير متاح حالياً'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || ':vip-active-chats',0));

  select p.tier into v_tier
  from public.marriage_vip_subscriptions s
  join public.marriage_vip_packages p on p.id=s.package_id
  join public.marriage_members m on m.user_id=s.user_id
  where s.user_id=auth.uid() and s.active=true and s.payment_status in ('paid','waived')
    and s.starts_at<=now() and s.ends_at>now()
    and s.audience=case when m.gender='male' then 'male' else 'female' end
    and ((m.gender='male' and m.vip_women_access) or (m.gender='female' and m.vip_men_access))
  order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 0 end desc limit 1;

  v_chat_limit := case v_tier when 'royal' then 20 when 'gold' then 10 when 'silver' then 3 else 2147483647 end;
  select count(*)::integer into v_active_chats from public.marriage_private_chat_requests cr
  where cr.status='accepted' and (cr.requester_id=auth.uid() or cr.recipient_id=auth.uid());
  if v_active_chats>=v_chat_limit then raise exception 'وصلت إلى الحد الأقصى للمحادثات المقبولة النشطة في باقتك. أنهِ محادثة حالية أولاً.'; end if;
  insert into public.marriage_private_chat_requests(contact_request_id,requester_id,recipient_id)
  values(c.id,c.sender_id,c.recipient_id) on conflict(contact_request_id) do nothing;
  return found;
end;
$function$;
