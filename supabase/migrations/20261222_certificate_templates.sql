-- MSB-AKADEMI | Eğitim bazlı sertifika şablonu seçimi
-- Güvenli ve geriye uyumlu: mevcut eğitim ve belge kayıtlarını değiştirmez.
alter table public.courses
  add column if not exists certificate_template text not null default 'classic';

alter table public.courses
  drop constraint if exists courses_certificate_template_check;

alter table public.courses
  add constraint courses_certificate_template_check
  check (certificate_template in ('classic', 'modern', 'corporate'));

comment on column public.courses.certificate_template is
'Belge PDF tasarım anahtarı: classic, modern veya corporate. Eski eğitimler classic şablonunu kullanır.';

notify pgrst, 'reload schema';
