-- P3 · Boi Ensina (FR-06): cursos, módulos, aulas com mídia privada, progresso, avaliações versionadas
-- corrigidas no servidor e certificados. Gabarito sem grant de leitura para usuários.

alter table public.content_audiences drop constraint content_audiences_content_type_check;
alter table public.content_audiences add constraint content_audiences_content_type_check
  check (content_type in ('banner', 'document', 'campaign', 'feed_post', 'course'));
drop policy content_audiences_all on public.content_audiences;
create policy content_audiences_all on public.content_audiences for all to authenticated
  using (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
  )
  with check (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
  );

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 140),
  description text check (description is null or length(description) <= 2000),
  track text check (track is null or length(track) <= 60),
  cover_path text,
  required boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  position int not null default 100,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger courses_updated before update on public.courses for each row execute function authz.set_updated_at();
create trigger courses_audit after insert or update or delete on public.courses for each row execute function authz.audit_row();

create table public.course_prerequisites (
  course_id uuid not null references public.courses(id) on delete cascade,
  requires_course_id uuid not null references public.courses(id) on delete cascade,
  primary key (course_id, requires_course_id),
  check (course_id <> requires_course_id)
);

create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 140),
  position int not null default 100
);
create index course_modules_course_idx on public.course_modules(course_id, position);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 140),
  content text check (content is null or length(content) <= 20000),
  video_provider text not null default 'storage' check (video_provider in ('storage', 'mux', 'cloudflare')),
  video_path text,
  captions_path text,
  duration_seconds int check (duration_seconds is null or duration_seconds >= 0),
  position int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (video_path is null or video_path like course_id::text || '/%'),
  check (captions_path is null or captions_path like course_id::text || '/%')
);
create index lessons_module_idx on public.lessons(module_id, position);
create trigger lessons_updated before update on public.lessons for each row execute function authz.set_updated_at();

create table public.lesson_materials (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 140),
  storage_path text not null unique check (storage_path not like '%..%'),
  file_name text not null,
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now(),
  check (storage_path like course_id::text || '/%')
);

create table public.lesson_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  seconds_watched int not null default 0 check (seconds_watched >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_course_idx on public.lesson_progress(course_id, user_id);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  version int not null,
  title text not null default 'Avaliação final',
  min_score int not null default 70 check (min_score between 1 and 100),
  max_attempts int not null default 3 check (max_attempts between 1 and 20),
  status text not null default 'published' check (status in ('published', 'retired')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (course_id, version)
);
create unique index assessments_one_published on public.assessments(course_id) where status = 'published';

create table public.assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  position int not null,
  prompt text not null check (length(trim(prompt)) between 3 and 1000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct_index int not null, -- sem grant de leitura para usuários
  unique (assessment_id, position),
  check (correct_index >= 0 and correct_index < jsonb_array_length(options))
);

create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  answers jsonb not null,
  score int not null check (score between 0 and 100),
  passed boolean not null,
  submitted_at timestamptz not null default now()
);
create index assessment_attempts_user_idx on public.assessment_attempts(user_id, assessment_id);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null unique,
  attempt_id uuid references public.assessment_attempts(id) on delete set null,
  score int,
  issued_at timestamptz not null default now(),
  unique (course_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Autorização
-- ---------------------------------------------------------------------------
create or replace function authz.course_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses c where c.id = p_id and c.status = 'published')
     and authz.audience_matches('course', p_id)
$$;
-- Pré-requisitos cumpridos (certificado em todos os cursos exigidos).
create or replace function authz.prerequisites_met(p_course uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.course_prerequisites pr
    where pr.course_id = p_course
      and not exists (select 1 from public.certificates c where c.course_id = pr.requires_course_id and c.user_id = p_user)
  )
$$;
-- Pode ver o progresso individual de outro usuário? (gestão de cursos ou titular da mesma franquia)
create or replace function authz.can_view_learning_of(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or authz.has_permission('courses.manage') or exists (
    select 1 from public.memberships m
    where m.user_id = p_user and m.status = 'active' and m.franchise_id is not null and authz.has_permission('team.manage', m.franchise_id)
  )
$$;
revoke all on function authz.course_visible(uuid), authz.prerequisites_met(uuid, uuid), authz.can_view_learning_of(uuid) from public;
grant execute on function authz.course_visible(uuid), authz.prerequisites_met(uuid, uuid), authz.can_view_learning_of(uuid) to authenticated;

alter table public.courses enable row level security;
alter table public.course_prerequisites enable row level security;
alter table public.course_modules enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_materials enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.certificates enable row level security;

create policy courses_select on public.courses for select to authenticated
  using ((select authz.has_permission('courses.manage')) or authz.course_visible(id));
create policy courses_insert on public.courses for insert to authenticated
  with check ((select authz.has_permission('courses.manage')) and status = 'draft');
create policy courses_update on public.courses for update to authenticated
  using ((select authz.has_permission('courses.manage'))) with check ((select authz.has_permission('courses.manage')));

create policy course_prereq_select on public.course_prerequisites for select to authenticated
  using ((select authz.has_permission('courses.manage')) or authz.course_visible(course_id));
create policy course_prereq_write on public.course_prerequisites for all to authenticated
  using ((select authz.has_permission('courses.manage'))) with check ((select authz.has_permission('courses.manage')));
create policy course_modules_select on public.course_modules for select to authenticated
  using ((select authz.has_permission('courses.manage')) or authz.course_visible(course_id));
create policy course_modules_write on public.course_modules for all to authenticated
  using ((select authz.has_permission('courses.manage'))) with check ((select authz.has_permission('courses.manage')));
create policy lessons_select on public.lessons for select to authenticated
  using ((select authz.has_permission('courses.manage')) or authz.course_visible(course_id));
create policy lessons_write on public.lessons for all to authenticated
  using ((select authz.has_permission('courses.manage'))) with check ((select authz.has_permission('courses.manage')));
create policy lesson_materials_select on public.lesson_materials for select to authenticated
  using ((select authz.has_permission('courses.manage')) or authz.course_visible(course_id));
create policy lesson_materials_write on public.lesson_materials for all to authenticated
  using ((select authz.has_permission('courses.manage'))) with check ((select authz.has_permission('courses.manage')));

create policy lesson_progress_select on public.lesson_progress for select to authenticated using (authz.can_view_learning_of(user_id));
create policy assessments_select on public.assessments for select to authenticated
  using ((select authz.has_permission('courses.manage')) or (status = 'published' and authz.course_visible(course_id)));
create policy assessment_questions_select on public.assessment_questions for select to authenticated using (
  (select authz.has_permission('courses.manage'))
  or exists (select 1 from public.assessments a where a.id = assessment_id and a.status = 'published' and authz.course_visible(a.course_id))
);
create policy assessment_attempts_select on public.assessment_attempts for select to authenticated using (authz.can_view_learning_of(user_id));
create policy certificates_select on public.certificates for select to authenticated using (authz.can_view_learning_of(user_id));

grant select on public.courses, public.course_prerequisites, public.course_modules, public.lessons, public.lesson_materials,
  public.lesson_progress, public.assessments, public.certificates to authenticated;
-- Gabarito (correct_index) e respostas brutas não são legíveis por usuários.
grant select (id, assessment_id, position, prompt, options) on public.assessment_questions to authenticated;
grant select (id, assessment_id, course_id, user_id, score, passed, submitted_at) on public.assessment_attempts to authenticated;
grant insert on public.courses to authenticated;
grant update (title, description, track, cover_path, required, position) on public.courses to authenticated;
grant insert, update, delete on public.course_prerequisites, public.course_modules, public.lessons, public.lesson_materials to authenticated;
grant all on public.courses, public.course_prerequisites, public.course_modules, public.lessons, public.lesson_materials, public.lesson_progress,
  public.assessments, public.assessment_questions, public.assessment_attempts, public.certificates to service_role;

-- ---------------------------------------------------------------------------
-- Operações
-- ---------------------------------------------------------------------------
create or replace function authz.issue_certificate(p_course uuid, p_user uuid, p_attempt uuid, p_score int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_title text;
begin
  insert into public.certificates(course_id, user_id, code, attempt_id, score)
  values (p_course, p_user, 'BD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), p_attempt, p_score)
  on conflict (course_id, user_id) do nothing
  returning id into v_id;
  if v_id is not null then
    select title into v_title from public.courses where id = p_course;
    perform authz.notify(p_user, 'certificate:' || v_id, 'Certificado emitido: ' || v_title, 'Parabéns! Seu certificado está disponível.', '/portal/ensina/' || p_course);
  end if;
  return v_id;
end $$;
revoke all on function authz.issue_certificate(uuid, uuid, uuid, int) from public, anon, authenticated;

create or replace function authz.all_lessons_completed(p_course uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lessons where course_id = p_course)
     and not exists (
       select 1 from public.lessons l
       where l.course_id = p_course
         and not exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.user_id = p_user and lp.completed_at is not null)
     )
$$;

-- Salva progresso do vídeo (monótono) e conclui a aula. Curso sem avaliação emite certificado na última aula.
create or replace function public.save_lesson_progress(p_lesson uuid, p_seconds int, p_completed boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_course uuid;
begin
  select course_id into v_course from public.lessons where id = p_lesson;
  if v_course is null or not authz.course_visible(v_course) then raise exception 'Aula indisponível' using errcode = '42501'; end if;
  if not authz.prerequisites_met(v_course, auth.uid()) then raise exception 'Conclua os cursos pré-requisito antes' using errcode = '42501'; end if;
  insert into public.lesson_progress(user_id, lesson_id, course_id, seconds_watched, completed_at)
  values (auth.uid(), p_lesson, v_course, greatest(coalesce(p_seconds, 0), 0), case when p_completed then now() end)
  on conflict (user_id, lesson_id) do update set
    seconds_watched = greatest(public.lesson_progress.seconds_watched, excluded.seconds_watched),
    completed_at = coalesce(public.lesson_progress.completed_at, excluded.completed_at),
    updated_at = now();
  if p_completed and not exists (select 1 from public.assessments where course_id = v_course and status = 'published')
     and authz.all_lessons_completed(v_course, auth.uid()) then
    perform authz.issue_certificate(v_course, auth.uid(), null, null);
  end if;
end $$;

-- Correção no servidor; respeita tentativas; exige todas as aulas concluídas; emite certificado se aprovado.
create or replace function public.submit_assessment(p_assessment uuid, p_answers int[])
returns table (score int, passed boolean, attempts_used int, max_attempts int, certificate_code text)
language plpgsql security definer set search_path = '' as $$
declare v public.assessments; v_total int; v_correct int; v_score int; v_used int; v_attempt uuid; v_cert text;
begin
  select * into v from public.assessments where id = p_assessment and status = 'published';
  if not found or not authz.course_visible(v.course_id) then raise exception 'Avaliação indisponível' using errcode = '42501'; end if;
  if not authz.prerequisites_met(v.course_id, auth.uid()) then raise exception 'Conclua os cursos pré-requisito antes' using errcode = '42501'; end if;
  if not authz.all_lessons_completed(v.course_id, auth.uid()) then raise exception 'Conclua todas as aulas antes da avaliação' using errcode = '22023'; end if;
  if exists (select 1 from public.certificates where course_id = v.course_id and user_id = auth.uid()) then
    raise exception 'Curso já concluído com certificado' using errcode = '22023';
  end if;
  select count(*)::int into v_used from public.assessment_attempts a where a.assessment_id = p_assessment and a.user_id = auth.uid();
  if v_used >= v.max_attempts then raise exception 'Limite de tentativas atingido' using errcode = '22023'; end if;
  select count(*)::int into v_total from public.assessment_questions where assessment_id = p_assessment;
  if p_answers is null or coalesce(array_length(p_answers, 1), 0) <> v_total then raise exception 'Responda todas as questões' using errcode = '22023'; end if;
  select count(*)::int into v_correct from public.assessment_questions q where q.assessment_id = p_assessment and p_answers[q.position] = q.correct_index;
  v_score := round(100.0 * v_correct / greatest(v_total, 1));
  insert into public.assessment_attempts(assessment_id, course_id, user_id, answers, score, passed)
  values (p_assessment, v.course_id, auth.uid(), to_jsonb(p_answers), v_score, v_score >= v.min_score) returning id into v_attempt;
  if v_score >= v.min_score then
    perform authz.issue_certificate(v.course_id, auth.uid(), v_attempt, v_score);
    select c.code into v_cert from public.certificates c where c.course_id = v.course_id and c.user_id = auth.uid();
  end if;
  return query select v_score, v_score >= v.min_score, v_used + 1, v.max_attempts, v_cert;
end $$;

-- Publica nova versão da avaliação (imutável): questões em JSON [{prompt, options[], correct}].
create or replace function public.save_assessment(p_course uuid, p_title text, p_min_score int, p_max_attempts int, p_questions jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_next int; q jsonb; i int := 0;
begin
  if not authz.has_permission('courses.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then raise exception 'Inclua ao menos uma questão' using errcode = '22023'; end if;
  select coalesce(max(version), 0) + 1 into v_next from public.assessments where course_id = p_course;
  update public.assessments set status = 'retired' where course_id = p_course and status = 'published';
  insert into public.assessments(course_id, version, title, min_score, max_attempts, created_by)
  values (p_course, v_next, coalesce(nullif(trim(p_title), ''), 'Avaliação final'), p_min_score, p_max_attempts, auth.uid()) returning id into v_id;
  for q in select * from jsonb_array_elements(p_questions) loop
    i := i + 1;
    insert into public.assessment_questions(assessment_id, position, prompt, options, correct_index)
    values (v_id, i, q ->> 'prompt', q -> 'options', (q ->> 'correct')::int);
  end loop;
  return v_id;
end $$;

-- Gabarito para a equipe de cursos.
create or replace function public.assessment_answer_key(p_assessment uuid)
returns table (q_position int, correct_index int) language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('courses.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query select q.position, q.correct_index from public.assessment_questions q where q.assessment_id = p_assessment order by q.position;
end $$;

create or replace function public.set_course_status(p_course uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_was text;
begin
  if not authz.has_permission('courses.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_status not in ('published', 'archived', 'draft') then raise exception 'Status inválido' using errcode = '22023'; end if;
  select status, title into v_was, v_title from public.courses where id = p_course for update;
  if p_status = 'published' then
    if not exists (select 1 from public.lessons where course_id = p_course) then raise exception 'Adicione ao menos uma aula' using errcode = '22023'; end if;
    if not exists (select 1 from public.content_audiences where content_type = 'course' and content_id = p_course) then raise exception 'Defina a audiência' using errcode = '22023'; end if;
  end if;
  update public.courses set status = p_status, published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end where id = p_course;
  if p_status = 'published' and v_was <> 'published' then
    perform authz.notify_audience('course', p_course, 'course:' || p_course, 'Novo curso no Boi Ensina: ' || v_title, 'Disponível para você no Boi Ensina.', '/portal/ensina/' || p_course);
  end if;
end $$;

-- Relatório: progresso por usuário (equipe de cursos: todos da audiência; titular: a própria franquia).
create or replace function public.course_progress_report(p_course uuid)
returns table (user_id uuid, full_name text, franchise_name text, lessons_done int, lessons_total int, best_score int, attempts int, certificate_code text, certified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with people as (
    select distinct m.user_id, f.name as franchise_name
    from public.memberships m join public.franchises f on f.id = m.franchise_id
    where m.status = 'active' and m.user_id in (select authz.audience_user_ids('course', p_course))
      and (authz.has_permission('courses.manage') or authz.has_permission('team.manage', m.franchise_id))
  )
  select p.user_id, pr.full_name, p.franchise_name,
    (select count(*)::int from public.lesson_progress lp where lp.course_id = p_course and lp.user_id = p.user_id and lp.completed_at is not null),
    (select count(*)::int from public.lessons l where l.course_id = p_course),
    (select max(a.score) from public.assessment_attempts a where a.course_id = p_course and a.user_id = p.user_id),
    (select count(*)::int from public.assessment_attempts a where a.course_id = p_course and a.user_id = p.user_id),
    c.code, c.issued_at
  from people p join public.profiles pr on pr.id = p.user_id
  left join public.certificates c on c.course_id = p_course and c.user_id = p.user_id
  order by p.franchise_name, pr.full_name
$$;

-- Verificação de certificado por código (somente autenticados; dados mínimos).
create or replace function public.verify_certificate(p_code text)
returns table (holder text, course text, issued_at timestamptz, score int)
language sql stable security definer set search_path = '' as $$
  select pr.full_name, co.title, c.issued_at, c.score
  from public.certificates c join public.profiles pr on pr.id = c.user_id join public.courses co on co.id = c.course_id
  where c.code = upper(trim(p_code)) and auth.uid() is not null
$$;

revoke all on function public.save_lesson_progress(uuid, int, boolean), public.submit_assessment(uuid, int[]), public.save_assessment(uuid, text, int, int, jsonb),
  public.assessment_answer_key(uuid), public.set_course_status(uuid, text), public.course_progress_report(uuid), public.verify_certificate(text) from public, anon, service_role;
grant execute on function public.save_lesson_progress(uuid, int, boolean), public.submit_assessment(uuid, int[]), public.save_assessment(uuid, text, int, int, jsonb),
  public.assessment_answer_key(uuid), public.set_course_status(uuid, text), public.course_progress_report(uuid), public.verify_certificate(text) to authenticated;
revoke all on function authz.all_lessons_completed(uuid, uuid) from public, anon, authenticated;

-- Conversão segura de texto em uuid (nula se inválido) para políticas de Storage.
create or replace function authz.try_uuid(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;
grant execute on function authz.try_uuid(text) to authenticated;

-- Política de anexos de chamados (P2) passa a usar a conversão segura.
drop policy tickets_objects_insert on storage.objects;
create policy tickets_objects_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'tickets' and (
    authz.is_ticket_requester(authz.try_uuid(split_part(name, '/', 1))) or authz.can_handle_ticket(authz.try_uuid(split_part(name, '/', 1)))
  )
);

-- Storage privado: {course_id}/{uuid}/{arquivo} (vídeos, legendas, materiais e capas)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-media', 'lesson-media', false, 524288000, array['video/mp4', 'video/webm', 'text/vtt', 'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

create policy lesson_media_read on storage.objects for select to authenticated using (
  bucket_id = 'lesson-media' and (
    authz.has_permission('courses.manage')
    or authz.course_visible(authz.try_uuid(split_part(name, '/', 1)))
  )
);
create policy lesson_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'lesson-media' and authz.has_permission('courses.manage'));
create policy lesson_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'lesson-media' and authz.has_permission('courses.manage'));
