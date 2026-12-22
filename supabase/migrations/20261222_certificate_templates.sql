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

-- Düzenlenen kurs şablonundan bağımsız olarak her verilen belge kendi tasarımını saklar.
alter table public.certificates
  add column if not exists certificate_template text not null default 'classic';

alter table public.certificates
  drop constraint if exists certificates_certificate_template_check;

alter table public.certificates
  add constraint certificates_certificate_template_check
  check (certificate_template in ('classic', 'modern', 'corporate'));

create or replace function public.snapshot_certificate_template()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  if new.course_id is not null then
    select coalesce(c.certificate_template, 'classic')
      into new.certificate_template
      from public.courses c
     where c.id = new.course_id;
    new.certificate_template := coalesce(new.certificate_template, 'classic');
  end if;
  return new;
end;
$function$;

drop trigger if exists certificates_snapshot_template on public.certificates;
create trigger certificates_snapshot_template
before insert on public.certificates
for each row execute function public.snapshot_certificate_template();

comment on column public.certificates.certificate_template is
'Belge oluşturulduğu anda eğitimden kopyalanan tasarım. Sonradan eğitim şablonu değişse bile belge görünümü korunur.';

notify pgrst, 'reload schema';
