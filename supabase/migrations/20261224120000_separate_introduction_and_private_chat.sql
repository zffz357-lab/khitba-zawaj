-- Two-step marriage introduction: accepted introduction does not open chat.
create table if not exists public.marriage_private_chat_requests (
 contact_request_id uuid primary key references public.marriage_contact_requests(id) on delete cascade,
 requester_id uuid not null references public.marriage_members(user_id) on delete cascade,
 recipient_id uuid not null references public.marriage_members(user_id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),responded_at timestamptz,read_at timestamptz,
 constraint marriage_private_chat_requests_distinct_members check(requester_id<>recipient_id)
);
create index if not exists marriage_private_chat_requests_recipient_status_idx on public.marriage_private_chat_requests(recipient_id,status,created_at desc);
create index if not exists marriage_private_chat_requests_requester_status_idx on public.marriage_private_chat_requests(requester_id,status,created_at desc);
-- Preserve only conversations that were already actively used before the new consent step.
insert into public.marriage_private_chat_requests(contact_request_id,requester_id,recipient_id,status,created_at,updated_at,responded_at,read_at)
select c.id,c.sender_id,c.recipient_id,'accepted',c.created_at,coalesce(c.updated_at,c.created_at),coalesce(c.updated_at,c.created_at),now()
from public.marriage_contact_requests c
where c.status='accepted' and exists(select 1 from public.marriage_chat_messages msg where msg.contact_request_id=c.id)
on conflict(contact_request_id) do nothing;
alter table public.marriage_private_chat_requests enable row level security;
revoke all on public.marriage_private_chat_requests from public,anon,authenticated;
grant select on public.marriage_private_chat_requests to authenticated;
drop policy if exists marriage_private_chat_requests_participant_read on public.marriage_private_chat_requests;
create policy marriage_private_chat_requests_participant_read on public.marriage_private_chat_requests for select to authenticated
using(requester_id=(select auth.uid()) or recipient_id=(select auth.uid()) or public.marriage_is_admin());

create or replace function public.marriage_request_private_chat(p_contact_request_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare c public.marriage_contact_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select * into c from public.marriage_contact_requests cr where cr.id=p_contact_request_id;
 if c.id is null or c.sender_id<>auth.uid() then raise exception 'طلب المراسلة متاح لصاحب طلب التعارف فقط'; end if;
 if c.status<>'accepted' then raise exception 'يجب قبول طلب التعارف أولاً'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=c.recipient_id and m.status='approved') then raise exception 'الطرف الآخر غير متاح حالياً'; end if;
 insert into public.marriage_private_chat_requests(contact_request_id,requester_id,recipient_id) values(c.id,c.sender_id,c.recipient_id) on conflict(contact_request_id) do nothing;
 return found;
end; $$;

create or replace function public.marriage_respond_private_chat_request(p_contact_request_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 if p_status not in('accepted','declined') then raise exception 'الحالة المطلوبة غير صالحة'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 update public.marriage_private_chat_requests cr set status=p_status,updated_at=now(),responded_at=now()
 where cr.contact_request_id=p_contact_request_id and cr.recipient_id=auth.uid() and cr.status='pending'
 and exists(select 1 from public.marriage_contact_requests c join public.marriage_members s on s.user_id=c.sender_id and s.status='approved'
 join public.marriage_members r on r.user_id=c.recipient_id and r.status='approved' where c.id=cr.contact_request_id and c.status='accepted');
 return found;
end; $$;

create or replace function public.marriage_my_private_chat_requests()
returns table(contact_request_id uuid,is_incoming boolean,status text,other_label text,other_avatar text,created_at timestamptz,updated_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 update public.marriage_private_chat_requests cr set read_at=now() where cr.recipient_id=auth.uid() and cr.status='pending' and cr.read_at is null;
 return query select cr.contact_request_id,cr.recipient_id=auth.uid(),cr.status,coalesce(mp.nickname,'عضو مسجل'),coalesce(mp.avatar,'👤'),cr.created_at,cr.updated_at
 from public.marriage_private_chat_requests cr
 left join public.marriage_member_profiles mp on mp.user_id=case when cr.requester_id=auth.uid() then cr.recipient_id else cr.requester_id end
 where cr.requester_id=auth.uid() or cr.recipient_id=auth.uid() order by cr.created_at desc;
end; $$;

create or replace function public.marriage_mark_contact_profile_reviewed(p_contact_request_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 update public.marriage_contact_requests c set profile_viewed_at=coalesce(c.profile_viewed_at,now())
 where c.id=p_contact_request_id and c.recipient_id=auth.uid() and c.status='pending'
 and exists(select 1 from public.marriage_members m where m.user_id=c.recipient_id and m.status='approved')
 and exists(select 1 from public.marriage_members m where m.user_id=c.sender_id and m.status='approved');
 return found;
end; $$;

create or replace function public.marriage_get_contact_other_profile(p_contact_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,private,auth,pg_temp as $$
declare v_other uuid; v_profile jsonb;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select case when c.sender_id=auth.uid() then c.recipient_id else c.sender_id end into v_other
 from public.marriage_contact_requests c where c.id=p_contact_request_id and c.status='accepted' and auth.uid() in(c.sender_id,c.recipient_id);
 if v_other is null then raise exception 'التفاصيل الإضافية متاحة بعد قبول التعارف من الطرفين'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved')
 or not exists(select 1 from public.marriage_members m where m.user_id=v_other and m.status='approved') then raise exception 'العضوية غير مفعّلة'; end if;
 select jsonb_build_object('nickname',mp.nickname,'avatar',mp.avatar,'gender',m.gender,'age',coalesce(d.age,r.age),
 'city',coalesce(d.city,d.residence_city,r.city),'residence_country',d.residence_country,'residence_city',d.residence_city,'origin_city',d.origin_city,
 'occupation',coalesce(d.occupation,r.job),'annual_income_range',case when d.share_income then d.annual_income_range else null end,
 'annual_income_currency',case when d.share_income then d.annual_income_currency else null end,'profile_bio',coalesce(d.profile_bio,r.about),
 'marital_status',coalesce(d.marital_status,r.marital_status),'education_level',coalesce(d.education_level,r.education_level),
 'education_specialty',coalesce(d.education_specialty,r.education_specialty),'height_cm',coalesce(d.height_cm,r.height_cm),
 'height_accuracy',coalesce(d.height_accuracy,r.height_accuracy),'weight_kg',coalesce(d.weight_kg,r.weight_kg),
 'weight_accuracy',coalesce(d.weight_accuracy,r.weight_accuracy),'wants_children',coalesce(d.wants_children,r.wants_children),
 'has_children',coalesce(d.has_children,r.has_children),'smoking_status',coalesce(d.smoking_status,r.smoking_status),
 'hobbies',case when cardinality(coalesce(d.hobbies,'{}'))>0 then d.hobbies else coalesce(r.hobbies,'{}') end,
 'religion',coalesce(d.religion,r.religion),'financial_level',coalesce(d.financial_level,r.financial_level))
 into v_profile from public.marriage_members m
 left join public.marriage_member_profiles mp on mp.user_id=m.user_id
 left join private.marriage_member_profile_details d on d.user_id=m.user_id
 left join lateral(select age,city,job,about,marital_status,education_level,education_specialty,height_cm,height_accuracy,weight_kg,weight_accuracy,
 wants_children,has_children,smoking_status,hobbies,religion,financial_level from public.marriage_requests
 where member_id=m.user_id order by created_at desc limit 1) r on true
 where m.user_id=v_other and m.status='approved';
 if v_profile is null then raise exception 'تعذر تحميل الملف الشخصي'; end if;
 return v_profile;
end; $$;

create or replace function public.marriage_get_contact_sender_profile(p_contact_request_id uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,public,private,auth,pg_temp as $$
 select public.marriage_get_contact_other_profile(p_contact_request_id);
$$;

drop policy if exists marriage_chat_messages_participant_read on public.marriage_chat_messages;
create policy marriage_chat_messages_participant_read on public.marriage_chat_messages for select to authenticated
using(exists(select 1 from public.marriage_contact_requests c
 join public.marriage_private_chat_requests cr on cr.contact_request_id=c.id and cr.status='accepted'
 join public.marriage_members s on s.user_id=c.sender_id and s.status='approved'
 join public.marriage_members r on r.user_id=c.recipient_id and r.status='approved'
 where c.id=marriage_chat_messages.contact_request_id and c.status='accepted' and (c.sender_id=(select auth.uid()) or c.recipient_id=(select auth.uid())))
 or public.marriage_is_admin());
drop policy if exists marriage_chat_messages_participant_insert on public.marriage_chat_messages;
create policy marriage_chat_messages_participant_insert on public.marriage_chat_messages for insert to authenticated
with check(sender_id=(select auth.uid()) and exists(select 1 from public.marriage_contact_requests c
 join public.marriage_private_chat_requests cr on cr.contact_request_id=c.id and cr.status='accepted'
 join public.marriage_members s on s.user_id=c.sender_id and s.status='approved'
 join public.marriage_members r on r.user_id=c.recipient_id and r.status='approved'
 where c.id=marriage_chat_messages.contact_request_id and c.status='accepted' and (c.sender_id=(select auth.uid()) or c.recipient_id=(select auth.uid()))));

create or replace function public.marriage_my_chat_messages(p_contact_request_id uuid)
returns table(id uuid,sender_is_me boolean,sender_label text,body text,created_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public,auth,pg_temp as $$
declare c public.marriage_contact_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
 select * into c from public.marriage_contact_requests where id=p_contact_request_id;
 if c.id is null or auth.uid() not in(c.sender_id,c.recipient_id) then raise exception 'غير مصرح'; end if;
 if c.status<>'accepted' then raise exception 'يجب قبول طلب التعارف أولاً'; end if;
 if not exists(select 1 from public.marriage_private_chat_requests cr where cr.contact_request_id=c.id and cr.status='accepted') then raise exception 'المحادثة تفتح بعد قبول طلب المراسلة'; end if;
 if not exists(select 1 from public.marriage_members m where m.user_id=c.sender_id and m.status='approved')
 or not exists(select 1 from public.marriage_members m where m.user_id=c.recipient_id and m.status='approved') then raise exception 'المحادثة متاحة للأعضاء الموافق عليهم فقط'; end if;
 return query select m.id,m.sender_id=auth.uid(),case when m.sender_id=auth.uid() then 'أنت' else coalesce(p.nickname,'عضو') end,m.body,m.created_at
 from public.marriage_chat_messages m left join public.marriage_member_profiles p on p.user_id=m.sender_id
 where m.contact_request_id=p_contact_request_id order by m.created_at;
end; $$;

create or replace function public.marriage_my_contact_unread_count()
returns integer language sql stable security definer set search_path=pg_catalog,public,auth,pg_temp as $$
 select (
   select count(*)::integer from public.marriage_contact_requests c
   where c.recipient_id=auth.uid() and c.status='pending' and c.read_at is null
 ) + (
   select count(*)::integer from public.marriage_private_chat_requests cr
   where cr.recipient_id=auth.uid() and cr.status='pending' and cr.read_at is null
 )
 where auth.uid() is not null
 and exists(select 1 from public.marriage_members m where m.user_id=auth.uid() and m.status='approved');
$$;
revoke all on function public.marriage_my_contact_unread_count() from public,anon;
grant execute on function public.marriage_my_contact_unread_count() to authenticated;

revoke all on function public.marriage_request_private_chat(uuid) from public,anon; grant execute on function public.marriage_request_private_chat(uuid) to authenticated;
revoke all on function public.marriage_respond_private_chat_request(uuid,text) from public,anon; grant execute on function public.marriage_respond_private_chat_request(uuid,text) to authenticated;
revoke all on function public.marriage_my_private_chat_requests() from public,anon; grant execute on function public.marriage_my_private_chat_requests() to authenticated;
revoke all on function public.marriage_mark_contact_profile_reviewed(uuid) from public,anon; grant execute on function public.marriage_mark_contact_profile_reviewed(uuid) to authenticated;
revoke all on function public.marriage_get_contact_other_profile(uuid) from public,anon; grant execute on function public.marriage_get_contact_other_profile(uuid) to authenticated;
revoke all on function public.marriage_get_contact_sender_profile(uuid) from public,anon; grant execute on function public.marriage_get_contact_sender_profile(uuid) to authenticated;
revoke all on function public.marriage_my_chat_messages(uuid) from public,anon; grant execute on function public.marriage_my_chat_messages(uuid) to authenticated;

do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='marriage_private_chat_requests') then
 alter publication supabase_realtime add table public.marriage_private_chat_requests;
 end if;
end $$;