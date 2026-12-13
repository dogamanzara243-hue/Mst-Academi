-- MSB-AKADEMI | Katılımcı ekranları için güvenli fiyat bilgisi okuma fonksiyonu
-- Yalnızca yayımlanmış eğitimlerin fiyat alanlarını döndürür.
-- admin_note, created_by, updated_by ve diğer yönetici alanları hiçbir şekilde açılmaz.
-- Ödeme alma ve eğitim erişim kuralları bu fonksiyonla değiştirilmez.

create or replace function public.get_public_course_pricing()
returns table (
  course_id uuid,
  pricing_mode text,
  price_amount numeric,
  currency text
)
language sql
stable
security definer
set search_path = public
set row_security = off
as $function$
  select
    pricing.course_id,
    pricing.pricing_mode,
    pricing.price_amount,
    pricing.currency
  from public.course_pricing_drafts as pricing
  inner join public.courses as course
    on course.id = pricing.course_id
  where course.is_published is true;
$function$;

revoke all on function public.get_public_course_pricing() from public;
grant execute on function public.get_public_course_pricing() to anon, authenticated;

comment on function public.get_public_course_pricing() is
'Katılımcı kataloğu için yalnızca yayımlanmış eğitimlerin güvenli fiyat alanlarını döndürür; yönetici notlarını ve ödeme/erişim yetkilerini açmaz.';
