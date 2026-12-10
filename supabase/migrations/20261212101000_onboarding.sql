-- P3 · Onboarding (FR-10): modelos versionados, atribuição à franquia, etapas com prazos, evidências validadas
-- e integração derivada com leituras de documentos e certificados (sem duplicar registros). Sem gamificação.

insert into public.permissions(key, description) values ('onboarding.manage', 'Administrar jornadas de onboarding') on conflict do nothing;
insert into public.role_permissions(role_id, permission_key)
select id, 'onboarding.manage' from public.roles where key in ('superadmin', 'gestor') on conflict do nothing;

create table public.onboarding_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  description text check (description is null or length(description) <= 1000),
  archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.onboarding_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.onboarding_templates(id) on delete cascade,
  version int not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (template_id, version)
);
create table public.onboarding_steps (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.onboarding_template_versions(id) on delete cascade,
  phase text not null check (length(trim(phase)) between 2 and 80),
  title text not null check (length(trim(title)) between 2 and 160),
  description text check (description is null or length(description) <= 1000),
  position int not null,
  required boolean not null default true,
  due_days int check (due_days is null or due_days between 0 and 730),
  link_type text not null default 'none' check (link_type in ('none', 'document', 'course')),
  link_id uuid,
  needs_evidence boolean not null default false,
  unique (version_id, position),
  check ((link_type = 'none' and link_id is null) or (link_type <> 'none' and link_id is not null)),
  check (not (needs_evidence and link_type <> 'none'))
);
create table public.onboarding_assignments (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  template_version_id uuid not null references public.onboarding_template_versions(id),
  owner_id uuid references public.profiles(id) on delete set null, -- responsável na franqueadora
  start_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  assigned_by uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index onboarding_one_active on public.onboarding_assignments(franchise_id) where status = 'active';
create trigger onboarding_assignments_audit after insert or update or delete on public.onboarding_assignments for each row execute function authz.audit_row();

create table public.onboarding_progress (
  assignment_id uuid not null references public.onboarding_assignments(id) on delete cascade,
  step_id uuid not null references public.onboarding_steps(id) on delete cascade,
  status text not null check (status in ('done', 'submitted', 'rejected')),
  evidence_path text,
  evidence_name text,
  note text check (note is null or length(note) <= 1000),
  completed_by uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  validated_by uuid references public.profiles(id) on delete set null,
  validated_at timestamptz,
  review_note text check (review_note is null or length(review_note) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (assignment_id, step_id),
  check (evidence_path is null or evidence_path like assignment_id::text || '/%')
);
create trigger onboarding_progress_audit after insert or update or delete on public.onboarding_progress for each row execute function authz.audit_row();

-- ---------------------------------------------------------------------------
-- Autorização
-- ---------------------------------------------------------------------------
create or replace function authz.can_view_assignment(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_permission('onboarding.manage')
      or exists (select 1 from public.onboarding_assignments a where a.id = p_assignment and a.franchise_id in (select authz.my_franchise_ids()))
$$;
create or replace function authz.can_act_on_assignment(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.onboarding_assignments a where a.id = p_assignment and a.status = 'active'
                 and authz.has_permission('team.manage', a.franchise_id))
$$;
revoke all on function authz.can_view_assignment(uuid), authz.can_act_on_assignment(uuid) from public;
grant execute on function authz.can_view_assignment(uuid), authz.can_act_on_assignment(uuid) to authenticated;

alter table public.onboarding_templates enable row level security;
alter table public.onboarding_template_versions enable row level security;
alter table public.onboarding_steps enable row level security;
alter table public.onboarding_assignments enable row level security;
alter table public.onboarding_progress enable row level security;

create policy onb_templates_select on public.onboarding_templates for select to authenticated using ((select authz.has_permission('onboarding.manage')));
create policy onb_templates_write on public.onboarding_templates for all to authenticated
  using ((select authz.has_permission('onboarding.manage'))) with check ((select authz.has_permission('onboarding.manage')));
create policy onb_versions_select on public.onboarding_template_versions for select to authenticated using (
  (select authz.has_permission('onboarding.manage'))
  or exists (select 1 from public.onboarding_assignments a where a.template_version_id = id and a.franchise_id in (select authz.my_franchise_ids()))
);
create policy onb_steps_select on public.onboarding_steps for select to authenticated using (
  (select authz.has_permission('onboarding.manage'))
  or exists (select 1 from public.onboarding_assignments a where a.template_version_id = version_id and a.franchise_id in (select authz.my_franchise_ids()))
);
create policy onb_assignments_select on public.onboarding_assignments for select to authenticated using (authz.can_view_assignment(id));
create policy onb_progress_select on public.onboarding_progress for select to authenticated using (authz.can_view_assignment(assignment_id));

grant select on public.onboarding_templates, public.onboarding_template_versions, public.onboarding_steps, public.onboarding_assignments, public.onboarding_progress to authenticated;
grant insert, update on public.onboarding_templates to authenticated;
grant all on public.onboarding_templates, public.onboarding_template_versions, public.onboarding_steps, public.onboarding_assignments, public.onboarding_progress to service_role;

-- ---------------------------------------------------------------------------
-- Status efetivo das etapas (derivado para documento/curso; armazenado para manual/evidência)
-- ---------------------------------------------------------------------------
create or replace function authz.step_effective_status(p_assignment uuid, p_step uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare s public.onboarding_steps; a public.onboarding_assignments; p public.onboarding_progress;
begin
  select * into s from public.onboarding_steps where id = p_step;
  select * into a from public.onboarding_assignments where id = p_assignment;
  if s.link_type = 'document' then
    return case when exists (
      select 1 from public.documents d join public.document_reads r on r.document_version_id = d.current_version_id
      join public.memberships m on m.user_id = r.user_id and m.franchise_id = a.franchise_id and m.status = 'active'
      join public.roles ro on ro.id = m.role_id and ro.key = 'titular'
      where d.id = s.link_id and d.status = 'published') then 'done' else 'pending' end;
  elsif s.link_type = 'course' then
    return case when exists (
      select 1 from public.certificates c join public.memberships m on m.user_id = c.user_id and m.franchise_id = a.franchise_id and m.status = 'active'
      join public.roles ro on ro.id = m.role_id and ro.key = 'titular'
      where c.course_id = s.link_id) then 'done' else 'pending' end;
  end if;
  select * into p from public.onboarding_progress where assignment_id = p_assignment and step_id = p_step;
  return coalesce(p.status, 'pending');
end $$;
revoke all on function authz.step_effective_status(uuid, uuid) from public, anon, authenticated;

-- Jornada com status efetivo por etapa (para o portal e o painel).
create or replace function public.onboarding_overview(p_assignment uuid)
returns table (step_id uuid, phase text, title text, description text, step_position int, required boolean, due_date date, link_type text, link_id uuid,
               needs_evidence boolean, status text, evidence_name text, note text, review_note text, completed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.can_view_assignment(p_assignment) then raise exception 'Sem acesso à jornada' using errcode = '42501'; end if;
  return query
    select s.id, s.phase, s.title, s.description, s.position, s.required,
           case when s.due_days is null then null else a.start_date + s.due_days end,
           s.link_type, s.link_id, s.needs_evidence, authz.step_effective_status(a.id, s.id),
           p.evidence_name, p.note, p.review_note, p.completed_at
    from public.onboarding_assignments a
    join public.onboarding_steps s on s.version_id = a.template_version_id
    left join public.onboarding_progress p on p.assignment_id = a.id and p.step_id = s.id
    where a.id = p_assignment order by s.position;
end $$;

-- Conclui a jornada quando todas as obrigatórias estão concluídas (idempotente).
create or replace function authz.refresh_assignment(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.onboarding_assignments; v_pending int;
begin
  select * into a from public.onboarding_assignments where id = p_assignment;
  if a.status <> 'active' then return; end if;
  select count(*) into v_pending from public.onboarding_steps s
  where s.version_id = a.template_version_id and s.required and authz.step_effective_status(a.id, s.id) <> 'done';
  if v_pending = 0 then
    update public.onboarding_assignments set status = 'completed', completed_at = now() where id = p_assignment;
    insert into public.notifications(user_id, event_key, title, body, deep_link)
    select m.user_id, 'onboarding-done:' || p_assignment, 'Jornada de onboarding concluída', 'Todas as etapas obrigatórias foram concluídas.', '/portal/jornada'
    from public.memberships m where m.franchise_id = a.franchise_id and m.status = 'active'
    on conflict (user_id, event_key) do nothing;
    if a.owner_id is not null then perform authz.notify(a.owner_id, 'onboarding-done-owner:' || p_assignment, 'Franquia concluiu o onboarding', null, '/admin/onboarding/jornadas/' || p_assignment); end if;
  end if;
end $$;
revoke all on function authz.refresh_assignment(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Operações do franqueado (titular)
-- ---------------------------------------------------------------------------
create or replace function public.complete_onboarding_step(p_assignment uuid, p_step uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.onboarding_steps;
begin
  if not authz.can_act_on_assignment(p_assignment) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select st.* into s from public.onboarding_steps st join public.onboarding_assignments a on a.template_version_id = st.version_id where st.id = p_step and a.id = p_assignment;
  if not found then raise exception 'Etapa não pertence à jornada' using errcode = '22023'; end if;
  if s.link_type <> 'none' then raise exception 'Etapa concluída automaticamente pela leitura ou pelo curso' using errcode = '22023'; end if;
  if s.needs_evidence then raise exception 'Etapa exige evidência validada pela franqueadora' using errcode = '22023'; end if;
  insert into public.onboarding_progress(assignment_id, step_id, status, note, completed_by, completed_at)
  values (p_assignment, p_step, 'done', nullif(trim(coalesce(p_note, '')), ''), auth.uid(), now())
  on conflict (assignment_id, step_id) do update set status = 'done', note = excluded.note, completed_by = auth.uid(), completed_at = now(), updated_at = now();
  perform authz.refresh_assignment(p_assignment);
end $$;

create or replace function public.submit_onboarding_evidence(p_assignment uuid, p_step uuid, p_path text, p_file_name text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.onboarding_steps; a public.onboarding_assignments;
begin
  if not authz.can_act_on_assignment(p_assignment) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into a from public.onboarding_assignments where id = p_assignment;
  select * into s from public.onboarding_steps where id = p_step and version_id = a.template_version_id;
  if not found or not s.needs_evidence then raise exception 'Etapa não aceita evidência' using errcode = '22023'; end if;
  if p_path is null or p_path not like p_assignment::text || '/' || p_step::text || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'onboarding' and o.name = p_path) then
    raise exception 'Arquivo de evidência inválido' using errcode = '22023';
  end if;
  if exists (select 1 from public.onboarding_progress where assignment_id = p_assignment and step_id = p_step and status = 'done') then
    raise exception 'Etapa já validada' using errcode = '22023';
  end if;
  insert into public.onboarding_progress(assignment_id, step_id, status, evidence_path, evidence_name, note, completed_by, completed_at)
  values (p_assignment, p_step, 'submitted', p_path, left(p_file_name, 200), nullif(trim(coalesce(p_note, '')), ''), auth.uid(), now())
  on conflict (assignment_id, step_id) do update set status = 'submitted', evidence_path = excluded.evidence_path, evidence_name = excluded.evidence_name,
    note = excluded.note, completed_by = auth.uid(), completed_at = now(), review_note = null, validated_by = null, validated_at = null, updated_at = now();
  if a.owner_id is not null then
    perform authz.notify(a.owner_id, 'onboarding-evidence:' || p_assignment || ':' || p_step || ':' || extract(epoch from now())::bigint,
      'Evidência enviada para validação: ' || s.title, null, '/admin/onboarding/jornadas/' || p_assignment);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Operações da franqueadora
-- ---------------------------------------------------------------------------
-- Publica nova versão do modelo (etapas imutáveis). Jornadas já atribuídas mantêm a versão original.
create or replace function public.publish_onboarding_version(p_template uuid, p_steps jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_next int; s jsonb; i int := 0;
begin
  if not authz.has_permission('onboarding.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if jsonb_typeof(p_steps) <> 'array' or jsonb_array_length(p_steps) = 0 then raise exception 'Inclua ao menos uma etapa' using errcode = '22023'; end if;
  select coalesce(max(version), 0) + 1 into v_next from public.onboarding_template_versions where template_id = p_template;
  insert into public.onboarding_template_versions(template_id, version, created_by) values (p_template, v_next, auth.uid()) returning id into v_id;
  for s in select * from jsonb_array_elements(p_steps) loop
    i := i + 1;
    insert into public.onboarding_steps(version_id, phase, title, description, position, required, due_days, link_type, link_id, needs_evidence)
    values (v_id, s ->> 'phase', s ->> 'title', nullif(s ->> 'description', ''), i, coalesce((s ->> 'required')::boolean, true),
            nullif(s ->> 'due_days', '')::int, coalesce(s ->> 'link_type', 'none'), nullif(s ->> 'link_id', '')::uuid, coalesce((s ->> 'needs_evidence')::boolean, false));
  end loop;
  return v_id;
end $$;

create or replace function public.assign_onboarding(p_franchise uuid, p_version uuid, p_start date default null, p_owner uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_start date;
begin
  if not authz.has_permission('onboarding.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if not exists (select 1 from public.onboarding_template_versions where id = p_version) then raise exception 'Versão inexistente' using errcode = 'P0002'; end if;
  if exists (select 1 from public.onboarding_assignments where franchise_id = p_franchise and status = 'active') then
    raise exception 'A franquia já tem uma jornada ativa' using errcode = '23505';
  end if;
  select coalesce(p_start, activated_on, current_date) into v_start from public.franchises where id = p_franchise and status = 'active';
  if v_start is null then raise exception 'Franquia inválida ou inativa' using errcode = '22023'; end if;
  insert into public.onboarding_assignments(franchise_id, template_version_id, owner_id, start_date, assigned_by)
  values (p_franchise, p_version, coalesce(p_owner, auth.uid()), v_start, auth.uid()) returning id into v_id;
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  select m.user_id, 'onboarding-assigned:' || v_id, 'Sua jornada de onboarding começou', 'Acompanhe as etapas e prazos em Minha jornada.', '/portal/jornada'
  from public.memberships m where m.franchise_id = p_franchise and m.status = 'active'
  on conflict (user_id, event_key) do nothing;
  return v_id;
end $$;

create or replace function public.review_onboarding_evidence(p_assignment uuid, p_step uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.onboarding_progress; v_title text;
begin
  if not authz.has_permission('onboarding.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into p from public.onboarding_progress where assignment_id = p_assignment and step_id = p_step for update;
  if not found or p.status <> 'submitted' then raise exception 'Não há evidência aguardando validação' using errcode = '22023'; end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then raise exception 'Informe o motivo da recusa' using errcode = '22023'; end if;
  update public.onboarding_progress set status = case when p_approve then 'done' else 'rejected' end, validated_by = auth.uid(), validated_at = now(),
    review_note = nullif(trim(coalesce(p_note, '')), ''), updated_at = now()
  where assignment_id = p_assignment and step_id = p_step;
  select title into v_title from public.onboarding_steps where id = p_step;
  if p.completed_by is not null then
    perform authz.notify(p.completed_by, 'onboarding-review:' || p_assignment || ':' || p_step || ':' || extract(epoch from now())::bigint,
      case when p_approve then 'Evidência validada: ' else 'Evidência recusada: ' end || v_title, p_note, '/portal/jornada');
  end if;
  if p_approve then perform authz.refresh_assignment(p_assignment); end if;
end $$;

create or replace function public.set_onboarding_status(p_assignment uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('onboarding.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_status not in ('cancelled', 'active') then raise exception 'Status inválido' using errcode = '22023'; end if;
  update public.onboarding_assignments set status = p_status where id = p_assignment;
end $$;

-- Resumo das jornadas para o painel.
create or replace function public.onboarding_assignments_summary()
returns table (assignment_id uuid, franchise_id uuid, franchise_name text, template_name text, version int, status text, start_date date,
               required_total int, required_done int, overdue int, awaiting_validation int)
language sql stable security definer set search_path = '' as $$
  select a.id, a.franchise_id, f.name, t.name, v.version, a.status, a.start_date,
    (select count(*)::int from public.onboarding_steps s where s.version_id = a.template_version_id and s.required),
    (select count(*)::int from public.onboarding_steps s where s.version_id = a.template_version_id and s.required and authz.step_effective_status(a.id, s.id) = 'done'),
    (select count(*)::int from public.onboarding_steps s where s.version_id = a.template_version_id and s.due_days is not null
       and a.start_date + s.due_days < current_date and authz.step_effective_status(a.id, s.id) <> 'done' and a.status = 'active'),
    (select count(*)::int from public.onboarding_progress p where p.assignment_id = a.id and p.status = 'submitted')
  from public.onboarding_assignments a
  join public.franchises f on f.id = a.franchise_id
  join public.onboarding_template_versions v on v.id = a.template_version_id
  join public.onboarding_templates t on t.id = v.template_id
  where authz.has_permission('onboarding.manage')
  order by a.status, f.name
$$;

revoke all on function public.onboarding_overview(uuid), public.complete_onboarding_step(uuid, uuid, text), public.submit_onboarding_evidence(uuid, uuid, text, text, text),
  public.publish_onboarding_version(uuid, jsonb), public.assign_onboarding(uuid, uuid, date, uuid), public.review_onboarding_evidence(uuid, uuid, boolean, text),
  public.set_onboarding_status(uuid, text), public.onboarding_assignments_summary() from public, anon, service_role;
grant execute on function public.onboarding_overview(uuid), public.complete_onboarding_step(uuid, uuid, text), public.submit_onboarding_evidence(uuid, uuid, text, text, text),
  public.publish_onboarding_version(uuid, jsonb), public.assign_onboarding(uuid, uuid, date, uuid), public.review_onboarding_evidence(uuid, uuid, boolean, text),
  public.set_onboarding_status(uuid, text), public.onboarding_assignments_summary() to authenticated;

-- Storage privado de evidências: {assignment_id}/{step_id}/{uuid}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('onboarding', 'onboarding', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;
create policy onboarding_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'onboarding' and authz.can_act_on_assignment(authz.try_uuid(split_part(name, '/', 1))));
create policy onboarding_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'onboarding' and authz.can_view_assignment(authz.try_uuid(split_part(name, '/', 1))));

-- Leituras e certificados de titulares reavaliam as jornadas ativas da franquia (conclusão automática).
create or replace function authz.onboarding_refresh_for_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select a.id from public.onboarding_assignments a
           join public.memberships m on m.franchise_id = a.franchise_id and m.status = 'active' and m.user_id = new.user_id
           join public.roles ro on ro.id = m.role_id and ro.key = 'titular'
           where a.status = 'active' loop
    perform authz.refresh_assignment(r.id);
  end loop;
  return new;
end $$;
create trigger document_reads_onboarding after insert on public.document_reads for each row execute function authz.onboarding_refresh_for_user();
create trigger certificates_onboarding after insert on public.certificates for each row execute function authz.onboarding_refresh_for_user();
