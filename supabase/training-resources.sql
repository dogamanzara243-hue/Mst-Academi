-- MSB-AKADEMİ | Doküman ve Kaynak Merkezi
-- Supabase SQL Editor'de bir kez çalıştırın.
create table if not exists public.training_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  category text not null check (char_length(category) between 1 and 80),
  description text,
  resource_url text not null,
  course_id uuid references public.courses(id) on delete set null,
  is_published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_resources_url_scheme check (resource_url ~* '^https?://')
);

create index if not exists training_resources_published_created_idx
  on public.training_resources (is_published, created_at desc);
create index if not exists training_resources_course_idx
  on public.training_resources (course_id);

alter table public.training_resources enable row level security;

drop policy if exists "Published resources are readable" on public.training_resources;
create policy "Published resources are readable"
  on public.training_resources for select
  to anon, authenticated
  using (is_published = true);

drop policy if exists "Admins manage resources" on public.training_resources;
create policy "Admins manage resources"
  on public.training_resources for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.training_resources to anon, authenticated;
grant insert, update, delete on public.training_resources to authenticated;
