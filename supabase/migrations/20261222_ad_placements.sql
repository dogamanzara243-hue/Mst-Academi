-- MSB Akademi: reklam gösterim alanlarını 8 konuma genişlet.
-- Mevcut top/middle/bottom kayıtları korunur.
do $migration$
declare
  constraint_row record;
begin
  for constraint_row in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'ads'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%position%'
  loop
    execute format('alter table public.ads drop constraint %I', constraint_row.conname);
  end loop;
end
$migration$;

alter table public.ads
  add constraint ads_position_allowed_values
  check (position in (
    'top','middle','bottom',
    'catalog_top','catalog_middle','course_detail',
    'lesson_content','resources_bottom'
  ));

notify pgrst, 'reload schema';
