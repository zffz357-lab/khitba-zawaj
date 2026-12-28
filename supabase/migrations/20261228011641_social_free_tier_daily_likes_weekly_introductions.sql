-- Enforce the agreed free-tier daily like and weekly introduction quotas server-side.
create or replace function public.marriage_social_toggle_like(p_post_id uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare
  v_author uuid;
  v_uid uuid := auth.uid();
  v_is_vip boolean := false;
  v_test boolean := false;
  v_used integer := 0;
begin
  if v_uid is null or not exists (
    select 1 from public.marriage_members m
    where m.user_id = v_uid and m.status = 'approved'
  ) then raise exception 'العضوية غير مفعّلة'; end if;
  select author_id into v_author from public.marriage_social_posts
  where id = p_post_id and status = 'published'
    and (post_type = 'post' or expires_at > now());
  if v_author is null then raise exception 'المنشور غير متاح'; end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':social-likes:' || date_trunc('day', now())::text, 0)
  );
  if exists (select 1 from public.marriage_social_likes where post_id = p_post_id and user_id = v_uid) then
    delete from public.marriage_social_likes where post_id = p_post_id and user_id = v_uid;
    return false;
  end if;
  v_is_vip := public.marriage_social_is_vip(v_uid);
  v_test := public.marriage_social_is_test_mode();
  if not v_is_vip and not v_test then
    select count(*)::integer into v_used from public.marriage_social_likes
    where user_id = v_uid and created_at >= date_trunc('day', now());
    if v_used >= 5 then
      raise exception 'وصلت إلى الحد اليومي للإعجابات المجانية (5 إعجابات). فعّل VIP للاستمتاع بإعجابات أكثر.';
    end if;
  end if;
  insert into public.marriage_social_likes(post_id, user_id) values (p_post_id, v_uid) on conflict do nothing;
  if v_author <> v_uid then
    insert into public.marriage_social_notifications(recipient_id, actor_id, kind, entity_id, body)
    values (v_author, v_uid, 'like', p_post_id, 'أعجب بمنشورك');
  end if;
  return true;
end;
$function$;

create or replace function public.marriage_social_request_introduction(
  p_recipient_id uuid,
  p_message text default 'لفتني منشورك وأرغب بالتعرف عليك باحترام.'
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare
  v_request_id uuid;
  v_contact_id uuid;
  v_uid uuid := auth.uid();
  v_is_vip boolean := false;
  v_test boolean := false;
  v_used integer := 0;
begin
  if v_uid is null or p_recipient_id = v_uid then raise exception 'طلب التعارف غير صالح'; end if;
  if not exists(select 1 from public.marriage_members where user_id = v_uid and status = 'approved')
     or not exists(select 1 from public.marriage_members where user_id = p_recipient_id and status = 'approved') then
    raise exception 'يجب أن يكون الطرفان عضوين معتمدين';
  end if;
  if length(trim(coalesce(p_message, ''))) not between 1 and 500 then raise exception 'اكتب رسالة قصيرة لطلب التعارف'; end if;
  if exists(select 1 from public.marriage_contact_requests where sender_id = v_uid and recipient_id = p_recipient_id) then
    raise exception 'سبق إرسال طلب تعارف لهذا العضو؛ لا يمكن تكرار الطلب';
  end if;
  v_is_vip := public.marriage_social_is_vip(v_uid);
  v_test := public.marriage_social_is_test_mode();
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':social-introductions:' || date_trunc('week', now())::text, 0)
  );
  if not v_is_vip and not v_test then
    select count(*)::integer into v_used from public.marriage_contact_requests
    where sender_id = v_uid and created_at >= date_trunc('week', now());
    if v_used >= 2 then
      raise exception 'استخدمت طلبَي التعارف المجانيين لهذا الأسبوع. فعّل VIP لإرسال طلبات أكثر.';
    end if;
  end if;
  select id into v_request_id from public.marriage_requests
  where member_id = p_recipient_id and is_published = true and (ends_at is null or ends_at > now())
  order by created_at desc limit 1;
  if v_request_id is null then
    raise exception 'هذا العضو لم ينشر طلب زواج معتمداً يمكن ربط طلب التعارف به حالياً';
  end if;
  insert into public.marriage_contact_requests(request_id, sender_id, recipient_id, message, identity_revealed)
  values(v_request_id, v_uid, p_recipient_id, trim(p_message), false)
  returning id into v_contact_id;
  return v_contact_id;
end;
$function$;

revoke all on function public.marriage_social_toggle_like(uuid) from public, anon;
grant execute on function public.marriage_social_toggle_like(uuid) to authenticated;
revoke all on function public.marriage_social_request_introduction(uuid, text) from public, anon;
grant execute on function public.marriage_social_request_introduction(uuid, text) to authenticated;
