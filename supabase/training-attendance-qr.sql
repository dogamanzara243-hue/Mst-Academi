-- MSB-AKADEMI | Süreli QR yoklama oturumları
-- Ön koşul: training-calendar.sql ve training-attendance.sql çalıştırılmış olmalıdır.

create table if not exists public.training_attendance_qr_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.training_events(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists training_attendance_qr_event_idx
  on public.training_attendance_qr_sessions(event_id, created_at desc);

alter table public.training_attendance_qr_sessions enable row level security;

drop policy if exists "Admins manage QR attendance sessions" on public.training_attendance_qr_sessions;
create policy "Admins manage QR attendance sessions"
  on public.training_attendance_qr_sessions for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update, delete on public.training_attendance_qr_sessions to authenticated;

create or replace function public.check_in_training_with_qr(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_session public.training_attendance_qr_sessions%rowtype;
  v_event_title text;
  v_existing public.training_attendance%rowtype;
begin
  if v_user is null then
    raise exception 'Yoklama için giriş yapmalısınız.';
  end if;

  select * into v_session
  from public.training_attendance_qr_sessions
  where token = p_token and is_active = true and expires_at > now()
  limit 1;

  if not found then
    raise exception 'QR kodun süresi dolmuş veya kod geçersiz.';
  end if;

  select title into v_event_title
  from public.training_events
  where id = v_session.event_id and is_published = true;

  if not found then
    raise exception 'Eğitim planı bulunamadı veya yayımdan kaldırılmış.';
  end if;

  select * into v_existing
  from public.training_attendance
  where event_id = v_session.event_id and user_id = v_user;

  if found then
    if v_existing.status = 'present' then
      return jsonb_build_object('success', true, 'already_checked_in', true, 'event_title', v_event_title);
    end if;
    update public.training_attendance
      set status = 'present', marked_at = now(), marked_by = null
      where id = v_existing.id;
  else
    insert into public.training_attendance(event_id,user_id,status,marked_at)
    values(v_session.event_id,v_user,'present',now());
  end if;

  return jsonb_build_object('success', true, 'already_checked_in', false, 'event_title', v_event_title);
end;
$$;

revoke all on function public.check_in_training_with_qr(uuid) from public;
grant execute on function public.check_in_training_with_qr(uuid) to authenticated;
