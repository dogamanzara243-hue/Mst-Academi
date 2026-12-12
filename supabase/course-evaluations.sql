-- MSB-AKADEMI | Eğitim değerlendirmeleri
create table if not exists public.course_evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  content_rating smallint not null check (content_rating between 1 and 5),
  delivery_rating smallint not null check (delivery_rating between 1 and 5),
  overall_rating smallint not null check (overall_rating between 1 and 5),
  comment text null check (comment is null or char_length(comment) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);
alter table public.course_evaluations enable row level security;
drop policy if exists "course_evaluations_insert_own" on public.course_evaluations;
create policy "course_evaluations_insert_own" on public.course_evaluations
for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "course_evaluations_update_own" on public.course_evaluations;
create policy "course_evaluations_update_own" on public.course_evaluations
for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "course_evaluations_select_own_admin" on public.course_evaluations;
create policy "course_evaluations_select_own_admin" on public.course_evaluations
for select to authenticated using (user_id = auth.uid() or public.is_admin());
grant select, insert, update on public.course_evaluations to authenticated;
