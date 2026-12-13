-- MSB-AKADEMI | Taslak eğitim fiyatlandırma altyapısı
-- Mevcut courses, öğrenci erişimi, sınav ve belge akışlarına dokunmaz.
create table if not exists public.course_pricing_drafts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null unique references public.courses(id) on delete cascade,
  pricing_mode text not null default 'free'
    check (pricing_mode in ('free', 'paid_draft')),
  price_amount numeric(12,2),
  currency text not null default 'TRY'
    check (currency = 'TRY'),
  payment_enabled boolean not null default false
    check (payment_enabled = false),
  admin_note text,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_pricing_drafts_price_check check (
    (pricing_mode = 'free' and (price_amount is null or price_amount = 0))
    or
    (pricing_mode = 'paid_draft' and price_amount is not null and price_amount > 0)
  )
);

alter table public.course_pricing_drafts enable row level security;

drop policy if exists "course_pricing_drafts_admin_all" on public.course_pricing_drafts;
create policy "course_pricing_drafts_admin_all"
on public.course_pricing_drafts
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

comment on table public.course_pricing_drafts is
'Yalnızca yönetici tarafından görülen taslak fiyatlandırma kayıtlarıdır. Ödeme ve erişim kontrolünü etkinleştirmez.';
