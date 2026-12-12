-- MSB-AKADEMI | 1. AŞAMA: BİRLİK / BİRİM YÖNETİMİ
-- Mevcut profiles tablosuna dokunmaz; personel-birim ilişkisini ayrı tabloda tutar.
begin;

create table if not exists public.org_units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit_type text not null default 'Birim',
  parent_id uuid null references public.org_units(id) on delete set null,
  description text null,
  is_active boolean not null default true,
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint org_units_name_not_blank check (length(trim(name)) > 0),
  constraint org_units_parent_not_self check (parent_id is null or parent_id <> id)
);

create unique index if not exists org_units_name_parent_uidx
  on public.org_units (lower(name), coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table if not exists public.org_unit_memberships (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.org_units(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid null references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  note text null,
  constraint org_unit_memberships_user_unique unique (user_id)
);

create index if not exists org_unit_memberships_unit_idx
  on public.org_unit_memberships(unit_id);

create index if not exists org_unit_memberships_user_idx
  on public.org_unit_memberships(user_id);

alter table public.org_units enable row level security;
alter table public.org_unit_memberships enable row level security;

drop policy if exists org_units_admin_all on public.org_units;
create policy org_units_admin_all
  on public.org_units for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists org_units_member_read on public.org_units;
create policy org_units_member_read
  on public.org_units for select to authenticated
  using (
    exists (
      select 1 from public.org_unit_memberships m
      where m.unit_id = org_units.id and m.user_id = auth.uid()
    )
  );

drop policy if exists org_unit_memberships_admin_all on public.org_unit_memberships;
create policy org_unit_memberships_admin_all
  on public.org_unit_memberships for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists org_unit_memberships_self_read on public.org_unit_memberships;
create policy org_unit_memberships_self_read
  on public.org_unit_memberships for select to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.org_units to authenticated;
grant select, insert, update, delete on public.org_unit_memberships to authenticated;

commit;
