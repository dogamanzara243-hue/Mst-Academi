-- MSB Akademi reklam altyapısı: mevcut özel reklam kayıtlarını koruyarak AdSense alanları ekler.
alter table if exists public.ads
  add column if not exists ad_type text not null default 'custom',
  add column if not exists adsense_client text,
  add column if not exists adsense_slot text;

-- Eski kayıtlar varsayılan olarak özel reklam türünde kalır.
update public.ads set ad_type = 'custom' where ad_type is null;
notify pgrst, 'reload schema';
