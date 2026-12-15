create table if not exists public.marriage_support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  sender_name text not null check (char_length(btrim(sender_name)) between 2 and 80),
  contact text not null check (char_length(btrim(contact)) between 3 and 120),
  subject text not null check (char_length(btrim(subject)) between 3 and 120),
  message text not null check (char_length(btrim(message)) between 10 and 3000),
  status text not null default 'new' check (status in ('new','in_progress','resolved','closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.marriage_support_messages enable row level security;
revoke all on public.marriage_support_messages from public, anon, authenticated;
grant insert on public.marriage_support_messages to anon, authenticated;
grant select, update on public.marriage_support_messages to authenticated;
drop policy if exists marriage_support_public_submit on public.marriage_support_messages;
create policy marriage_support_public_submit on public.marriage_support_messages
for insert to anon, authenticated
with check (user_id is null or user_id = (select auth.uid()));
drop policy if exists marriage_support_admin_read on public.marriage_support_messages;
create policy marriage_support_admin_read on public.marriage_support_messages
for select to authenticated using (public.marriage_is_admin());
drop policy if exists marriage_support_admin_update on public.marriage_support_messages;
create policy marriage_support_admin_update on public.marriage_support_messages
for update to authenticated using (public.marriage_is_admin())
with check (public.marriage_is_admin());
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public'
      and tablename='marriage_support_messages'
  ) then
    alter publication supabase_realtime add table public.marriage_support_messages;
  end if;
end $$;