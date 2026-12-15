alter table public.marriage_members
  add column if not exists adult_confirmed boolean not null default false,
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz;

drop policy if exists marriage_members_insert_own on public.marriage_members;

create policy marriage_members_insert_own
on public.marriage_members
for insert
to authenticated
with check (
  user_id = auth.uid()
  and status = 'pending'
  and vip_women_access = false
  and vip_men_access = false
  and adult_confirmed is true
  and terms_version = '2026-12-15-v1'
  and terms_accepted_at is not null
);
