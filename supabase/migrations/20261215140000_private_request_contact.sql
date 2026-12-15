create schema if not exists private;
create table if not exists private.marriage_request_private_contacts (
 request_id uuid primary key references public.marriage_requests(id) on delete cascade,
 member_id uuid not null references auth.users(id) on delete cascade,
 phone text not null check (char_length(btrim(phone)) between 7 and 30),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table private.marriage_request_private_contacts enable row level security;
revoke all on schema private from public, anon, authenticated;
revoke all on private.marriage_request_private_contacts from public, anon, authenticated;
create or replace function public.marriage_save_private_request_contact(p_request_id uuid,p_phone text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 if auth.uid() is null or p_phone is null or char_length(btrim(p_phone)) not between 7 and 30 then raise exception 'رقم الهاتف غير صالح'; end if;
 if not exists(select 1 from public.marriage_requests r where r.id=p_request_id and r.member_id=auth.uid()) then raise exception 'لا تملك صلاحية حفظ بيانات هذا الطلب'; end if;
 insert into private.marriage_request_private_contacts(request_id,member_id,phone) values(p_request_id,auth.uid(),btrim(p_phone))
 on conflict(request_id) do update set phone=excluded.phone,updated_at=now()
 where private.marriage_request_private_contacts.member_id=auth.uid();
 return true;
end; $$;
create or replace function public.marriage_admin_private_request_contact(p_request_id uuid)
returns text language plpgsql stable security definer set search_path=pg_catalog,public,private as $$
declare v_phone text;
begin
 if not public.marriage_is_admin() then raise exception 'غير مصرح'; end if;
 select c.phone into v_phone from private.marriage_request_private_contacts c where c.request_id=p_request_id;
 return v_phone;
end; $$;
revoke all on function public.marriage_save_private_request_contact(uuid,text) from public,anon;
revoke all on function public.marriage_admin_private_request_contact(uuid) from public,anon;
grant execute on function public.marriage_save_private_request_contact(uuid,text) to authenticated;
grant execute on function public.marriage_admin_private_request_contact(uuid) to authenticated;
