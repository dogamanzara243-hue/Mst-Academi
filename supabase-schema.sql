-- Msb-Academi: şema uyumluluk kontrolü / eksik tablo ve sütunlar
-- Not: Bu betik genel public RLS politikası açmaz. Mevcut geniş politikaları ayrıca denetleyin.
create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text default 'Genel',
  audience_type text default 'all',
  description text,
  cover_image_url text,
  daily_limit integer default 2,
  passing_score integer default 70,
  max_attempts integer default 3,
  validity_days integer default 1095,
  certificate_type text default 'Katılım Belgesi',
  cert_header text, cert_subheader text, cert_main_title text,
  cert_signer_name text, cert_signer_title text, cert_body_template text,
  created_at timestamptz default now()
);

alter table public.courses
  add column if not exists audience_type text default 'all',
  add column if not exists cover_image_url text,
  add column if not exists daily_limit integer default 2,
  add column if not exists passing_score integer default 70,
  add column if not exists max_attempts integer default 3,
  add column if not exists validity_days integer default 1095,
  add column if not exists certificate_type text default 'Katılım Belgesi',
  add column if not exists cert_header text,
  add column if not exists cert_subheader text,
  add column if not exists cert_main_title text,
  add column if not exists cert_signer_name text,
  add column if not exists cert_signer_title text,
  add column if not exists cert_body_template text;

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  order_no integer default 1,
  video_url text,
  content text not null default '',
  created_at timestamptz default now()
);
alter table public.lessons add column if not exists order_no integer default 1;
alter table public.lessons add column if not exists video_url text;
alter table public.lessons add column if not exists content text default '';

create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  question text not null,
  option_a text not null, option_b text not null,
  option_c text not null, option_d text not null,
  correct_option text not null,
  created_at timestamptz default now()
);

create table if not exists public.allowed_students (
  id uuid primary key default gen_random_uuid(),
  sicil_no text unique not null,
  full_name text not null,
  rank text,
  user_type text default 'civil',
  email text, phone text, bio text,
  created_at timestamptz default now()
);
alter table public.allowed_students
  add column if not exists rank text,
  add column if not exists user_type text default 'civil',
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists bio text;

create table if not exists public.user_progress (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  sicil_no text not null,
  full_name text not null,
  rank text, email text, phone text, bio text,
  completed_lessons jsonb default '[]'::jsonb,
  daily_date text, daily_count integer default 0,
  attempts_used integer default 0, best_score integer default 0,
  passed boolean default false,
  certificate_no text,
  issued_at timestamptz, expires_at timestamptz,
  is_valid boolean default true,
  updated_at timestamptz default now(),
  unique(course_id,sicil_no)
);

-- Mevcut eski user_progress tablosuna eksik alanları ekle
alter table public.user_progress
  add column if not exists rank text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists bio text,
  add column if not exists completed_lessons jsonb default '[]'::jsonb,
  add column if not exists daily_date text,
  add column if not exists daily_count integer default 0,
  add column if not exists attempts_used integer default 0,
  add column if not exists best_score integer default 0,
  add column if not exists passed boolean default false,
  add column if not exists certificate_no text,
  add column if not exists issued_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists is_valid boolean default true,
  add column if not exists updated_at timestamptz default now();

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  cert_number text not null unique,
  sicil_no text not null,
  full_name text not null,
  course_id uuid references public.courses(id) on delete set null,
  course_title text not null,
  start_date date not null,
  end_date date not null,
  issue_date date not null default current_date,
  validity_period text not null default '3 Yıl',
  signatory_name text not null default 'Msb-Academi Yönetimi',
  authority_title text not null default 'Eğitim Koordinatörlüğü',
  is_valid boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  sicil_no text, rank text, email text, phone text, bio text,
  topic text, message text not null,
  status text not null default 'Beklemede',
  created_at timestamptz default now()
);
alter table public.support_messages
  add column if not exists sicil_no text,
  add column if not exists rank text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists bio text;

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null, answer text not null,
  created_at timestamptz default now()
);

grant usage on schema public to anon, authenticated;
-- Tablo erişim izinleri RLS politikalarıyla birlikte ayrıca ve güvenli biçimde tanımlanmalıdır.
notify pgrst, 'reload schema';
