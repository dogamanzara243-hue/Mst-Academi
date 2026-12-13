-- MSB-AKADEMI: Günlük ders kotası için ek hak talebi ve yönetici onayı
-- Supabase SQL Editor üzerinde bir kez çalıştırın.

create table if not exists public.course_quota_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  request_date date not null default current_date,
  requested_extra integer not null check (requested_extra between 1 and 20),
  reason text not null check (char_length(trim(reason)) between 5 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists course_quota_one_pending_request
on public.course_quota_requests(user_id, course_id, request_date)
where status = 'pending';

create table if not exists public.course_quota_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  grant_date date not null,
  extra_lessons integer not null check (extra_lessons between 1 and 20),
  request_id uuid not null unique references public.course_quota_requests(id) on delete cascade,
  granted_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create or replace function public.can_request_course_quota(p_course_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  lim integer;
  used_count integer;
  extra_count integer := 0;
begin
  if auth.uid() is null or not public.can_access_course(p_course_id) then
    return false;
  end if;
  select coalesce(daily_limit,2) into lim
  from public.courses
  where id = p_course_id and is_published = true;
  if not found then return false; end if;
  select coalesce(sum(extra_lessons),0)::integer into extra_count
  from public.course_quota_grants
  where user_id = auth.uid()
    and course_id = p_course_id
    and grant_date = current_date;
  select coalesce(completed_count,0) into used_count
  from public.daily_course_usage
  where user_id = auth.uid()
    and course_id = p_course_id
    and usage_date = current_date;
  return coalesce(used_count,0) >= (lim + coalesce(extra_count,0));
end
$function$;

revoke all on function public.can_request_course_quota(uuid) from public;
grant execute on function public.can_request_course_quota(uuid) to authenticated;

alter table public.course_quota_requests enable row level security;
alter table public.course_quota_grants enable row level security;

drop policy if exists "quota_requests_read_own_or_admin" on public.course_quota_requests;
create policy "quota_requests_read_own_or_admin"
on public.course_quota_requests for select to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "quota_requests_insert_own" on public.course_quota_requests;
create policy "quota_requests_insert_own"
on public.course_quota_requests for insert to authenticated
with check (
  user_id = auth.uid()
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and request_date = current_date
  and public.can_access_course(course_id)
  and public.can_request_course_quota(course_id)
);

drop policy if exists "quota_requests_admin_update" on public.course_quota_requests;
create policy "quota_requests_admin_update"
on public.course_quota_requests for update to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "quota_grants_read_own_or_admin" on public.course_quota_grants;
create policy "quota_grants_read_own_or_admin"
on public.course_quota_grants for select to authenticated
using (user_id = auth.uid() or public.is_admin());

revoke all on public.course_quota_requests from anon;
revoke all on public.course_quota_grants from anon;
grant select, insert on public.course_quota_requests to authenticated;
grant update on public.course_quota_requests to authenticated;
grant select on public.course_quota_grants to authenticated;

create or replace function public.admin_review_course_quota_request(
  p_request_id uuid,
  p_decision text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  req public.course_quota_requests%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Yönetici yetkisi gerekli';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Geçersiz karar';
  end if;

  select * into req
  from public.course_quota_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'Talep bulunamadı'; end if;
  if req.status <> 'pending' then raise exception 'Bu talep daha önce değerlendirilmiş'; end if;

  update public.course_quota_requests
  set status = p_decision,
      admin_note = nullif(left(trim(coalesce(p_admin_note,'')),1000),''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_request_id;

  if p_decision = 'approved' then
    insert into public.course_quota_grants(
      user_id, course_id, grant_date, extra_lessons, request_id, granted_by
    ) values (
      req.user_id, req.course_id, req.request_date, req.requested_extra, req.id, auth.uid()
    );
  end if;

  return jsonb_build_object('success', true, 'status', p_decision);
end
$function$;

revoke all on function public.admin_review_course_quota_request(uuid,text,text) from public;
grant execute on function public.admin_review_course_quota_request(uuid,text,text) to authenticated;

-- Mevcut kontrol akışı korunur; yalnızca onaylı ek hak günlük limite eklenir.
create or replace function public.complete_course_lesson(p_course_id uuid, p_lesson_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  lim integer;
  extra_lim integer := 0;
  u public.daily_course_usage%rowtype;
begin
  if auth.uid() is null then raise exception 'Oturum gerekli'; end if;
  if not public.can_access_course(p_course_id) then raise exception 'Bu eğitime erişim yok'; end if;
  if not exists(
    select 1 from public.lessons
    where id = p_lesson_id and course_id = p_course_id and is_published = true
  ) then raise exception 'Ders bulunamadı veya yayında değil'; end if;

  if exists(
    select 1 from public.lesson_completions
    where user_id = auth.uid() and lesson_id = p_lesson_id
  ) then
    return jsonb_build_object('completed',true,'already_completed',true);
  end if;

  select coalesce(daily_limit,2) into lim
  from public.courses where id = p_course_id;

  select coalesce(sum(extra_lessons),0)::integer into extra_lim
  from public.course_quota_grants
  where user_id = auth.uid()
    and course_id = p_course_id
    and grant_date = current_date;

  lim := coalesce(lim,2) + coalesce(extra_lim,0);

  insert into public.daily_course_usage(user_id,course_id,usage_date,completed_count,updated_at)
  values(auth.uid(),p_course_id,current_date,0,now())
  on conflict(user_id,course_id,usage_date) do nothing;

  select * into u from public.daily_course_usage
  where user_id=auth.uid() and course_id=p_course_id and usage_date=current_date
  for update;

  if u.completed_count >= lim then raise exception 'Günlük ders limitine ulaşıldı'; end if;

  insert into public.lesson_completions(user_id,course_id,lesson_id,completed_at,usage_date)
  values(auth.uid(),p_course_id,p_lesson_id,now(),current_date);

  update public.daily_course_usage
  set completed_count=completed_count+1,updated_at=now()
  where id=u.id returning * into u;

  return jsonb_build_object(
    'completed',true,
    'already_completed',false,
    'completed_count',u.completed_count,
    'daily_limit',lim
  );
end
$function$;

revoke all on function public.complete_course_lesson(uuid,uuid) from public;
grant execute on function public.complete_course_lesson(uuid,uuid) to authenticated;

notify pgrst, 'reload schema';
