-- ZawajBook community social graph, privacy, moderation, and VIP tier enforcement.

create table if not exists public.marriage_social_friend_requests (
 id uuid primary key default gen_random_uuid(),sender_id uuid not null references auth.users(id) on delete cascade,recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in('pending','accepted','declined','cancelled')),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),responded_at timestamptz,check(sender_id<>recipient_id),unique(sender_id,recipient_id));
create table if not exists public.marriage_social_friendships (
 user_low uuid not null references auth.users(id) on delete cascade,user_high uuid not null references auth.users(id) on delete cascade,created_at timestamptz not null default now(),primary key(user_low,user_high),check(user_low<user_high));
create table if not exists public.marriage_social_blocks (
 blocker_id uuid not null references auth.users(id) on delete cascade,blocked_id uuid not null references auth.users(id) on delete cascade,created_at timestamptz not null default now(),primary key(blocker_id,blocked_id),check(blocker_id<>blocked_id));
create table if not exists public.marriage_social_private_requests (
 id uuid primary key default gen_random_uuid(),requester_id uuid not null references auth.users(id) on delete cascade,recipient_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in('pending','accepted','declined','blocked')),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),responded_at timestamptz,check(requester_id<>recipient_id),unique(requester_id,recipient_id));
create table if not exists public.marriage_social_private_messages (
 id uuid primary key default gen_random_uuid(),request_id uuid not null references public.marriage_social_private_requests(id) on delete cascade,sender_id uuid not null references auth.users(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 3000),created_at timestamptz not null default now(),read_at timestamptz);
create index if not exists marriage_social_private_messages_request_created_idx on public.marriage_social_private_messages(request_id,created_at);
create table if not exists public.marriage_social_post_reports (
 id uuid primary key default gen_random_uuid(),post_id uuid not null references public.marriage_social_posts(id) on delete cascade,reporter_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check(length(trim(reason)) between 3 and 1000),status text not null default 'open' check(status in('open','reviewing','resolved','dismissed')),created_at timestamptz not null default now(),reviewed_at timestamptz,unique(post_id,reporter_id));
create table if not exists public.marriage_social_wheel_claims (
 user_id uuid primary key references auth.users(id) on delete cascade,tier text not null check(tier in('silver','gold','royal')),package_id uuid not null references public.marriage_vip_packages(id),
 claimed_at timestamptz not null default now(),activated_at timestamptz,subscription_id uuid references public.marriage_vip_subscriptions(id));
alter table public.marriage_social_friend_requests enable row level security;
alter table public.marriage_social_friendships enable row level security;
alter table public.marriage_social_blocks enable row level security;
alter table public.marriage_social_private_requests enable row level security;
alter table public.marriage_social_private_messages enable row level security;
alter table public.marriage_social_post_reports enable row level security;
alter table public.marriage_social_wheel_claims enable row level security;
drop policy if exists social_friend_requests_read_participants on public.marriage_social_friend_requests;
create policy social_friend_requests_read_participants on public.marriage_social_friend_requests for select to authenticated using(auth.uid() in(sender_id,recipient_id));
drop policy if exists social_friendships_read_participants on public.marriage_social_friendships;
create policy social_friendships_read_participants on public.marriage_social_friendships for select to authenticated using(auth.uid() in(user_low,user_high));
drop policy if exists social_blocks_read_owner on public.marriage_social_blocks;
create policy social_blocks_read_owner on public.marriage_social_blocks for select to authenticated using(auth.uid()=blocker_id);
drop policy if exists social_private_requests_read_participants on public.marriage_social_private_requests;
create policy social_private_requests_read_participants on public.marriage_social_private_requests for select to authenticated using(auth.uid() in(requester_id,recipient_id));
drop policy if exists social_private_messages_read_participants on public.marriage_social_private_messages;
create policy social_private_messages_read_participants on public.marriage_social_private_messages for select to authenticated using(exists(select 1 from public.marriage_social_private_requests r where r.id=request_id and auth.uid() in(r.requester_id,r.recipient_id) and r.status='accepted'));
drop policy if exists social_reports_read_admin on public.marriage_social_post_reports;
create policy social_reports_read_admin on public.marriage_social_post_reports for select to authenticated using(public.marriage_is_admin());
drop policy if exists social_wheel_claims_read_owner on public.marriage_social_wheel_claims;
create policy social_wheel_claims_read_owner on public.marriage_social_wheel_claims for select to authenticated using(auth.uid()=user_id);
revoke insert,update,delete on public.marriage_social_friend_requests,public.marriage_social_friendships,public.marriage_social_blocks,public.marriage_social_private_requests,public.marriage_social_private_messages,public.marriage_social_post_reports,public.marriage_social_wheel_claims from anon,authenticated;
grant select on public.marriage_social_friend_requests,public.marriage_social_friendships,public.marriage_social_blocks,public.marriage_social_private_requests,public.marriage_social_private_messages,public.marriage_social_wheel_claims,public.marriage_social_post_reports to authenticated;
revoke select on public.marriage_social_likes,public.marriage_social_like_events from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.marriage_can_view_vip(p_audience text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
 select coalesce((select m.status='approved' and m.gender=p_audience and exists(
  select 1 from public.marriage_vip_subscriptions s where s.user_id=m.user_id and s.audience=p_audience
  and s.active=true and s.payment_status in('paid','waived') and now()>=s.starts_at and now()<s.ends_at)
 from public.marriage_members m where m.user_id=auth.uid()),false);
$function$


CREATE OR REPLACE FUNCTION public.marriage_request_private_chat(p_contact_request_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare c public.marriage_contact_requests%rowtype;v_tier text;v_chat_limit integer;v_active_chats integer;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select * into c from public.marriage_contact_requests cr where cr.id=p_contact_request_id;
 if c.id is null or c.sender_id<>auth.uid() then raise exception 'طلب المراسلة متاح لصاحب طلب التعارف فقط'; end if;
 if c.status<>'accepted' then raise exception 'يجب قبول طلب التعارف أولاً'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=c.recipient_id and m.status='approved') then raise exception 'الطرف الآخر غير متاح حالياً'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':vip-active-chats',0));
 select p.tier into v_tier from public.marriage_vip_subscriptions s join public.marriage_vip_packages p on p.id=s.package_id
 join public.marriage_members m on m.user_id=s.user_id
 where s.user_id=auth.uid() and s.active=true and s.payment_status in('paid','waived')
 and s.starts_at<=now() and s.ends_at>now() and s.audience=m.gender and p.audience=m.gender
 order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 0 end desc limit 1;
 v_chat_limit:=case v_tier when 'royal' then 20 when 'gold' then 10 when 'silver' then 3 else 2147483647 end;
 select count(*)::integer into v_active_chats from public.marriage_private_chat_requests cr where cr.status='accepted' and (cr.requester_id=auth.uid() or cr.recipient_id=auth.uid());
 if v_active_chats>=v_chat_limit then raise exception 'وصلت إلى الحد الأقصى للمحادثات المقبولة النشطة في باقتك. أنهِ محادثة حالية أولاً.'; end if;
 insert into public.marriage_private_chat_requests(contact_request_id,requester_id,recipient_id) values(c.id,c.sender_id,c.recipient_id) on conflict(contact_request_id) do nothing;
 return found;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_activate_wheel_vip()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare c public.marriage_social_wheel_claims%rowtype;v_sub uuid;v_uid uuid:=auth.uid();v_features jsonb;v_ends timestamptz;
begin
 if v_uid is null then raise exception 'يجب تسجيل الدخول'; end if;
 select * into c from public.marriage_social_wheel_claims where user_id=v_uid for update;
 if not found then raise exception 'لفّي العجلة أولاً للحصول على هديتك.'; end if;
 if c.activated_at is not null then raise exception 'تم تفعيل هديتك مسبقاً.'; end if;
 v_ends:=now()+interval '3 days';
 insert into public.marriage_vip_subscriptions(user_id,package_id,audience,starts_at,ends_at,payment_status,active,admin_note,source_type)
 values(v_uid,c.package_id,'female',now(),v_ends,'waived',true,'هدية عجلة VIP النسائية لمدة 3 أيام','women_wheel') returning id into v_sub;
 update public.marriage_social_wheel_claims set activated_at=now(),subscription_id=v_sub where user_id=v_uid;
 select feature_flags into v_features from public.marriage_vip_packages where id=c.package_id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(v_uid,null,'vip_wheel',v_sub,'تم تفعيل باقة VIP '||case c.tier when 'silver' then 'الفضية' when 'gold' then 'الذهبية' else 'الملكية' end||' لمدة 3 أيام.');
 return jsonb_build_object('tier',c.tier,'features',coalesce(v_features,'{}'::jsonb),'ends_at',v_ends,'activated',true);
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_add_comment(p_post_id uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_author uuid;v_id uuid;v_tier text;v_used integer:=0;v_limit integer;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 v_tier:=public.marriage_social_current_vip_tier();
 if v_tier is null and not public.marriage_social_is_test_mode() then raise exception 'التعليقات متاحة لعضوية VIP فقط. فعّل باقتك للتعليق.'; end if;
 if length(trim(coalesce(p_body,''))) not between 1 and 1000 then raise exception 'التعليق غير صالح'; end if;
 select author_id into v_author from public.marriage_social_posts where id=p_post_id and status='published' and (post_type='post' or expires_at>now());
 if v_author is null then raise exception 'المنشور غير متاح'; end if;
 v_limit:=case v_tier when 'silver' then 10 when 'gold' then 20 else null end;
 if v_limit is not null then
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':social-comments:'||date_trunc('day',now())::text,0));
  select count(*)::integer into v_used from public.marriage_social_comments where author_id=auth.uid() and created_at>=date_trunc('day',now()) and status='published';
  if v_used>=v_limit then raise exception 'وصلت إلى حد التعليقات اليومي في باقتك: % تعليقاً.',v_limit; end if;
 end if;
 insert into public.marriage_social_comments(post_id,author_id,body) values(p_post_id,auth.uid(),trim(p_body)) returning id into v_id;
 if v_author<>auth.uid() then insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(v_author,auth.uid(),'comment',p_post_id,'علّق على منشورك'); end if;
 return v_id;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_admin_update_post_report(p_report_id uuid, p_status text, p_hide_post boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_post uuid;
begin
 if auth.uid() is null or not public.marriage_is_admin() then raise exception 'غير مصرح للإدارة فقط'; end if;
 if p_status not in('reviewing','resolved','dismissed','open') then raise exception 'حالة البلاغ غير صالحة'; end if;
 select post_id into v_post from public.marriage_social_post_reports where id=p_report_id;
 if v_post is null then raise exception 'البلاغ غير موجود'; end if;
 update public.marriage_social_post_reports set status=p_status,reviewed_at=case when p_status in('resolved','dismissed') then now() else null end where id=p_report_id;
 if p_hide_post then update public.marriage_social_posts set status='removed' where id=v_post; end if;
 return true;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_block_member(p_target_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or p_target_id is null or p_target_id=auth.uid() then raise exception 'الحساب غير صالح'; end if;
 insert into public.marriage_social_blocks(blocker_id,blocked_id) values(auth.uid(),p_target_id) on conflict do nothing;
 update public.marriage_social_private_requests set status='blocked',updated_at=now() where status='accepted' and ((requester_id=auth.uid() and recipient_id=p_target_id) or (requester_id=p_target_id and recipient_id=auth.uid()));
 return true;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_current_vip_tier()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
 select (select coalesce(p.tier,'silver') from public.marriage_vip_subscriptions s
 join public.marriage_members m on m.user_id=s.user_id and m.status='approved'
 left join public.marriage_vip_packages p on p.id=s.package_id
 where s.user_id=auth.uid() and s.active=true and s.payment_status in('paid','waived')
 and s.starts_at<=now() and s.ends_at>now() and s.audience=case when m.gender='male' then 'male' else 'female' end
 order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 1 end desc limit 1);
$function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_friend_states(p_user_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_result jsonb:='{}'::jsonb;v_id uuid;v_low uuid;v_high uuid;v_state text;
begin
 if v_uid is null or not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') then raise exception 'يجب تسجيل الدخول'; end if;
 foreach v_id in array coalesce(p_user_ids,array[]::uuid[]) loop
  if v_id=v_uid then continue; end if;
  v_low:=least(v_uid,v_id);v_high:=greatest(v_uid,v_id);
  if exists(select 1 from public.marriage_social_blocks where (blocker_id=v_uid and blocked_id=v_id) or (blocker_id=v_id and blocked_id=v_uid)) then v_state:='blocked';
  elsif exists(select 1 from public.marriage_social_friendships where user_low=v_low and user_high=v_high) then v_state:='friends';
  elsif exists(select 1 from public.marriage_social_friend_requests where sender_id=v_uid and recipient_id=v_id and status='pending') then v_state:='sent';
  elsif exists(select 1 from public.marriage_social_friend_requests where sender_id=v_id and recipient_id=v_uid and status='pending') then v_state:='received';
  else v_state:='none'; end if;
  v_result:=v_result||jsonb_build_object(v_id::text,v_state);
 end loop;
 return v_result;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_notifications()
 RETURNS TABLE(id uuid, actor_id uuid, kind text, entity_id uuid, body text, created_at timestamp with time zone, read_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_tier text;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'يجب تسجيل الدخول'; end if;
 v_tier:=public.marriage_social_current_vip_tier();
 return query select n.id,
  case when n.kind<>'like' then n.actor_id
       when v_tier='royal' then n.actor_id
       when v_tier='gold' and exists(select 1 from public.marriage_members m where m.user_id=n.actor_id and m.gender='male') then n.actor_id
       else null end,
  n.kind,n.entity_id,n.body,n.created_at,n.read_at
 from public.marriage_social_notifications n where n.recipient_id=auth.uid()
 order by n.created_at desc limit 50;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_post_likes(p_post_id uuid)
 RETURNS TABLE(user_id uuid, nickname text, gender text, avatar text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_tier text;v_author uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select author_id into v_author from public.marriage_social_posts where id=p_post_id and status='published';
 if v_author is null or v_author<>auth.uid() then raise exception 'يمكنك عرض أسماء المعجبين بمنشوراتك فقط'; end if;
 v_tier:=public.marriage_social_current_vip_tier();
 if coalesce(v_tier,'') not in('gold','royal') then return; end if;
 return query select l.user_id,coalesce(p.nickname,'عضو'),m.gender,coalesce(p.avatar,'👤'),l.created_at
 from public.marriage_social_likes l join public.marriage_members m on m.user_id=l.user_id and m.status='approved'
 left join public.marriage_member_profiles p on p.user_id=l.user_id
 where l.post_id=p_post_id and (v_tier='royal' or m.gender='male') order by l.created_at desc limit 200;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_post_stats(p_post_ids uuid[])
 RETURNS TABLE(post_id uuid, like_count bigint, comment_count bigint, liked_by_me boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'يجب تسجيل الدخول بعضوية مفعّلة'; end if;
 return query select p.id,
  (select count(*) from public.marriage_social_likes l where l.post_id=p.id),
  (select count(*) from public.marriage_social_comments c where c.post_id=p.id and c.status='published'),
  exists(select 1 from public.marriage_social_likes l where l.post_id=p.id and l.user_id=auth.uid())
 from public.marriage_social_posts p where p.id=any(coalesce(p_post_ids,array[]::uuid[])) and p.status='published';
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_private_inbox()
 RETURNS TABLE(request_id uuid, other_id uuid, status text, is_incoming boolean, other_name text, other_avatar text, last_message text, last_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 return query select r.id,case when r.requester_id=auth.uid() then r.recipient_id else r.requester_id end,r.status,
 r.recipient_id=auth.uid(),coalesce(p.nickname,'عضو'),coalesce(p.avatar,'👤'),lm.body,coalesce(lm.created_at,r.updated_at)
 from public.marriage_social_private_requests r
 left join public.marriage_member_profiles p on p.user_id=case when r.requester_id=auth.uid() then r.recipient_id else r.requester_id end
 left join lateral(select m.body,m.created_at from public.marriage_social_private_messages m where m.request_id=r.id order by m.created_at desc limit 1) lm on true
 where auth.uid() in(r.requester_id,r.recipient_id) order by coalesce(lm.created_at,r.updated_at) desc limit 100;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_private_messages(p_request_id uuid)
 RETURNS TABLE(id uuid, sender_id uuid, body text, created_at timestamp with time zone, read_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_social_private_requests where id=p_request_id and auth.uid() in(requester_id,recipient_id) and status='accepted') then raise exception 'المحادثة غير متاحة'; end if;
 update public.marriage_social_private_messages set read_at=now() where request_id=p_request_id and sender_id<>auth.uid() and read_at is null;
 return query select m.id,m.sender_id,m.body,m.created_at,m.read_at from public.marriage_social_private_messages m where m.request_id=p_request_id order by m.created_at asc limit 300;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_get_public_vip_tier(p_user_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'يجب تسجيل الدخول بعضوية مفعّلة'; end if;
 if p_user_id is null or not exists(select 1 from public.marriage_members where user_id=p_user_id and status='approved') then return null; end if;
 return (select p.tier from public.marriage_vip_subscriptions s join public.marriage_vip_packages p on p.id=s.package_id
 join public.marriage_members m on m.user_id=s.user_id
 where s.user_id=p_user_id and p.audience=m.gender and s.audience=m.gender and s.active=true
 and s.payment_status in('paid','waived') and s.starts_at<=now() and s.ends_at>now()
 order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 0 end desc limit 1);
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_has_feature(p_user_id uuid, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_member public.marriage_members%rowtype;
begin
 if auth.uid() is null or p_user_id is null or (p_user_id<>auth.uid() and not public.marriage_is_admin()) then return false; end if;
 select * into v_member from public.marriage_members where user_id=p_user_id and status='approved';
 if not found then return false; end if;
 if exists(select 1 from public.marriage_social_test_access t where t.user_id=p_user_id and t.expires_at>now()) then return true; end if;
 return exists(select 1 from public.marriage_vip_subscriptions s left join public.marriage_vip_packages p on p.id=s.package_id
 where s.user_id=p_user_id and s.active=true and s.payment_status in('paid','waived') and s.starts_at<=now() and s.ends_at>now()
 and s.audience=case when v_member.gender='male' then 'male' else 'female' end
 and (s.package_id is null or coalesce((p.feature_flags->>p_feature)::boolean,false)));
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_hide_like_actor()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
 if new.kind='like' then new.actor_id:=null; end if;
 return new;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_is_vip(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
 select exists(select 1 from public.marriage_vip_subscriptions s join public.marriage_members m on m.user_id=s.user_id and m.status='approved'
 where s.user_id=p_user_id and s.active=true and s.payment_status in('paid','waived') and s.starts_at<=now() and s.ends_at>now()
 and s.audience=case when m.gender='male' then 'male' else 'female' end);
$function$


CREATE OR REPLACE FUNCTION public.marriage_social_my_friend_requests()
 RETURNS TABLE(request_id uuid, sender_id uuid, recipient_id uuid, is_incoming boolean, status text, nickname text, avatar text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 return query select r.id,r.sender_id,r.recipient_id,r.recipient_id=auth.uid(),r.status,coalesce(p.nickname,'عضو'),coalesce(p.avatar,'👤'),r.created_at
 from public.marriage_social_friend_requests r
 left join public.marriage_member_profiles p on p.user_id=case when r.sender_id=auth.uid() then r.recipient_id else r.sender_id end
 where auth.uid() in(r.sender_id,r.recipient_id) and r.status='pending' order by r.created_at desc limit 100;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_my_friends()
 RETURNS TABLE(friend_id uuid, nickname text, avatar text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 return query select case when f.user_low=auth.uid() then f.user_high else f.user_low end,
  coalesce(p.nickname,'عضو'),coalesce(p.avatar,'👤'),f.created_at
 from public.marriage_social_friendships f
 left join public.marriage_member_profiles p on p.user_id=case when f.user_low=auth.uid() then f.user_high else f.user_low end
 where auth.uid() in(f.user_low,f.user_high) order by f.created_at desc limit 500;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_report_post(p_post_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_id uuid;v_admin uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.marriage_members where user_id=auth.uid() and status='approved') then raise exception 'يجب تسجيل الدخول بعضوية مفعّلة'; end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 1000 then raise exception 'يرجى توضيح سبب البلاغ'; end if;
 if not exists(select 1 from public.marriage_social_posts where id=p_post_id and status='published') then raise exception 'المنشور غير متاح'; end if;
 insert into public.marriage_social_post_reports(post_id,reporter_id,reason) values(p_post_id,auth.uid(),trim(p_reason))
 on conflict(post_id,reporter_id) do update set reason=excluded.reason,status='open',created_at=now(),reviewed_at=null returning id into v_id;
 for v_admin in select user_id from public.marriage_admins loop
  insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(v_admin,auth.uid(),'post_report',v_id,'وصل بلاغ جديد عن منشور في زواج بوك');
 end loop;
 return v_id;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_request_introduction(p_recipient_id uuid, p_message text DEFAULT 'لفتني منشورك وأرغب بالتعرف عليك باحترام.'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_request_id uuid;v_contact_id uuid;v_tier text;v_daily_limit integer;v_used integer:=0;v_test boolean:=false;
begin
 if v_uid is null or p_recipient_id=v_uid then raise exception 'طلب التعارف غير صالح'; end if;
 if not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'يجب أن يكون الطرفان عضوين معتمدين'; end if;
 if length(trim(coalesce(p_message,''))) not between 1 and 500 then raise exception 'اكتب رسالة قصيرة لطلب التعارف'; end if;
 if exists(select 1 from public.marriage_contact_requests where sender_id=v_uid and recipient_id=p_recipient_id) then raise exception 'سبق إرسال طلب تعارف لهذا العضو؛ لا يمكن تكرار الطلب'; end if;
 v_test:=public.marriage_social_is_test_mode();
 perform pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text||':social-introductions:'||date_trunc('day',now())::text,0));
 select p.tier into v_tier from public.marriage_vip_subscriptions s join public.marriage_vip_packages p on p.id=s.package_id
 join public.marriage_members m on m.user_id=s.user_id
 where s.user_id=v_uid and s.active=true and s.payment_status in('paid','waived') and s.starts_at<=now() and s.ends_at>now()
 and s.audience=m.gender and p.audience=m.gender
 order by case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 else 0 end desc limit 1;
 if v_tier is null and not v_test then
  select count(*)::integer into v_used from public.marriage_contact_requests where sender_id=v_uid and created_at>=date_trunc('week',now());
  if v_used>=2 then raise exception 'استخدمت طلبَي التعارف المجانيين لهذا الأسبوع. فعّل VIP لإرسال طلبات أكثر.'; end if;
 else
  v_daily_limit:=case v_tier when 'royal' then 30 when 'gold' then 15 when 'silver' then 5 else 30 end;
  select count(*)::integer into v_used from public.marriage_contact_requests where sender_id=v_uid and created_at>=date_trunc('day',now());
  if v_used>=v_daily_limit and not v_test then raise exception 'وصلت إلى الحد اليومي لطلبات التعارف في باقتك. حاول غداً.'; end if;
 end if;
 select id into v_request_id from public.marriage_requests where member_id=p_recipient_id and is_published=true and (ends_at is null or ends_at>now()) order by created_at desc limit 1;
 if v_request_id is null then raise exception 'هذا العضو لم ينشر طلب زواج معتمداً يمكن ربط طلب التعارف به حالياً'; end if;
 insert into public.marriage_contact_requests(request_id,sender_id,recipient_id,message,identity_revealed)
 values(v_request_id,v_uid,p_recipient_id,trim(p_message),false) returning id into v_contact_id;
 return v_contact_id;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_respond_friend_request(p_request_id uuid, p_status text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare r public.marriage_social_friend_requests%rowtype;v_low uuid;v_high uuid;
begin
 if auth.uid() is null or p_status not in('accepted','declined') then raise exception 'الطلب غير صالح'; end if;
 select * into r from public.marriage_social_friend_requests where id=p_request_id and recipient_id=auth.uid() and status='pending' for update;
 if not found then raise exception 'طلب الصداقة غير موجود'; end if;
 update public.marriage_social_friend_requests set status=p_status,updated_at=now(),responded_at=now() where id=p_request_id;
 if p_status='accepted' then
  v_low:=least(r.sender_id,r.recipient_id);v_high:=greatest(r.sender_id,r.recipient_id);
  insert into public.marriage_social_friendships(user_low,user_high) values(v_low,v_high) on conflict do nothing;
 end if;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(r.sender_id,auth.uid(),'friend_response',p_request_id,case when p_status='accepted' then 'قبل طلب صداقتك' else 'رفض طلب صداقتك' end);
 return true;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_respond_private_request(p_request_id uuid, p_status text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare r public.marriage_social_private_requests%rowtype;
begin
 if auth.uid() is null or p_status not in('accepted','declined') then raise exception 'الطلب غير صالح'; end if;
 select * into r from public.marriage_social_private_requests where id=p_request_id and recipient_id=auth.uid() and status='pending' for update;
 if not found then raise exception 'طلب المراسلة غير موجود'; end if;
 if p_status='accepted' and exists(select 1 from public.marriage_social_blocks where (blocker_id=auth.uid() and blocked_id=r.requester_id) or (blocker_id=r.requester_id and blocked_id=auth.uid())) then raise exception 'لا يمكن فتح محادثة مع هذا العضو'; end if;
 update public.marriage_social_private_requests set status=p_status,updated_at=now(),responded_at=now() where id=p_request_id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(r.requester_id,auth.uid(),'private_response',p_request_id,case when p_status='accepted' then 'تم قبول طلب المراسلة' else 'تم رفض طلب المراسلة' end);
 return true;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_send_friend_request(p_recipient_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_tier text;v_limit integer;v_used integer;v_id uuid;v_low uuid;v_high uuid;
begin
 if v_uid is null or p_recipient_id is null or p_recipient_id=v_uid then raise exception 'طلب الصداقة غير صالح'; end if;
 if not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'يجب أن يكون الطرفان عضوين مفعّلين'; end if;
 if exists(select 1 from public.marriage_social_blocks where (blocker_id=v_uid and blocked_id=p_recipient_id) or (blocker_id=p_recipient_id and blocked_id=v_uid)) then raise exception 'لا يمكن إرسال طلب لهذا العضو'; end if;
 v_tier:=public.marriage_social_current_vip_tier();
 if v_tier is null and not public.marriage_social_is_test_mode() then raise exception 'إرسال طلبات الصداقة ميزة VIP فضي أو أعلى.'; end if;
 v_limit:=case v_tier when 'silver' then 4 when 'gold' then 7 else null end;
 if v_limit is not null then
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':social-friends:'||date_trunc('day',now())::text,0));
  select count(*)::integer into v_used from public.marriage_social_friend_requests where sender_id=v_uid and created_at>=date_trunc('day',now());
  if v_used>=v_limit then raise exception 'وصلت إلى حد طلبات الصداقة اليومي: % طلبات.',v_limit; end if;
 end if;
 v_low:=least(v_uid,p_recipient_id);v_high:=greatest(v_uid,p_recipient_id);
 if exists(select 1 from public.marriage_social_friendships where user_low=v_low and user_high=v_high) then raise exception 'هذا العضو موجود ضمن أصدقائك بالفعل'; end if;
 insert into public.marriage_social_friend_requests(sender_id,recipient_id) values(v_uid,p_recipient_id)
 on conflict(sender_id,recipient_id) do update set status='pending',created_at=now(),updated_at=now(),responded_at=null
 where public.marriage_social_friend_requests.status='declined' returning id into v_id;
 if v_id is null then raise exception 'يوجد طلب صداقة سابق أو طلب قيد الانتظار'; end if;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(p_recipient_id,v_uid,'friend_request',v_id,'أرسل لك طلب صداقة جديد');
 return v_id;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_send_private_message(p_request_id uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare r public.marriage_social_private_requests%rowtype;v_id uuid;v_recipient uuid;
begin
 if auth.uid() is null or length(trim(coalesce(p_body,''))) not between 1 and 3000 then raise exception 'نص الرسالة غير صالح'; end if;
 select * into r from public.marriage_social_private_requests where id=p_request_id and auth.uid() in(requester_id,recipient_id) and status='accepted';
 if not found then raise exception 'المحادثة غير مفعّلة'; end if;
 v_recipient:=case when r.requester_id=auth.uid() then r.recipient_id else r.requester_id end;
 if exists(select 1 from public.marriage_social_blocks where (blocker_id=auth.uid() and blocked_id=v_recipient) or (blocker_id=v_recipient and blocked_id=auth.uid())) then raise exception 'تم إيقاف التواصل بين الحسابين'; end if;
 insert into public.marriage_social_private_messages(request_id,sender_id,body) values(p_request_id,auth.uid(),trim(p_body)) returning id into v_id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(v_recipient,auth.uid(),'private_message',p_request_id,'وصلتك رسالة خاصة جديدة');
 return v_id;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_send_private_request(p_recipient_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_tier text;v_low uuid;v_high uuid;v_id uuid;v_status text;
begin
 if v_uid is null or p_recipient_id is null or p_recipient_id=v_uid then raise exception 'طلب المراسلة غير صالح'; end if;
 if not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 if exists(select 1 from public.marriage_social_blocks where (blocker_id=v_uid and blocked_id=p_recipient_id) or (blocker_id=p_recipient_id and blocked_id=v_uid)) then raise exception 'التواصل مع هذا العضو غير متاح'; end if;
 v_tier:=public.marriage_social_current_vip_tier();
 if v_tier is null and not public.marriage_social_is_test_mode() then raise exception 'طلبات المراسلة متاحة لأعضاء VIP فضي وما فوق فقط.'; end if;
 v_low:=least(v_uid,p_recipient_id);v_high:=greatest(v_uid,p_recipient_id);
 if not exists(select 1 from public.marriage_social_friendships where user_low=v_low and user_high=v_high) then raise exception 'يجب أن يقبل الطرف الآخر طلب صداقتك أولاً.'; end if;
 v_status:=case when v_tier='royal' or public.marriage_social_is_test_mode() then 'accepted' else 'pending' end;
 select id,status into v_id,v_status from public.marriage_social_private_requests where requester_id=v_uid and recipient_id=p_recipient_id;
 if v_id is not null then
  if v_status='accepted' then return v_id; end if;
  if v_status='pending' then raise exception 'طلب المراسلة قيد الانتظار بالفعل.'; end if;
  update public.marriage_social_private_requests set status=case when public.marriage_social_current_vip_tier()='royal' then 'accepted' else 'pending' end,
   created_at=now(),updated_at=now(),responded_at=case when public.marriage_social_current_vip_tier()='royal' then now() else null end
  where id=v_id returning id,status into v_id,v_status;
 else
  insert into public.marriage_social_private_requests(requester_id,recipient_id,status,responded_at)
  values(v_uid,p_recipient_id,v_status,case when v_status='accepted' then now() else null end) returning id into v_id;
 end if;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body)
 values(p_recipient_id,v_uid,case when v_status='accepted' then 'private_message' else 'private_request' end,v_id,
 case when v_status='accepted' then 'بدأ عضو ملكي محادثة مباشرة معك' else 'أرسل لك طلب بدء محادثة خاصة' end);
 return v_id;
end; $function$


CREATE OR REPLACE FUNCTION public.marriage_social_spin_women_vip_wheel()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_gender text;v_tier text;v_package uuid;v_features jsonb;
begin
 if v_uid is null then raise exception 'يجب تسجيل الدخول'; end if;
 select gender into v_gender from public.marriage_members where user_id=v_uid and status='approved';
 if v_gender is distinct from 'female' then raise exception 'عجلة الهدايا مخصصة لحسابات النساء فقط.'; end if;
 if exists(select 1 from public.marriage_social_wheel_claims where user_id=v_uid) then raise exception 'لقد استخدمت عجلة الهدية من قبل.'; end if;
 v_tier:=case floor(random()*3)::int when 0 then 'silver' when 1 then 'gold' else 'royal' end;
 select id,feature_flags into v_package,v_features from public.marriage_vip_packages
 where audience='female' and tier=v_tier order by case when duration_days=30 then 0 else 1 end,sort_order limit 1;
 if v_package is null then raise exception 'تعذر تجهيز باقات الهدية حالياً.'; end if;
 insert into public.marriage_social_wheel_claims(user_id,tier,package_id) values(v_uid,v_tier,v_package);
 return jsonb_build_object('tier',v_tier,'features',coalesce(v_features,'{}'::jsonb),
  'message',case v_tier when 'silver' then 'مبروك! ربحتِ VIP فضي لمدة 3 أيام.' when 'gold' then 'مبروك! ربحتِ VIP ذهبي لمدة 3 أيام.' else 'مبروك! ربحتِ VIP ملكي لمدة 3 أيام.' end);
end; $function$


create or replace function public.marriage_social_hide_like_actor() returns trigger language plpgsql set search_path=pg_catalog,public as $$ begin if new.kind='like' then new.actor_id:=null; end if; return new; end; $$;
drop trigger if exists marriage_social_hide_like_actor_trigger on public.marriage_social_notifications;
create trigger marriage_social_hide_like_actor_trigger before insert on public.marriage_social_notifications for each row execute function public.marriage_social_hide_like_actor();
update public.marriage_social_notifications set actor_id=null where kind='like' and actor_id is not null;


revoke all on function public.marriage_social_current_vip_tier() from public,anon; grant execute on function public.marriage_social_current_vip_tier() to authenticated;
revoke all on function public.marriage_social_send_friend_request(uuid) from public,anon;
revoke all on function public.marriage_social_respond_friend_request(uuid,text) from public,anon;
revoke all on function public.marriage_social_get_friend_states(uuid[]) from public,anon;
revoke all on function public.marriage_social_my_friend_requests() from public,anon;
revoke all on function public.marriage_social_my_friends() from public,anon;
revoke all on function public.marriage_social_send_private_request(uuid) from public,anon;
revoke all on function public.marriage_social_respond_private_request(uuid,text) from public,anon;
revoke all on function public.marriage_social_get_private_inbox() from public,anon;
revoke all on function public.marriage_social_get_private_messages(uuid) from public,anon;
revoke all on function public.marriage_social_send_private_message(uuid,text) from public,anon;
revoke all on function public.marriage_social_block_member(uuid) from public,anon;
revoke all on function public.marriage_social_report_post(uuid,text) from public,anon;
revoke all on function public.marriage_social_admin_update_post_report(uuid,text,boolean) from public,anon;
revoke all on function public.marriage_social_get_post_likes(uuid) from public,anon;
revoke all on function public.marriage_social_get_post_stats(uuid[]) from public,anon;
revoke all on function public.marriage_social_get_notifications() from public,anon;
revoke all on function public.marriage_social_spin_women_vip_wheel() from public,anon;
revoke all on function public.marriage_social_activate_wheel_vip() from public,anon;
grant execute on function public.marriage_social_send_friend_request(uuid) to authenticated;
grant execute on function public.marriage_social_respond_friend_request(uuid,text) to authenticated;
grant execute on function public.marriage_social_get_friend_states(uuid[]) to authenticated;
grant execute on function public.marriage_social_my_friend_requests() to authenticated;
grant execute on function public.marriage_social_my_friends() to authenticated;
grant execute on function public.marriage_social_send_private_request(uuid) to authenticated;
grant execute on function public.marriage_social_respond_private_request(uuid,text) to authenticated;
grant execute on function public.marriage_social_get_private_inbox() to authenticated;
grant execute on function public.marriage_social_get_private_messages(uuid) to authenticated;
grant execute on function public.marriage_social_send_private_message(uuid,text) to authenticated;
grant execute on function public.marriage_social_block_member(uuid) to authenticated;
grant execute on function public.marriage_social_report_post(uuid,text) to authenticated;
grant execute on function public.marriage_social_admin_update_post_report(uuid,text,boolean) to authenticated;
grant execute on function public.marriage_social_get_post_likes(uuid) to authenticated;
grant execute on function public.marriage_social_get_post_stats(uuid[]) to authenticated;
grant execute on function public.marriage_social_get_notifications() to authenticated;
grant execute on function public.marriage_social_spin_women_vip_wheel() to authenticated;
grant execute on function public.marriage_social_activate_wheel_vip() to authenticated;


-- Keep automatic VIP cosmetic grants synchronized with active tier durations.
CREATE OR REPLACE FUNCTION public.marriage_social_sync_vip_cosmetics()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tier_rank integer:=0;
  v_codes text[]:=array[]::text[];
  v_item record;
  v_item_rank integer;
  v_item_expiry timestamptz;
  v_auto_codes text[]:=array[
    'vip-silver-frame','vip-silver-glow','vip-silver-name',
    'vip-gold-frame','vip-gold-crown','vip-gold-glow','vip-gold-name',
    'vip-royal-frame','vip-royal-crown','vip-royal-glow','vip-royal-name'
  ];
begin
  with active as (
    select coalesce(case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 end,1) as tier_rank
    from public.marriage_vip_subscriptions s left join public.marriage_vip_packages p on p.id=s.package_id
    where s.user_id=new.user_id and s.active=true and s.payment_status in ('paid','waived')
      and s.starts_at<=now() and s.ends_at>now()
  )
  select coalesce(max(tier_rank),0) into v_tier_rank from active;

  if v_tier_rank>=1 then v_codes:=v_codes||array['vip-silver-frame','vip-silver-glow','vip-silver-name']; end if;
  if v_tier_rank>=2 then v_codes:=v_codes||array['vip-gold-frame','vip-gold-crown','vip-gold-glow','vip-gold-name']; end if;
  if v_tier_rank>=3 then v_codes:=v_codes||array['vip-royal-frame','vip-royal-crown','vip-royal-glow','vip-royal-name']; end if;

  update public.marriage_social_inventory i set equipped=false,expires_at=now()
  from public.marriage_social_inventory_catalog c
  where i.item_id=c.id and i.user_id=new.user_id and i.source='vip'
    and c.code=any(v_auto_codes)
    and (v_tier_rank=0 or not(c.code=any(v_codes)));

  if v_tier_rank>0 then
    for v_item in select id,code from public.marriage_social_inventory_catalog where code=any(v_codes) and active=true
    loop
      v_item_rank:=case when v_item.code like 'vip-royal-%' then 3 when v_item.code like 'vip-gold-%' then 2 else 1 end;
      select max(s.ends_at) into v_item_expiry
      from public.marriage_vip_subscriptions s left join public.marriage_vip_packages p on p.id=s.package_id
      where s.user_id=new.user_id and s.active=true and s.payment_status in ('paid','waived')
        and s.starts_at<=now() and s.ends_at>now()
        and coalesce(case p.tier when 'royal' then 3 when 'gold' then 2 when 'silver' then 1 end,1)>=v_item_rank;

      update public.marriage_social_inventory set expires_at=greatest(coalesce(expires_at,'-infinity'::timestamptz),v_item_expiry)
      where user_id=new.user_id and item_id=v_item.id and source='vip' and (expires_at is null or expires_at>now());
      if not found and not exists(select 1 from public.marriage_social_inventory i where i.user_id=new.user_id and i.item_id=v_item.id and (i.expires_at is null or i.expires_at>now())) then
        insert into public.marriage_social_inventory(user_id,item_id,source,expires_at,equipped,display_on_profile)
        values(new.user_id,v_item.id,'vip',v_item_expiry,false,false);
      end if;
    end loop;
  end if;
  return new;
end;
$function$



-- Do not allow declined requests to be re-used to bypass daily request quotas.
CREATE OR REPLACE FUNCTION public.marriage_social_send_friend_request(p_recipient_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_tier text;v_limit integer;v_used integer;v_id uuid;v_low uuid;v_high uuid;
begin
 if v_uid is null or p_recipient_id is null or p_recipient_id=v_uid then raise exception 'طلب الصداقة غير صالح'; end if;
 if not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') or not exists(select 1 from public.marriage_members where user_id=p_recipient_id and status='approved') then raise exception 'يجب أن يكون الطرفان عضوين مفعّلين'; end if;
 if exists(select 1 from public.marriage_social_blocks where (blocker_id=v_uid and blocked_id=p_recipient_id) or (blocker_id=p_recipient_id and blocked_id=v_uid)) then raise exception 'لا يمكن إرسال طلب لهذا العضو'; end if;
 v_tier:=public.marriage_social_current_vip_tier();
 if v_tier is null and not public.marriage_social_is_test_mode() then raise exception 'إرسال طلبات الصداقة ميزة VIP فضي أو أعلى.'; end if;
 v_limit:=case v_tier when 'silver' then 4 when 'gold' then 7 else null end;
 if v_limit is not null then
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':social-friends:'||date_trunc('day',now())::text,0));
  select count(*)::integer into v_used from public.marriage_social_friend_requests where sender_id=v_uid and created_at>=date_trunc('day',now());
  if v_used>=v_limit then raise exception 'وصلت إلى حد طلبات الصداقة اليومي: % طلبات.',v_limit; end if;
 end if;
 v_low:=least(v_uid,p_recipient_id);v_high:=greatest(v_uid,p_recipient_id);
 if exists(select 1 from public.marriage_social_friendships where user_low=v_low and user_high=v_high) then raise exception 'هذا العضو موجود ضمن أصدقائك بالفعل'; end if;
 if exists(select 1 from public.marriage_social_friend_requests where sender_id=v_uid and recipient_id=p_recipient_id) then raise exception 'سبق إرسال طلب صداقة لهذا العضو؛ لا يمكن تكراره.'; end if;
 insert into public.marriage_social_friend_requests(sender_id,recipient_id) values(v_uid,p_recipient_id) returning id into v_id;
 insert into public.marriage_social_notifications(recipient_id,actor_id,kind,entity_id,body) values(p_recipient_id,v_uid,'friend_request',v_id,'أرسل لك طلب صداقة جديد');
 return v_id;
end; $function$



-- Surface declined requests so the sender cannot retry the same recipient to evade quotas.
CREATE OR REPLACE FUNCTION public.marriage_social_get_friend_states(p_user_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_result jsonb:='{}'::jsonb;v_id uuid;v_low uuid;v_high uuid;v_state text;
begin
 if v_uid is null or not exists(select 1 from public.marriage_members where user_id=v_uid and status='approved') then raise exception 'يجب تسجيل الدخول'; end if;
 foreach v_id in array coalesce(p_user_ids,array[]::uuid[]) loop
  if v_id=v_uid then continue; end if;
  v_low:=least(v_uid,v_id);v_high:=greatest(v_uid,v_id);
  if exists(select 1 from public.marriage_social_blocks where (blocker_id=v_uid and blocked_id=v_id) or (blocker_id=v_id and blocked_id=v_uid)) then v_state:='blocked';
  elsif exists(select 1 from public.marriage_social_friendships where user_low=v_low and user_high=v_high) then v_state:='friends';
  elsif exists(select 1 from public.marriage_social_friend_requests where sender_id=v_uid and recipient_id=v_id and status='pending') then v_state:='sent';
  elsif exists(select 1 from public.marriage_social_friend_requests where sender_id=v_id and recipient_id=v_uid and status='pending') then v_state:='received';
  elsif exists(select 1 from public.marriage_social_friend_requests where sender_id=v_uid and recipient_id=v_id and status='declined') then v_state:='declined';
  else v_state:='none'; end if;
  v_result:=v_result||jsonb_build_object(v_id::text,v_state);
 end loop;
 return v_result;
end; $function$

