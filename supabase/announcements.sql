-- MSB-AKADEMI | Duyuru modülü
-- Supabase SQL Editor'de bir kez çalıştırın.

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 8000),
  priority text not null default 'normal'
    check (priority in ('normal', 'important', 'urgent')),
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

grant select on public.announcements to anon, authenticated;
grant insert, update, delete on public.announcements to authenticated;

drop policy if exists "Published announcements are readable" on public.announcements;
create policy "Published announcements are readable"
on public.announcements
for select
to anon, authenticated
using (is_published = true);

drop policy if exists "Admins manage announcements" on public.announcements;
create policy "Admins manage announcements"
on public.announcements
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());
