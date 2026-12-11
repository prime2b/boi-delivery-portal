-- P7 · Central de inovação e sugestões (FR-11): canal privado autor ↔ franqueadora.
-- Sem votação, comentários entre franqueados, ranking ou contagem pública.

insert into public.permissions(key, description) values ('suggestions.manage', 'Triar e responder sugestões da rede') on conflict do nothing;
insert into public.role_permissions(role_id, permission_key)
select id, 'suggestions.manage' from public.roles where key in ('superadmin', 'gestor') on conflict do nothing;

create table public.suggestion_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 60),
  position int not null default 100,
  active boolean not null default true
);
insert into public.suggestion_categories(name, position) values
  ('Produto e cardápio', 10), ('Marketing e campanhas', 20), ('Operação e atendimento', 30),
  ('Tecnologia e portal', 40), ('Treinamento', 50), ('Outros', 90);

create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  franchise_id uuid not null references public.franchises(id) on delete restrict,
  author_id uuid not null references public.profiles(id) on delete restrict,
  category_id uuid not null references public.suggestion_categories(id),
  title text not null check (length(trim(title)) between 4 and 140),
  description text not null check (length(trim(description)) between 10 and 8000),
  status text not null default 'recebida' check (status in ('recebida', 'em_analise', 'planejada', 'concluida', 'nao_aprovada')),
  priority text check (priority in ('baixa', 'media', 'alta')),              -- interna: não aparece ao autor
  assignee_id uuid references public.profiles(id) on delete set null,       -- interno
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index suggestions_author_idx on public.suggestions(author_id, created_at desc);
create index suggestions_queue_idx on public.suggestions(status, created_at desc);
create trigger suggestions_updated before update on public.suggestions for each row execute function authz.set_updated_at();

create table public.suggestion_messages (
  id uuid primary key default gen_random_uuid(),
  suggestion_id uuid not null references public.suggestions(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 8000),
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index suggestion_messages_idx on public.suggestion_messages(suggestion_id, created_at);

create table public.suggestion_attachments (
  id uuid primary key default gen_random_uuid(),
  suggestion_id uuid not null references public.suggestions(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  internal boolean not null default false,
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (storage_path like suggestion_id::text || '/%' and storage_path not like '%..%')
);

create table public.suggestion_events (
  id bigint generated always as identity primary key,
  suggestion_id uuid not null references public.suggestions(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event text not null check (event in ('created', 'status', 'reply', 'complement', 'internal_note', 'assigned', 'priority', 'attachment')),
  data jsonb not null default '{}'::jsonb,
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index suggestion_events_idx on public.suggestion_events(suggestion_id, created_at);

-- ---------------------------------------------------------------- autorização
create or replace function authz.can_manage_suggestions() returns boolean
language sql stable security definer set search_path = '' as $$ select authz.has_permission('suggestions.manage') $$;
-- Autor com vínculo ativo na franquia da sugestão (revogação corta o acesso).
create or replace function authz.is_suggestion_author(p_suggestion uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.suggestions s where s.id = p_suggestion and s.author_id = (select auth.uid())
                 and s.franchise_id in (select authz.my_franchise_ids()))
$$;
revoke all on function authz.can_manage_suggestions(), authz.is_suggestion_author(uuid) from public;
grant execute on function authz.can_manage_suggestions(), authz.is_suggestion_author(uuid) to authenticated;

alter table public.suggestion_categories enable row level security;
alter table public.suggestions enable row level security;
alter table public.suggestion_messages enable row level security;
alter table public.suggestion_attachments enable row level security;
alter table public.suggestion_events enable row level security;

create policy suggestion_categories_select on public.suggestion_categories for select to authenticated using ((select authz.is_active_user()));
create policy suggestion_categories_write on public.suggestion_categories for all to authenticated
  using ((select authz.can_manage_suggestions())) with check ((select authz.can_manage_suggestions()));
create policy suggestions_select on public.suggestions for select to authenticated
  using (authz.is_suggestion_author(id) or (select authz.can_manage_suggestions()));
create policy suggestion_messages_select on public.suggestion_messages for select to authenticated
  using ((authz.is_suggestion_author(suggestion_id) and not internal) or (select authz.can_manage_suggestions()));
create policy suggestion_attachments_select on public.suggestion_attachments for select to authenticated
  using ((authz.is_suggestion_author(suggestion_id) and not internal) or (select authz.can_manage_suggestions()));
create policy suggestion_events_select on public.suggestion_events for select to authenticated
  using ((authz.is_suggestion_author(suggestion_id) and not internal) or (select authz.can_manage_suggestions()));

-- Prioridade e responsável são internos: o grant por coluna os esconde de todos; a fila usa admin_suggestions().
grant select (id, number, franchise_id, author_id, category_id, title, description, status, status_changed_at, created_at, updated_at)
  on public.suggestions to authenticated;
grant select on public.suggestion_categories, public.suggestion_messages, public.suggestion_attachments, public.suggestion_events to authenticated;
grant insert, update, delete on public.suggestion_categories to authenticated;
grant all on public.suggestion_categories, public.suggestions, public.suggestion_messages, public.suggestion_attachments, public.suggestion_events to service_role;

-- Fila administrativa com os campos internos (só para quem tria).
create or replace function public.admin_suggestions()
returns table (id uuid, number bigint, franchise_id uuid, franchise_name text, author_id uuid, author_name text, category_id uuid,
  title text, status text, priority text, assignee_id uuid, assignee_name text, status_changed_at timestamptz, created_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.can_manage_suggestions() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
  select s.id, s.number, s.franchise_id, f.name, s.author_id, pa.full_name, s.category_id, s.title, s.status, s.priority,
    s.assignee_id, pr.full_name, s.status_changed_at, s.created_at, s.updated_at
  from public.suggestions s
  join public.franchises f on f.id = s.franchise_id
  left join public.profiles pa on pa.id = s.author_id
  left join public.profiles pr on pr.id = s.assignee_id
  order by s.created_at desc;
end $$;

create or replace function public.admin_suggestion_internal(p_suggestion uuid)
returns table (priority text, assignee_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.can_manage_suggestions() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query select s.priority, s.assignee_id from public.suggestions s where s.id = p_suggestion;
end $$;

create or replace function public.list_suggestion_staff()
returns table (user_id uuid, full_name text) language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.full_name from public.memberships m
  join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'suggestions.manage'
  join public.profiles p on p.id = m.user_id
  where m.status = 'active' and m.franchise_id is null and authz.can_manage_suggestions()
  order by 2
$$;

-- ---------------------------------------------------------------- operações (somente via RPC)
create or replace function authz.notify_suggestion_staff(p_suggestion uuid, p_event text, p_title text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  select distinct u, 'suggestion:' || p_suggestion || ':' || p_event, left(p_title, 160), null, '/admin/sugestoes/' || p_suggestion
  from (
    select s.assignee_id u from public.suggestions s where s.id = p_suggestion and s.assignee_id is not null
    union
    -- sem responsável: toda a equipe que tria
    select m.user_id from public.memberships m
      join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'suggestions.manage'
    where m.status = 'active' and m.franchise_id is null
      and not exists (select 1 from public.suggestions s where s.id = p_suggestion and s.assignee_id is not null)
  ) x where u is not null and u <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  on conflict (user_id, event_key) do nothing
$$;
revoke all on function authz.notify_suggestion_staff(uuid, text, text) from public, anon, authenticated;

create or replace function public.submit_suggestion(p_franchise uuid, p_category uuid, p_title text, p_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_number bigint;
begin
  if p_franchise is null or p_franchise not in (select authz.my_franchise_ids()) then
    raise exception 'Sem vínculo ativo com a franquia' using errcode = '42501';
  end if;
  if not exists (select 1 from public.suggestion_categories where id = p_category and active) then
    raise exception 'Categoria inválida' using errcode = '22023';
  end if;
  insert into public.suggestions(franchise_id, author_id, category_id, title, description)
  values (p_franchise, auth.uid(), p_category, trim(p_title), trim(p_description))
  returning id, number into v_id, v_number;
  insert into public.suggestion_events(suggestion_id, actor_id, event) values (v_id, auth.uid(), 'created');
  perform authz.notify_suggestion_staff(v_id, 'created', 'Nova sugestão #' || v_number || ': ' || left(trim(p_title), 100));
  return v_id;
end $$;

-- Resposta da franqueadora (visível ao autor), nota interna, ou complemento do autor.
create or replace function public.reply_suggestion(p_suggestion uuid, p_body text, p_internal boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.suggestions; v_staff boolean; v_msg uuid;
begin
  select * into v from public.suggestions where id = p_suggestion for update;
  if not found then raise exception 'Sugestão inexistente' using errcode = 'P0002'; end if;
  v_staff := authz.can_manage_suggestions();
  if not v_staff and not authz.is_suggestion_author(p_suggestion) then raise exception 'Sem acesso à sugestão' using errcode = '42501'; end if;
  if coalesce(p_internal, false) and not v_staff then raise exception 'Somente a franqueadora registra notas internas' using errcode = '42501'; end if;
  if not v_staff and v.status in ('concluida', 'nao_aprovada') then
    raise exception 'Sugestão encerrada: envie uma nova sugestão' using errcode = '22023';
  end if;
  insert into public.suggestion_messages(suggestion_id, author_id, body, internal)
  values (p_suggestion, auth.uid(), trim(p_body), coalesce(p_internal, false)) returning id into v_msg;
  insert into public.suggestion_events(suggestion_id, actor_id, event, internal)
  values (p_suggestion, auth.uid(), case when p_internal then 'internal_note' when v_staff then 'reply' else 'complement' end, coalesce(p_internal, false));
  if v_staff and not coalesce(p_internal, false) then
    perform authz.notify(v.author_id, 'suggestion:' || p_suggestion || ':reply:' || v_msg, 'Resposta à sua sugestão #' || v.number,
      left(trim(p_body), 200), '/portal/sugestoes/' || p_suggestion);
  elsif not v_staff then
    perform authz.notify_suggestion_staff(p_suggestion, 'complement:' || v_msg, 'Complemento na sugestão #' || v.number);
  end if;
  return v_msg;
end $$;

create or replace function public.change_suggestion_status(p_suggestion uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.suggestions;
begin
  if not authz.can_manage_suggestions() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_status not in ('recebida', 'em_analise', 'planejada', 'concluida', 'nao_aprovada') then raise exception 'Status inválido' using errcode = '22023'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Informe a justificativa' using errcode = '22023'; end if;
  select * into v from public.suggestions where id = p_suggestion for update;
  if not found then raise exception 'Sugestão inexistente' using errcode = 'P0002'; end if;
  if v.status = p_status then raise exception 'A sugestão já está nesse status' using errcode = '22023'; end if;
  update public.suggestions set status = p_status, status_changed_at = now() where id = p_suggestion;
  insert into public.suggestion_events(suggestion_id, actor_id, event, data)
  values (p_suggestion, auth.uid(), 'status', jsonb_build_object('de', v.status, 'para', p_status, 'justificativa', left(trim(p_reason), 2000)));
  perform authz.notify(v.author_id, 'suggestion:' || p_suggestion || ':status:' || p_status || ':' || extract(epoch from clock_timestamp())::bigint,
    'Sugestão #' || v.number || ': ' || case p_status when 'recebida' then 'recebida' when 'em_analise' then 'em análise'
      when 'planejada' then 'planejada' when 'concluida' then 'concluída' else 'não aprovada' end,
    left(trim(p_reason), 200), '/portal/sugestoes/' || p_suggestion);
end $$;

create or replace function public.assign_suggestion(p_suggestion uuid, p_assignee uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.suggestions;
begin
  if not authz.can_manage_suggestions() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_assignee is not null and not exists (
    select 1 from public.memberships m join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'suggestions.manage'
    where m.user_id = p_assignee and m.status = 'active' and m.franchise_id is null
  ) then raise exception 'Responsável precisa ser da equipe que tria sugestões' using errcode = '22023'; end if;
  select * into v from public.suggestions where id = p_suggestion for update;
  if not found then raise exception 'Sugestão inexistente' using errcode = 'P0002'; end if;
  update public.suggestions set assignee_id = p_assignee where id = p_suggestion;
  insert into public.suggestion_events(suggestion_id, actor_id, event, data, internal)
  values (p_suggestion, auth.uid(), 'assigned', jsonb_build_object('assignee', p_assignee), true);
  if p_assignee is not null and p_assignee <> auth.uid() then
    perform authz.notify(p_assignee, 'suggestion:' || p_suggestion || ':assigned:' || p_assignee || ':' || extract(epoch from clock_timestamp())::bigint,
      'Sugestão #' || v.number || ' atribuída a você', left(v.title, 200), '/admin/sugestoes/' || p_suggestion);
  end if;
end $$;

create or replace function public.set_suggestion_priority(p_suggestion uuid, p_priority text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.can_manage_suggestions() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_priority is not null and p_priority not in ('baixa', 'media', 'alta') then raise exception 'Prioridade inválida' using errcode = '22023'; end if;
  update public.suggestions set priority = p_priority where id = p_suggestion;
  if not found then raise exception 'Sugestão inexistente' using errcode = 'P0002'; end if;
  insert into public.suggestion_events(suggestion_id, actor_id, event, data, internal)
  values (p_suggestion, auth.uid(), 'priority', jsonb_build_object('prioridade', p_priority), true);
end $$;

create or replace function public.add_suggestion_attachment(p_suggestion uuid, p_path text, p_file_name text, p_mime text, p_size bigint, p_internal boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_staff boolean; v_id uuid;
begin
  v_staff := authz.can_manage_suggestions();
  if not v_staff and not authz.is_suggestion_author(p_suggestion) then raise exception 'Sem acesso à sugestão' using errcode = '42501'; end if;
  if coalesce(p_internal, false) and not v_staff then raise exception 'Somente a franqueadora anexa arquivos internos' using errcode = '42501'; end if;
  if not v_staff and exists (select 1 from public.suggestions where id = p_suggestion and status in ('concluida', 'nao_aprovada')) then
    raise exception 'Sugestão encerrada' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'suggestions' and o.name = p_path) then
    raise exception 'Arquivo não encontrado' using errcode = 'P0002';
  end if;
  insert into public.suggestion_attachments(suggestion_id, storage_path, file_name, mime, size_bytes, internal)
  values (p_suggestion, p_path, left(p_file_name, 200), p_mime, p_size, coalesce(p_internal, false)) returning id into v_id;
  insert into public.suggestion_events(suggestion_id, actor_id, event, data, internal)
  values (p_suggestion, auth.uid(), 'attachment', jsonb_build_object('arquivo', left(p_file_name, 200)), coalesce(p_internal, false));
  return v_id;
end $$;

revoke all on function public.admin_suggestions(), public.admin_suggestion_internal(uuid), public.list_suggestion_staff(),
  public.submit_suggestion(uuid, uuid, text, text), public.reply_suggestion(uuid, text, boolean), public.change_suggestion_status(uuid, text, text),
  public.assign_suggestion(uuid, uuid), public.set_suggestion_priority(uuid, text),
  public.add_suggestion_attachment(uuid, text, text, text, bigint, boolean) from public, anon;
grant execute on function public.admin_suggestions(), public.admin_suggestion_internal(uuid), public.list_suggestion_staff(),
  public.submit_suggestion(uuid, uuid, text, text), public.reply_suggestion(uuid, text, boolean), public.change_suggestion_status(uuid, text, text),
  public.assign_suggestion(uuid, uuid), public.set_suggestion_priority(uuid, text),
  public.add_suggestion_attachment(uuid, text, text, text, bigint, boolean) to authenticated;

create trigger suggestion_categories_audit after insert or update or delete on public.suggestion_categories for each row execute function authz.audit_row();
create trigger suggestions_audit after update on public.suggestions for each row execute function authz.audit_row();

-- ---------------------------------------------------------------- Storage privado: {suggestion_id}/{uuid}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('suggestions', 'suggestions', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'text/plain'])
on conflict (id) do nothing;

create policy suggestions_objects_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'suggestions' and (
    authz.is_suggestion_author(nullif(split_part(name, '/', 1), '')::uuid) or authz.can_manage_suggestions()
  )
);
create policy suggestions_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'suggestions' and exists (
    select 1 from public.suggestion_attachments a where a.storage_path = storage.objects.name
      and ((authz.is_suggestion_author(a.suggestion_id) and not a.internal) or authz.can_manage_suggestions())
  )
);
