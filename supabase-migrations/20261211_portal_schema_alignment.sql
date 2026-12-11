-- Required natural-key indexes for idempotency and atomic daily-limit enforcement.
-- If duplicate historical rows exist, resolve them before rerunning this migration.
-- identity_hash uses per-record bcrypt salt; do not add a unique index to this column.
create unique index if not exists lesson_completions_user_course_lesson_uidx on public.lesson_completions(user_id,course_id,lesson_id);
create unique index if not exists daily_course_usage_user_course_date_uidx on public.daily_course_usage(user_id,course_id,usage_date);

-- Permit participants to edit only their own profile; admin policy remains in force.
do $policy$
begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_update_own') then
  create policy profiles_update_own on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
 end if;
end $policy$;

-- SQL privileges complement (do not replace) the existing RLS policies.
grant select,insert,update,delete on public.courses,public.lessons,public.modules,public.quiz_questions,public.quiz_answer_keys,public.allowed_students to authenticated;
grant select,update on public.profiles to authenticated;
grant select on public.lesson_completions,public.daily_course_usage,public.quiz_attempts,public.certificates,public.enrollments to authenticated;
grant select,insert,update on public.support_messages to authenticated;

-- Msb-Academi additive migration; run in Supabase SQL Editor. No existing rows/tables are deleted.
create extension if not exists pgcrypto with schema extensions;

create or replace function public._msa_identity_hash(p_type text,p_number text)
returns text language sql volatile security definer set search_path=''
as $$ select extensions.crypt(upper(trim(coalesce(p_type,'')))||':'||upper(regexp_replace(coalesce(p_number,''),'\s','','g')),extensions.gen_salt('bf',12)); $$;

create or replace function public.admin_add_allowed_student(p_identity_type text,p_identity_number text,p_full_name text,p_user_type text,p_rank text default null,p_email text default null,p_phone text default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid; v_normalized text;
begin
 if not public.is_admin() then raise exception 'Yönetici yetkisi gerekli'; end if;
 v_normalized=upper(trim(coalesce(p_identity_type,'')))||':'||upper(regexp_replace(coalesce(p_identity_number,''),'\s','','g'));
 if length(regexp_replace(coalesce(p_identity_number,''),'\s','','g'))<5 then raise exception 'Kimlik numarası geçersiz'; end if;
 select id into v_id from public.allowed_students where identity_hash=extensions.crypt(v_normalized,identity_hash) limit 1;
 if v_id is null then
  insert into public.allowed_students(identity_type,identity_hash,identity_last4,full_name,user_type,rank,email,phone,is_active)
  values(upper(trim(p_identity_type)),public._msa_identity_hash(p_identity_type,p_identity_number),right(regexp_replace(p_identity_number,'\s','','g'),4),trim(p_full_name),p_user_type,nullif(trim(p_rank),''),nullif(trim(p_email),''),nullif(trim(p_phone),''),true)
  returning id into v_id;
 else
  update public.allowed_students set full_name=trim(p_full_name),user_type=p_user_type,rank=nullif(trim(p_rank),''),email=nullif(trim(p_email),''),phone=nullif(trim(p_phone),''),identity_type=upper(trim(p_identity_type)),identity_last4=right(regexp_replace(p_identity_number,'\s','','g'),4),is_active=true where id=v_id;
 end if;
 return v_id;
end $$;

create or replace function public.link_student_profile(p_identity_type text,p_identity_number text,p_full_name text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare a public.allowed_students%rowtype; p public.profiles%rowtype;
begin
 if auth.uid() is null then raise exception 'Öğrenci oturumu gerekli'; end if;
 select * into a from public.allowed_students where identity_hash=extensions.crypt(upper(trim(coalesce(p_identity_type,'')))||':'||upper(regexp_replace(coalesce(p_identity_number,''),'\s','','g')),identity_hash) and is_active=true limit 1;
 if not found then raise exception 'Kimlik bilgisi aktif izin listesinde bulunamadı'; end if;
 if p_full_name is not null and lower(trim(p_full_name))<>lower(trim(a.full_name)) then raise exception 'Ad Soyad izin listesindeki kayıtla eşleşmiyor'; end if;
 insert into public.profiles(id,user_type,identity_type,identity_hash,identity_last4,full_name,rank,email,phone,is_active)
 values(auth.uid(),a.user_type,a.identity_type,a.identity_hash,a.identity_last4,a.full_name,a.rank,coalesce(a.email,(select email from auth.users where id=auth.uid())),a.phone,true)
 on conflict(id) do update set user_type=excluded.user_type,identity_type=excluded.identity_type,identity_hash=excluded.identity_hash,identity_last4=excluded.identity_last4,full_name=excluded.full_name,rank=excluded.rank,email=excluded.email,phone=excluded.phone,is_active=true
 returning * into p;
 return jsonb_build_object('id',p.id,'full_name',p.full_name,'rank',p.rank,'user_type',p.user_type,'email',p.email,'phone',p.phone,'identity_type',p.identity_type,'identity_last4',p.identity_last4);
end $$;

create or replace function public.complete_course_lesson(p_course_id uuid,p_lesson_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare lim integer; u public.daily_course_usage%rowtype;
begin
 if auth.uid() is null then raise exception 'Oturum gerekli'; end if;
 if not public.can_access_course(p_course_id) then raise exception 'Bu eğitime erişim yok'; end if;
 if not exists(select 1 from public.lessons where id=p_lesson_id and course_id=p_course_id and is_published=true) then raise exception 'Ders bulunamadı veya yayında değil'; end if;
 if exists(select 1 from public.lesson_completions where user_id=auth.uid() and lesson_id=p_lesson_id) then return jsonb_build_object('completed',true,'already_completed',true); end if;
 select coalesce(daily_limit,2) into lim from public.courses where id=p_course_id;
 insert into public.daily_course_usage(user_id,course_id,usage_date,completed_count,updated_at) values(auth.uid(),p_course_id,current_date,0,now()) on conflict(user_id,course_id,usage_date) do nothing;
 select * into u from public.daily_course_usage where user_id=auth.uid() and course_id=p_course_id and usage_date=current_date for update;
 if u.completed_count>=lim then raise exception 'Günlük ders limitine ulaşıldı'; end if;
 insert into public.lesson_completions(user_id,course_id,lesson_id,completed_at,usage_date) values(auth.uid(),p_course_id,p_lesson_id,now(),current_date);
 update public.daily_course_usage set completed_count=completed_count+1,updated_at=now() where id=u.id returning * into u;
 return jsonb_build_object('completed',true,'already_completed',false,'completed_count',u.completed_count);
end $$;

create or replace function public.submit_course_quiz(p_course_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare total_q integer; correct_q integer; attempt_n integer; max_n integer; passing_n integer; score_n integer; passed_n boolean; attempt_id uuid;
begin
 if auth.uid() is null then raise exception 'Oturum gerekli'; end if;
 if not public.can_access_course(p_course_id) then raise exception 'Bu eğitime erişim yok'; end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text),hashtext(p_course_id::text));
 select count(*) into total_q from public.quiz_questions where course_id=p_course_id;
 if total_q=0 then raise exception 'Sınav sorusu bulunmuyor'; end if;
 if jsonb_typeof(p_answers)<>'object' or (select count(*) from jsonb_object_keys(p_answers))<>total_q then raise exception 'Tüm sorular yanıtlanmalıdır'; end if;
 select coalesce(max_attempts,3),coalesce(passing_score,70) into max_n,passing_n from public.courses where id=p_course_id;
 select coalesce(max(attempt_no),0)+1 into attempt_n from public.quiz_attempts where user_id=auth.uid() and course_id=p_course_id;
 if attempt_n>max_n then raise exception 'Sınav hakkı doldu'; end if;
 select count(*) into correct_q from public.quiz_questions q join public.quiz_answer_keys k on k.question_id=q.id where q.course_id=p_course_id and upper(p_answers->>q.id::text)=upper(k.correct_option);
 score_n=round(correct_q::numeric*100/total_q); passed_n=score_n>=passing_n;
 insert into public.quiz_attempts(user_id,course_id,score,passed,answers,attempt_no,completed_at) values(auth.uid(),p_course_id,score_n,passed_n,p_answers,attempt_n,now()) returning id into attempt_id;
 return jsonb_build_object('attempt_id',attempt_id,'score',score_n,'passed',passed_n,'attempt_no',attempt_n,'remaining',greatest(0,max_n-attempt_n));
end $$;

create or replace function public.issue_course_certificate(p_course_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare p public.profiles%rowtype; c public.courses%rowtype; required_n integer; done_n integer; cert_id uuid; cert_no text; finish_date date;
begin
 if auth.uid() is null then raise exception 'Oturum gerekli'; end if;
 if not public.can_access_course(p_course_id) then raise exception 'Bu eğitime erişim yok'; end if;
 select * into p from public.profiles where id=auth.uid() and is_active=true;
 if not found then raise exception 'Katılımcı profili bulunamadı'; end if;
 select * into c from public.courses where id=p_course_id;
 select count(*) into required_n from public.lessons where course_id=p_course_id and is_required=true and is_published=true;
 select count(*) into done_n from public.lesson_completions x join public.lessons l on l.id=x.lesson_id where x.user_id=auth.uid() and x.course_id=p_course_id and l.is_required=true and l.is_published=true;
 if done_n<required_n then raise exception 'Zorunlu derslerin tamamı bitirilmelidir'; end if;
 if not exists(select 1 from public.quiz_attempts where user_id=auth.uid() and course_id=p_course_id and passed=true) then raise exception 'Başarılı sınav kaydı bulunamadı'; end if;
 select id,certificate_no into cert_id,cert_no from public.certificates where user_id=auth.uid() and course_id=p_course_id and status='valid' limit 1;
 if cert_id is not null then return jsonb_build_object('id',cert_id,'certificate_no',cert_no,'status','valid'); end if;
 cert_no='MSA-'||to_char(current_date,'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 finish_date=current_date+coalesce(c.validity_days,1095);
 insert into public.certificates(certificate_no,user_id,course_id,course_title,full_name,identity_type,identity_last4,start_date,end_date,issue_date,validity_period,signatory_name,authority_title,status)
 values(cert_no,auth.uid(),p_course_id,c.title,p.full_name,p.identity_type,p.identity_last4,current_date,finish_date,current_date,coalesce(c.validity_days,1095)::text||' gün',coalesce(c.cert_signer_name,'Msb-Academi Yönetimi'),coalesce(c.cert_signer_title,'Eğitim Koordinatörlüğü'),'valid')
 returning id into cert_id;
 return jsonb_build_object('id',cert_id,'certificate_no',cert_no,'status','valid');
end $$;

create or replace function public.verify_course_certificate(p_certificate_no text)
returns jsonb language sql stable security definer set search_path=''
as $verify$
 select case when c.id is null then null else jsonb_build_object(
  'certificate_no',c.certificate_no,'full_name',c.full_name,'course_title',c.course_title,
  'issue_date',c.issue_date,'end_date',c.end_date,'status',c.status
 ) end
 from (select 1) x left join public.certificates c on c.certificate_no=trim(p_certificate_no)
 limit 1;
$verify$;
grant execute on function public.verify_course_certificate(text) to anon,authenticated;

grant execute on function public.admin_add_allowed_student(text,text,text,text,text,text,text) to authenticated;
grant execute on function public.link_student_profile(text,text,text) to authenticated;
grant execute on function public.complete_course_lesson(uuid,uuid) to authenticated;
grant execute on function public.submit_course_quiz(uuid,jsonb) to authenticated;
grant execute on function public.issue_course_certificate(uuid) to authenticated;


-- Security hardening: participants may edit contact/profile fields only.
-- Identity, role and activation fields are maintained by trusted server-side functions.
revoke update on table public.profiles from authenticated;
grant update (full_name, rank, email, phone, bio) on table public.profiles to authenticated;


-- Require the authenticated account email to match the allow-list entry.
create or replace function public.link_student_profile(p_identity_type text,p_identity_number text,p_full_name text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare a public.allowed_students%rowtype; p public.profiles%rowtype; v_auth_email text;
begin
 if auth.uid() is null then raise exception 'Öğrenci oturumu gerekli'; end if;
 v_auth_email=lower(trim(coalesce(auth.jwt()->>'email','')));
 select * into a from public.allowed_students
 where identity_hash=extensions.crypt(
   upper(trim(coalesce(p_identity_type,'')))||':'||
   upper(regexp_replace(coalesce(p_identity_number,''),'\s','','g')),
   identity_hash
 ) and is_active=true limit 1;
 if not found then raise exception 'Kimlik bilgisi aktif izin listesinde bulunamadı'; end if;
 if a.email is null or lower(trim(a.email))<>v_auth_email then
   raise exception 'Giriş yaptığın e-posta izin listesindeki e-posta ile eşleşmiyor';
 end if;
 if p_full_name is not null and lower(trim(p_full_name))<>lower(trim(a.full_name)) then
   raise exception 'Ad Soyad izin listesindeki kayıtla eşleşmiyor';
 end if;
 insert into public.profiles(id,user_type,identity_type,identity_hash,identity_last4,full_name,rank,email,phone,is_active)
 values(auth.uid(),a.user_type,a.identity_type,a.identity_hash,a.identity_last4,a.full_name,a.rank,a.email,a.phone,true)
 on conflict(id) do update set user_type=excluded.user_type,identity_type=excluded.identity_type,
 identity_hash=excluded.identity_hash,identity_last4=excluded.identity_last4,
 full_name=excluded.full_name,rank=excluded.rank,email=excluded.email,
 phone=excluded.phone,is_active=true
 returning * into p;
 return jsonb_build_object('id',p.id,'full_name',p.full_name,'rank',p.rank,
 'user_type',p.user_type,'email',p.email,'phone',p.phone,
 'identity_type',p.identity_type,'identity_last4',p.identity_last4);
end $$;
