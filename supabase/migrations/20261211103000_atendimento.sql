-- P2 · Central de Atendimento (FR-07): chamados, timeline, notas internas, SLA, atribuição e satisfação.

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 60),
  active boolean not null default true
);
create table public.ticket_categories (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 80),
  active boolean not null default true,
  unique (department_id, name)
);
-- SLA por prioridade (horas corridas; horário útil e pausas a definir com a rede — ADR-0006).
create table public.sla_policies (
  priority text primary key check (priority in ('baixa', 'media', 'alta', 'urgente')),
  first_response_hours int not null check (first_response_hours > 0),
  resolution_hours int not null check (resolution_hours > 0)
);
-- Equipe da franqueadora por departamento (quem atende).
create table public.staff_departments (
  user_id uuid not null references public.profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  primary key (user_id, department_id)
);

insert into public.departments(name) values ('Suporte à rede'), ('Marketing'), ('Tecnologia'), ('Treinamento'), ('Financeiro e contratos');
insert into public.ticket_categories(department_id, name)
select d.id, c.name from public.departments d join (values
  ('Suporte à rede', 'Dúvida operacional'), ('Suporte à rede', 'Credenciamento de estabelecimento'),
  ('Marketing', 'Material de campanha'), ('Marketing', 'Uso da marca'),
  ('Tecnologia', 'Acesso ao portal'), ('Tecnologia', 'Problema técnico'),
  ('Treinamento', 'Cursos e certificados'), ('Financeiro e contratos', 'Contrato e documentos')
) as c(dep, name) on c.dep = d.name;
insert into public.sla_policies(priority, first_response_hours, resolution_hours) values
  ('urgente', 2, 8), ('alta', 4, 24), ('media', 8, 48), ('baixa', 24, 120);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  franchise_id uuid not null references public.franchises(id) on delete restrict,
  requester_id uuid not null references public.profiles(id) on delete restrict,
  category_id uuid not null references public.ticket_categories(id),
  department_id uuid not null references public.departments(id),
  subject text not null check (length(trim(subject)) between 4 and 140),
  priority text not null default 'media' references public.sla_policies(priority),
  status text not null default 'aberto' check (status in ('aberto', 'em_atendimento', 'aguardando_franqueado', 'resolvido', 'encerrado')),
  assignee_id uuid references public.profiles(id) on delete set null,
  first_response_due_at timestamptz not null,
  resolution_due_at timestamptz not null,
  first_responded_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tickets_requester_idx on public.tickets(requester_id, created_at desc);
create index tickets_queue_idx on public.tickets(department_id, status, resolution_due_at);
create trigger tickets_updated before update on public.tickets for each row execute function authz.set_updated_at();

create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 8000),
  internal boolean not null default false, -- nota interna: invisível ao solicitante
  created_at timestamptz not null default now()
);
create index ticket_messages_ticket_idx on public.ticket_messages(ticket_id, created_at);

create table public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  message_id uuid references public.ticket_messages(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  internal boolean not null default false,
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (storage_path like ticket_id::text || '/%' and storage_path not like '%..%')
);

create table public.ticket_events (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event text not null check (event in ('created', 'status', 'assigned', 'reply', 'internal_note', 'reopened', 'rated', 'attachment')),
  data jsonb not null default '{}'::jsonb,
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index ticket_events_ticket_idx on public.ticket_events(ticket_id, created_at);

create table public.satisfaction_reviews (
  ticket_id uuid primary key references public.tickets(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 1000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Autorização
-- ---------------------------------------------------------------------------
-- Equipe que atende o chamado: atribuída, do departamento, ou administração geral (settings.manage).
create or replace function authz.can_handle_ticket(p_ticket uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_permission('tickets.manage') and exists (
    select 1 from public.tickets t where t.id = p_ticket and (
      t.assignee_id = (select auth.uid())
      or t.department_id in (select department_id from public.staff_departments where user_id = (select auth.uid()))
      or authz.has_permission('settings.manage')
    )
  )
$$;
-- Solicitante com vínculo ativo na franquia do chamado (revogação corta o acesso).
create or replace function authz.is_ticket_requester(p_ticket uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tickets t where t.id = p_ticket and t.requester_id = (select auth.uid())
                 and t.franchise_id in (select authz.my_franchise_ids()))
$$;
revoke all on function authz.can_handle_ticket(uuid), authz.is_ticket_requester(uuid) from public;
grant execute on function authz.can_handle_ticket(uuid), authz.is_ticket_requester(uuid) to authenticated;

alter table public.departments enable row level security;
alter table public.ticket_categories enable row level security;
alter table public.sla_policies enable row level security;
alter table public.staff_departments enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.ticket_attachments enable row level security;
alter table public.ticket_events enable row level security;
alter table public.satisfaction_reviews enable row level security;

create policy departments_select on public.departments for select to authenticated using ((select authz.is_active_user()));
create policy ticket_categories_select on public.ticket_categories for select to authenticated using ((select authz.is_active_user()));
create policy sla_policies_select on public.sla_policies for select to authenticated using ((select authz.is_active_user()));
create policy departments_write on public.departments for all to authenticated
  using ((select authz.has_permission('settings.manage'))) with check ((select authz.has_permission('settings.manage')));
create policy ticket_categories_write on public.ticket_categories for all to authenticated
  using ((select authz.has_permission('settings.manage'))) with check ((select authz.has_permission('settings.manage')));
create policy sla_policies_write on public.sla_policies for update to authenticated
  using ((select authz.has_permission('settings.manage'))) with check ((select authz.has_permission('settings.manage')));
create policy staff_departments_select on public.staff_departments for select to authenticated
  using (user_id = (select auth.uid()) or (select authz.has_permission('tickets.manage')));
create policy staff_departments_write on public.staff_departments for all to authenticated
  using ((select authz.has_permission('settings.manage'))) with check ((select authz.has_permission('settings.manage')));

create policy tickets_select on public.tickets for select to authenticated
  using (authz.is_ticket_requester(id) or authz.can_handle_ticket(id));
create policy ticket_messages_select on public.ticket_messages for select to authenticated
  using ((authz.is_ticket_requester(ticket_id) and not internal) or authz.can_handle_ticket(ticket_id));
create policy ticket_attachments_select on public.ticket_attachments for select to authenticated
  using ((authz.is_ticket_requester(ticket_id) and not internal) or authz.can_handle_ticket(ticket_id));
create policy ticket_events_select on public.ticket_events for select to authenticated
  using ((authz.is_ticket_requester(ticket_id) and not internal) or authz.can_handle_ticket(ticket_id));
create policy satisfaction_select on public.satisfaction_reviews for select to authenticated
  using (authz.is_ticket_requester(ticket_id) or authz.can_handle_ticket(ticket_id));

grant select on public.departments, public.ticket_categories, public.sla_policies, public.staff_departments, public.tickets,
  public.ticket_messages, public.ticket_attachments, public.ticket_events, public.satisfaction_reviews to authenticated;
grant insert, update, delete on public.departments, public.ticket_categories, public.staff_departments to authenticated;
grant update (first_response_hours, resolution_hours) on public.sla_policies to authenticated;
grant all on public.departments, public.ticket_categories, public.sla_policies, public.staff_departments, public.tickets,
  public.ticket_messages, public.ticket_attachments, public.ticket_events, public.satisfaction_reviews to service_role;

-- ---------------------------------------------------------------------------
-- Operações (somente via RPC)
-- ---------------------------------------------------------------------------
create or replace function authz.notify_ticket_staff(p_ticket uuid, p_event text, p_title text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  select distinct u, 'ticket:' || p_ticket || ':' || p_event, left(p_title, 160), null, '/admin/atendimento/' || p_ticket
  from (
    select sd.user_id u from public.tickets t join public.staff_departments sd on sd.department_id = t.department_id where t.id = p_ticket
    union select t.assignee_id from public.tickets t where t.id = p_ticket and t.assignee_id is not null
  ) x where u is not null and u <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  on conflict (user_id, event_key) do nothing
$$;
revoke all on function authz.notify_ticket_staff(uuid, text, text) from public, anon, authenticated;

create or replace function public.create_ticket(p_franchise uuid, p_category uuid, p_subject text, p_body text, p_priority text default 'media')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_dep uuid; v_sla public.sla_policies; v_number bigint;
begin
  if p_franchise is null or p_franchise not in (select authz.my_franchise_ids()) then
    raise exception 'Sem vínculo ativo com a franquia' using errcode = '42501';
  end if;
  select department_id into v_dep from public.ticket_categories where id = p_category and active;
  if v_dep is null then raise exception 'Categoria inválida' using errcode = '22023'; end if;
  select * into v_sla from public.sla_policies where priority = coalesce(p_priority, 'media');
  if not found then raise exception 'Prioridade inválida' using errcode = '22023'; end if;
  if length(trim(coalesce(p_body, ''))) < 3 then raise exception 'Descreva o chamado' using errcode = '22023'; end if;
  insert into public.tickets(franchise_id, requester_id, category_id, department_id, subject, priority, first_response_due_at, resolution_due_at)
  values (p_franchise, auth.uid(), p_category, v_dep, trim(p_subject), v_sla.priority,
          now() + make_interval(hours => v_sla.first_response_hours), now() + make_interval(hours => v_sla.resolution_hours))
  returning id, number into v_id, v_number;
  insert into public.ticket_messages(ticket_id, author_id, body) values (v_id, auth.uid(), trim(p_body));
  insert into public.ticket_events(ticket_id, actor_id, event, data) values (v_id, auth.uid(), 'created', jsonb_build_object('priority', v_sla.priority));
  perform authz.notify_ticket_staff(v_id, 'created', 'Novo chamado #' || v_number || ': ' || left(trim(p_subject), 100));
  return v_id;
end $$;

create or replace function public.reply_ticket(p_ticket uuid, p_body text, p_internal boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.tickets; v_staff boolean; v_msg uuid;
begin
  select * into v from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Chamado inexistente' using errcode = 'P0002'; end if;
  v_staff := authz.can_handle_ticket(p_ticket);
  if not v_staff and not authz.is_ticket_requester(p_ticket) then raise exception 'Sem acesso ao chamado' using errcode = '42501'; end if;
  if p_internal and not v_staff then raise exception 'Somente a equipe registra notas internas' using errcode = '42501'; end if;
  if v.status = 'encerrado' then raise exception 'Chamado encerrado' using errcode = '22023'; end if;
  insert into public.ticket_messages(ticket_id, author_id, body, internal) values (p_ticket, auth.uid(), trim(p_body), coalesce(p_internal, false)) returning id into v_msg;
  insert into public.ticket_events(ticket_id, actor_id, event, internal) values (p_ticket, auth.uid(), case when p_internal then 'internal_note' else 'reply' end, coalesce(p_internal, false));
  if v_staff and not coalesce(p_internal, false) then
    update public.tickets set first_responded_at = coalesce(first_responded_at, now()),
      status = case when status = 'aberto' then 'em_atendimento' else status end where id = p_ticket;
    perform authz.notify(v.requester_id, 'ticket:' || p_ticket || ':reply:' || v_msg, 'Resposta no chamado #' || v.number,
      left(trim(p_body), 200), '/portal/atendimento/' || p_ticket);
  elsif not v_staff then
    -- resposta do franqueado devolve o chamado à fila
    update public.tickets set status = case when status = 'aguardando_franqueado' then 'em_atendimento' else status end where id = p_ticket;
    perform authz.notify_ticket_staff(p_ticket, 'reply:' || v_msg, 'Nova mensagem no chamado #' || v.number);
  end if;
  return v_msg;
end $$;

create or replace function public.change_ticket_status(p_ticket uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.tickets; v_staff boolean; v_requester boolean;
begin
  select * into v from public.tickets where id = p_ticket for update;
  if not found then raise exception 'Chamado inexistente' using errcode = 'P0002'; end if;
  v_staff := authz.can_handle_ticket(p_ticket);
  v_requester := authz.is_ticket_requester(p_ticket);
  if not v_staff and not v_requester then raise exception 'Sem acesso ao chamado' using errcode = '42501'; end if;
  if p_status not in ('aberto', 'em_atendimento', 'aguardando_franqueado', 'resolvido', 'encerrado') then raise exception 'Status inválido' using errcode = '22023'; end if;
  if v.status = 'encerrado' then raise exception 'Chamado encerrado não pode ser alterado' using errcode = '22023'; end if;
  -- Solicitante: só reabre (até 7 dias após resolvido) ou confirma encerramento de chamado resolvido.
  if not v_staff then
    if not ((v.status = 'resolvido' and p_status = 'aberto' and v.resolved_at > now() - interval '7 days')
            or (v.status = 'resolvido' and p_status = 'encerrado')) then
      raise exception 'Transição não permitida' using errcode = '42501';
    end if;
  end if;
  update public.tickets set status = p_status,
    resolved_at = case when p_status = 'resolvido' then now() when p_status = 'aberto' then null else resolved_at end,
    closed_at = case when p_status = 'encerrado' then now() else closed_at end
  where id = p_ticket;
  insert into public.ticket_events(ticket_id, actor_id, event, data)
  values (p_ticket, auth.uid(), case when v.status = 'resolvido' and p_status = 'aberto' then 'reopened' else 'status' end, jsonb_build_object('de', v.status, 'para', p_status));
  if v_staff then
    perform authz.notify(v.requester_id, 'ticket:' || p_ticket || ':status:' || p_status || ':' || extract(epoch from now())::bigint,
      'Chamado #' || v.number || ': ' || replace(p_status, '_', ' '), null, '/portal/atendimento/' || p_ticket);
  else
    perform authz.notify_ticket_staff(p_ticket, 'status:' || p_status || ':' || extract(epoch from now())::bigint, 'Chamado #' || v.number || ' ' || case when p_status = 'aberto' then 'reaberto' else 'encerrado' end || ' pelo franqueado');
  end if;
end $$;

create or replace function public.assign_ticket(p_ticket uuid, p_assignee uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.tickets;
begin
  if not authz.can_handle_ticket(p_ticket) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_assignee is not null and not exists (
    select 1 from public.memberships m join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'tickets.manage'
    where m.user_id = p_assignee and m.status = 'active' and m.franchise_id is null
  ) then raise exception 'Responsável precisa ser da equipe de atendimento' using errcode = '22023'; end if;
  select * into v from public.tickets where id = p_ticket for update;
  update public.tickets set assignee_id = p_assignee, status = case when status = 'aberto' and p_assignee is not null then 'em_atendimento' else status end where id = p_ticket;
  insert into public.ticket_events(ticket_id, actor_id, event, data, internal) values (p_ticket, auth.uid(), 'assigned', jsonb_build_object('assignee', p_assignee), true);
  if p_assignee is not null and p_assignee <> auth.uid() then
    perform authz.notify(p_assignee, 'ticket:' || p_ticket || ':assigned:' || p_assignee || ':' || extract(epoch from now())::bigint,
      'Chamado #' || v.number || ' atribuído a você', left(v.subject, 200), '/admin/atendimento/' || p_ticket);
  end if;
end $$;

create or replace function public.rate_ticket(p_ticket uuid, p_rating int, p_comment text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.is_ticket_requester(p_ticket) then raise exception 'Somente o solicitante avalia' using errcode = '42501'; end if;
  if not exists (select 1 from public.tickets where id = p_ticket and status in ('resolvido', 'encerrado')) then
    raise exception 'Avalie após a resolução' using errcode = '22023';
  end if;
  insert into public.satisfaction_reviews(ticket_id, rating, comment) values (p_ticket, p_rating, nullif(trim(coalesce(p_comment, '')), ''))
  on conflict (ticket_id) do update set rating = excluded.rating, comment = excluded.comment, created_at = now();
  insert into public.ticket_events(ticket_id, actor_id, event, data) values (p_ticket, auth.uid(), 'rated', jsonb_build_object('nota', p_rating));
end $$;

-- Registra anexo já enviado ao Storage (caminho deve pertencer ao chamado).
create or replace function public.add_ticket_attachment(p_ticket uuid, p_path text, p_file_name text, p_mime text, p_size bigint, p_internal boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_staff boolean; v_id uuid;
begin
  v_staff := authz.can_handle_ticket(p_ticket);
  if not v_staff and not authz.is_ticket_requester(p_ticket) then raise exception 'Sem acesso ao chamado' using errcode = '42501'; end if;
  if p_internal and not v_staff then raise exception 'Somente a equipe anexa arquivos internos' using errcode = '42501'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'tickets' and o.name = p_path) then
    raise exception 'Arquivo não encontrado' using errcode = 'P0002';
  end if;
  insert into public.ticket_attachments(ticket_id, storage_path, file_name, mime, size_bytes, internal)
  values (p_ticket, p_path, left(p_file_name, 200), p_mime, p_size, coalesce(p_internal, false)) returning id into v_id;
  insert into public.ticket_events(ticket_id, actor_id, event, data, internal) values (p_ticket, auth.uid(), 'attachment', jsonb_build_object('arquivo', left(p_file_name, 200)), coalesce(p_internal, false));
  return v_id;
end $$;

-- Equipe de atendimento (para atribuição), visível a quem atende.
create or replace function public.list_ticket_staff()
returns table (user_id uuid, full_name text) language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.full_name from public.memberships m
  join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'tickets.manage'
  join public.profiles p on p.id = m.user_id
  where m.status = 'active' and m.franchise_id is null and authz.has_permission('tickets.manage')
  order by 2
$$;

revoke all on function public.create_ticket(uuid, uuid, text, text, text), public.reply_ticket(uuid, text, boolean), public.change_ticket_status(uuid, text),
  public.assign_ticket(uuid, uuid), public.rate_ticket(uuid, int, text), public.add_ticket_attachment(uuid, text, text, text, bigint, boolean), public.list_ticket_staff() from public, anon;
grant execute on function public.create_ticket(uuid, uuid, text, text, text), public.reply_ticket(uuid, text, boolean), public.change_ticket_status(uuid, text),
  public.assign_ticket(uuid, uuid), public.rate_ticket(uuid, int, text), public.add_ticket_attachment(uuid, text, text, text, bigint, boolean), public.list_ticket_staff() to authenticated;

-- Storage privado de anexos: {ticket_id}/{uuid}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tickets', 'tickets', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain'])
on conflict (id) do nothing;

create policy tickets_objects_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'tickets' and (
    authz.is_ticket_requester(nullif(split_part(name, '/', 1), '')::uuid) or authz.can_handle_ticket(nullif(split_part(name, '/', 1), '')::uuid)
  )
);
create policy tickets_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'tickets' and exists (
    select 1 from public.ticket_attachments a where a.storage_path = storage.objects.name
      and ((authz.is_ticket_requester(a.ticket_id) and not a.internal) or authz.can_handle_ticket(a.ticket_id))
  )
);
