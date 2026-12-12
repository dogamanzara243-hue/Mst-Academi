-- Msb-Academi: sınav soru şeması uyumluluk geçişi
-- Supabase SQL Editor'da bir kez çalıştırın.
-- Bu geçiş mevcut soru kayıtlarını silmez; eski question/correct_option
-- sütunlarından yeni alanlara aktarım yapar.

begin;

alter table public.quiz_questions
  add column if not exists question_text text,
  add column if not exists order_no integer;

-- Eski şemadaki soru metnini yeni uygulama alanına taşı.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'quiz_questions'
      and column_name = 'question'
  ) then
    execute $sql$
      update public.quiz_questions
      set question_text = coalesce(nullif(btrim(question_text), ''), question)
      where question_text is null or btrim(question_text) = ''
    $sql$;
    execute 'alter table public.quiz_questions alter column question drop not null';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'quiz_questions'
      and column_name = 'correct_option'
  ) then
    execute 'alter table public.quiz_questions alter column correct_option drop not null';
  end if;
end $$;

-- Var olan kayıtların sırasını koruyarak sıra numarası oluştur.
with ranked as (
  select id,
         row_number() over (
           partition by course_id
           order by created_at nulls first, id
         )::integer as seq
  from public.quiz_questions
  where order_no is null
)
update public.quiz_questions q
set order_no = ranked.seq
from ranked
where q.id = ranked.id;

update public.quiz_questions
set order_no = 1
where order_no is null;

alter table public.quiz_questions
  alter column question_text set not null,
  alter column order_no set default 1,
  alter column order_no set not null;

-- Doğru cevaplar ayrı tabloda tutulur.
create table if not exists public.quiz_answer_keys (
  question_id uuid primary key
    references public.quiz_questions(id) on delete cascade,
  correct_option text not null
    check (upper(correct_option) in ('A','B','C','D')),
  created_at timestamptz not null default now()
);

-- Eski tabloda bulunan cevap anahtarlarını yeni tabloya bir kez aktar.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'quiz_questions'
      and column_name = 'correct_option'
  ) then
    execute $sql$
      insert into public.quiz_answer_keys (question_id, correct_option)
      select id, upper(correct_option)
      from public.quiz_questions
      where upper(correct_option) in ('A','B','C','D')
      on conflict (question_id) do nothing
    $sql$;
  end if;
end $$;

alter table public.quiz_answer_keys enable row level security;
grant select, insert, update, delete on public.quiz_answer_keys to authenticated;

drop policy if exists "Admins manage quiz answer keys" on public.quiz_answer_keys;
create policy "Admins manage quiz answer keys"
on public.quiz_answer_keys
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

notify pgrst, 'reload schema';
commit;
