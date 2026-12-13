-- MSB-AKADEMI: Yönetici kontrollü reklam alanları
-- Supabase SQL Editor üzerinde bir kez çalıştırın.
create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  image_url text,
  target_url text,
  position text not null default 'top' check (position in ('top','middle','bottom')),
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ads
  add column if not exists image_url text,
  add column if not exists target_url text,
  add column if not exists position text not null default 'top',
  add column if not exists is_active boolean not null default true,
  add column if not exists display_order integer not null default 0,
  add column if not exists updated_at timestamptz not null default now();

alter table public.ads enable row level security;
drop policy if exists "public_all_ads" on public.ads;
drop policy if exists "ads_public_read_active" on public.ads;
drop policy if exists "ads_admin_manage" on public.ads;

create policy "ads_public_read_active"
on public.ads for select to anon, authenticated
using (is_active = true);

create policy "ads_admin_manage"
on public.ads for all to authenticated
using (public.is_admin())
with check (public.is_admin());

revoke insert, update, delete on public.ads from anon;
grant select on public.ads to anon, authenticated;
grant insert, update, delete on public.ads to authenticated;

notify pgrst, 'reload schema';
