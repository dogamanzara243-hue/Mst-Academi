-- MSB-AKADEMI | Eğitim katılım ve devam takibi
-- Ön koşul: training-calendar.sql dosyası çalıştırılmış olmalıdır.

create table if not exists public.training_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.training_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'registered'
    check (status in ('registered','present','absent','excused')),
  registered_at timestamptz not null default now(),
  marked_at timestamptz,
  marked_by uuid references auth.users(id) on delete set null,
  note text,
  unique (event_id, user_id)
);

create index if not exists training_attendance_event_idx
  on public.training_attendance(event_id, status);
create index if not exists training_attendance_user_idx
  on public.training_attendance(user_id, registered_at desc);

alter table public.training_attendance enable row level security;

drop policy if exists "Participants read own training attendance" on public.training_attendance;
create policy "Participants read own training attendance"
  on public.training_attendance for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "Participants register themselves" on public.training_attendance;
create policy "Participants register themselves"
  on public.training_attendance for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'registered'
    and exists (
      select 1 from public.training_events e
      where e.id = event_id
        and e.is_published = true
        and (e.registration_deadline is null or e.registration_deadline >= current_date)
    )
  );

drop policy if exists "Admins manage training attendance" on public.training_attendance;
create policy "Admins manage training attendance"
  on public.training_attendance for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert on public.training_attendance to authenticated;
grant update, delete on public.training_attendance to authenticated;
