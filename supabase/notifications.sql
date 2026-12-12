-- MSB-AKADEMI | Katılımcı bildirim sistemi
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  priority text not null default 'normal' check (priority in ('normal','important','urgent')),
  target_user_id uuid null references auth.users(id) on delete cascade,
  is_published boolean not null default true,
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.notification_reads (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (notification_id, user_id)
);
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
drop policy if exists "notifications_read_own" on public.notifications;
create policy "notifications_read_own" on public.notifications
for select to authenticated
using (is_published = true and (target_user_id is null or target_user_id = auth.uid()));
drop policy if exists "notifications_admin_all" on public.notifications;
create policy "notifications_admin_all" on public.notifications
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "notification_reads_own" on public.notification_reads;
create policy "notification_reads_own" on public.notification_reads
for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "notification_reads_insert_own" on public.notification_reads;
create policy "notification_reads_insert_own" on public.notification_reads
for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "notification_reads_update_own" on public.notification_reads;
create policy "notification_reads_update_own" on public.notification_reads
for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.notifications to authenticated;
grant select, insert, update on public.notification_reads to authenticated;
