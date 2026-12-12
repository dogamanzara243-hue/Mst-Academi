-- MSB-AKADEMI | 2. AŞAMA: ZORUNLU EĞİTİM ATAMALARI
-- Atamalar mevcut courses, profiles ve org_unit_memberships kayıtlarını kullanır.
begin;

create table if not exists public.training_assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid null references auth.users(id) on delete cascade,
  unit_id uuid null references public.org_units(id) on delete cascade,
  assigned_by uuid null references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  due_date date null,
  note text null,
  is_active boolean not null default true,
  constraint training_assignments_one_target check (
    (user_id is not null and unit_id is null) or
    (user_id is null and unit_id is not null)
  )
);

create index if not exists training_assignments_course_idx
  on public.training_assignments(course_id);
create index if not exists training_assignments_user_idx
  on public.training_assignments(user_id) where user_id is not null;
create index if not exists training_assignments_unit_idx
  on public.training_assignments(unit_id) where unit_id is not null;
create index if not exists training_assignments_due_date_idx
  on public.training_assignments(due_date);

alter table public.training_assignments enable row level security;

drop policy if exists training_assignments_admin_all on public.training_assignments;
create policy training_assignments_admin_all
  on public.training_assignments for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists training_assignments_student_read on public.training_assignments;
create policy training_assignments_student_read
  on public.training_assignments for select to authenticated
  using (
    is_active and (
      user_id = auth.uid()
      or exists (
        select 1 from public.org_unit_memberships m
        where m.unit_id = training_assignments.unit_id
          and m.user_id = auth.uid()
      )
    )
  );

grant select, insert, update, delete on public.training_assignments to authenticated;

commit;
