-- MSB-AKADEMI | Eğitim takvimi
-- Supabase SQL Editor'de bir kez çalıştırın.

create table if not exists public.training_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  course_id uuid references public.courses(id) on delete set null,
  location text,
  start_at timestamptz not null,
  end_at timestamptz,
  registration_deadline date,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_events_valid_range check (end_at is null or end_at >= start_at)
);

create index if not exists training_events_start_at_idx
  on public.training_events (start_at);
create index if not exists training_events_published_start_idx
  on public.training_events (is_published, start_at);

alter table public.training_events enable row level security;

drop policy if exists "Published training events are visible" on public.training_events;
create policy "Published training events are visible"
  on public.training_events for select
  to anon, authenticated
  using (is_published = true);

drop policy if exists "Admins manage training events" on public.training_events;
create policy "Admins manage training events"
  on public.training_events for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.training_events to anon, authenticated;
grant insert, update, delete on public.training_events to authenticated;
