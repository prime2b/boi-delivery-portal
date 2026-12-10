-- P2 · Base de conteúdo (audiência, fan-out de notificações, favoritos) e Central de Documentos (FR-03).

-- ---------------------------------------------------------------------------
-- Audiência genérica ampliada para os novos tipos de conteúdo
-- ---------------------------------------------------------------------------
alter table public.content_audiences drop constraint content_audiences_content_type_check;
alter table public.content_audiences add constraint content_audiences_content_type_check
  check (content_type in ('banner', 'document', 'campaign', 'feed_post'));

drop policy content_audiences_all on public.content_audiences;
create policy content_audiences_all on public.content_audiences for all to authenticated
  using (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post') and (select authz.has_permission('content.edit')) )
    or (content_type in ('document', 'campaign', 'feed_post') and (select authz.has_permission('content.publish')))
  )
  with check (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post') and (select authz.has_permission('content.edit')))
    or (content_type in ('document', 'campaign', 'feed_post') and (select authz.has_permission('content.publish')))
  );

-- Usuários (de franquias ativas) que pertencem à audiência de um conteúdo — para notificações.
create or replace function authz.audience_user_ids(p_type text, p_id uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.user_id
  from public.memberships m
  join public.roles r on r.id = m.role_id and r.scope = 'franchise'
  join public.franchises f on f.id = m.franchise_id and f.status = 'active'
  where m.status = 'active' and exists (
    select 1 from public.content_audiences a
    where a.content_type = p_type and a.content_id = p_id and (
      a.kind = 'all'
      or (a.kind = 'franchise' and a.target_id = m.franchise_id)
      or (a.kind = 'region' and a.target_id = f.region_id)
      or (a.kind = 'role' and a.target_role = r.key)
    )
  )
$$;

-- Notifica a audiência uma única vez por evento (event_key único por usuário).
create or replace function authz.notify_audience(p_type text, p_id uuid, p_event_key text, p_title text, p_body text, p_link text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  select u, p_event_key, left(p_title, 160), left(p_body, 500), p_link from authz.audience_user_ids(p_type, p_id) u
  on conflict (user_id, event_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function authz.audience_user_ids(text, uuid), authz.notify_audience(text, uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Favoritos (polimórfico, privado por usuário)
-- ---------------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  content_type text not null check (content_type in ('document', 'campaign')),
  content_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, content_type, content_id)
);
alter table public.favorites enable row level security;
create policy favorites_own on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, delete on public.favorites to authenticated;
grant all on public.favorites to service_role;

-- ---------------------------------------------------------------------------
-- Documentos
-- ---------------------------------------------------------------------------
create table public.document_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 60),
  position int not null default 100
);
insert into public.document_categories(name, position) values
  ('Comunicados', 10), ('Comercial', 20), ('Operação', 30), ('Marca', 40), ('Jurídico', 50), ('Treinamento', 60);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 160),
  description text check (description is null or length(description) <= 1000),
  category_id uuid references public.document_categories(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  current_version_id uuid, -- FK adicionada após document_versions
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index documents_status_idx on public.documents(status, category_id);
create trigger documents_updated before update on public.documents for each row execute function authz.set_updated_at();
create trigger documents_audit after insert or update or delete on public.documents for each row execute function authz.audit_row();

-- Versões imutáveis (sem UPDATE/DELETE por usuários). scan_status preparado para antivírus (ADR-0006).
create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  version int not null,
  storage_path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  valid_from date not null default current_date,
  requires_read boolean not null default false,
  notes text check (notes is null or length(notes) <= 500),
  scan_status text not null default 'not_configured' check (scan_status in ('pending', 'clean', 'infected', 'not_configured')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);
alter table public.documents add constraint documents_current_version_fk
  foreign key (current_version_id) references public.document_versions(id) on delete set null;
create trigger document_versions_audit after insert or update or delete on public.document_versions for each row execute function authz.audit_row();

create table public.document_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_version_id uuid not null references public.document_versions(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, document_version_id)
);

-- Documento publicado e na audiência do usuário atual?
create or replace function authz.document_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d where d.id = p_id and d.status = 'published' and d.current_version_id is not null)
     and authz.audience_matches('document', p_id)
$$;
create or replace function authz.can_manage_content() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_permission('content.edit') or authz.has_permission('content.publish')
$$;
revoke all on function authz.document_visible(uuid), authz.can_manage_content() from public;
grant execute on function authz.document_visible(uuid), authz.can_manage_content() to authenticated;

alter table public.document_categories enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.document_reads enable row level security;

create policy document_categories_select on public.document_categories for select to authenticated using ((select authz.is_active_user()));
create policy document_categories_write on public.document_categories for all to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));

-- Leitura: elegíveis veem publicados; equipe de conteúdo vê tudo.
create policy documents_select on public.documents for select to authenticated
  using ((select authz.can_manage_content()) or authz.document_visible(id));
-- Metadados editáveis pela equipe de conteúdo; publicação/vigência só pela RPC publish_document.
create policy documents_insert on public.documents for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and status = 'draft' and current_version_id is null);
create policy documents_update on public.documents for update to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));

-- Franqueado só enxerga a versão vigente de documento visível; histórico apenas para a equipe.
create policy document_versions_select on public.document_versions for select to authenticated using (
  (select authz.can_manage_content())
  or exists (select 1 from public.documents d where d.id = document_id and d.current_version_id = document_versions.id and authz.document_visible(d.id))
);

create policy document_reads_select on public.document_reads for select to authenticated
  using (user_id = (select auth.uid()) or (select authz.can_manage_content()));

grant select on public.document_categories, public.documents, public.document_versions, public.document_reads to authenticated;
grant insert, update, delete on public.document_categories to authenticated;
grant insert on public.documents to authenticated;
grant update (title, description, category_id) on public.documents to authenticated;
grant all on public.document_categories, public.documents, public.document_versions, public.document_reads to service_role;

-- Tipos aceitos (PRD: PDF, imagens e Office).
create or replace function authz.allowed_document_mime(p_mime text) returns boolean
language sql immutable set search_path = '' as $$
  select p_mime in (
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  )
$$;

-- Registra nova versão imutável de um arquivo já enviado ao Storage (caminho deve pertencer ao documento).
create or replace function public.add_document_version(p_document uuid, p_path text, p_file_name text, p_mime text, p_size bigint,
  p_valid_from date default current_date, p_requires_read boolean default false, p_notes text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_next int;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if not exists (select 1 from public.documents where id = p_document and status <> 'archived') then
    raise exception 'Documento inexistente ou arquivado' using errcode = 'P0002';
  end if;
  if p_path is null or p_path not like p_document::text || '/%' or p_path like '%..%' then
    raise exception 'Caminho de arquivo inválido' using errcode = '22023';
  end if;
  if not authz.allowed_document_mime(p_mime) then raise exception 'Tipo de arquivo não permitido' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = p_path) then
    raise exception 'Arquivo não encontrado no armazenamento' using errcode = 'P0002';
  end if;
  select coalesce(max(version), 0) + 1 into v_next from public.document_versions where document_id = p_document;
  insert into public.document_versions(document_id, version, storage_path, file_name, mime, size_bytes, valid_from, requires_read, notes, created_by)
  values (p_document, v_next, p_path, left(p_file_name, 200), p_mime, p_size, coalesce(p_valid_from, current_date), coalesce(p_requires_read, false), p_notes, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Publica uma versão como vigente (uma por documento) e notifica a audiência.
create or replace function public.publish_document(p_document uuid, p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc public.documents; v_ver public.document_versions; v_first boolean;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão para publicar' using errcode = '42501'; end if;
  select * into v_doc from public.documents where id = p_document for update;
  if not found or v_doc.status = 'archived' then raise exception 'Documento inexistente ou arquivado' using errcode = 'P0002'; end if;
  select * into v_ver from public.document_versions where id = p_version and document_id = p_document;
  if not found then raise exception 'Versão não pertence ao documento' using errcode = '22023'; end if;
  if v_ver.scan_status = 'infected' then raise exception 'Arquivo bloqueado pela varredura' using errcode = '22023'; end if;
  if not exists (select 1 from public.content_audiences where content_type = 'document' and content_id = p_document) then
    raise exception 'Defina a audiência antes de publicar' using errcode = '22023';
  end if;
  v_first := v_doc.current_version_id is null;
  update public.documents set current_version_id = p_version, status = 'published', published_at = coalesce(published_at, now()) where id = p_document;
  perform authz.notify_audience('document', p_document, 'document:' || p_version,
    case when v_ver.requires_read then 'Leitura obrigatória: ' || v_doc.title when v_first then 'Novo documento: ' || v_doc.title else 'Documento atualizado: ' || v_doc.title end,
    case when v_ver.requires_read then 'Abra e confirme a leitura da versão ' || v_ver.version || '.' else 'Versão ' || v_ver.version || ' disponível.' end,
    '/portal/documentos/' || p_document);
end $$;

create or replace function public.set_document_status(p_document uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_status not in ('archived', 'published') then raise exception 'Status inválido' using errcode = '22023'; end if;
  if p_status = 'published' and not exists (select 1 from public.documents where id = p_document and current_version_id is not null) then
    raise exception 'Documento sem versão vigente' using errcode = '22023';
  end if;
  update public.documents set status = p_status where id = p_document;
end $$;

-- Confirmação de leitura da versão vigente pelo próprio usuário (idempotente).
create or replace function public.confirm_document_read(p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid;
begin
  select d.id into v_doc from public.documents d where d.current_version_id = p_version;
  if v_doc is null or not authz.document_visible(v_doc) then raise exception 'Documento indisponível' using errcode = '42501'; end if;
  insert into public.document_reads(user_id, document_version_id) values (auth.uid(), p_version) on conflict do nothing;
end $$;

-- Relatório: leituras da versão vigente vs. audiência (somente equipe de conteúdo).
create or replace function public.document_read_stats(p_document uuid)
returns table (version_id uuid, version int, audience int, reads int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.can_manage_content() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
    select v.id, v.version, (select count(*)::int from authz.audience_user_ids('document', p_document)),
           (select count(*)::int from public.document_reads r where r.document_version_id = v.id)
    from public.document_versions v where v.document_id = p_document order by v.version desc;
end $$;

revoke all on function public.add_document_version(uuid, text, text, text, bigint, date, boolean, text), public.publish_document(uuid, uuid),
  public.set_document_status(uuid, text), public.confirm_document_read(uuid), public.document_read_stats(uuid) from public, anon;
grant execute on function public.add_document_version(uuid, text, text, text, bigint, date, boolean, text), public.publish_document(uuid, uuid),
  public.set_document_status(uuid, text), public.confirm_document_read(uuid), public.document_read_stats(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage privado de documentos: {document_id}/{uuid}/{arquivo}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 52428800, array[
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do nothing;

create policy documents_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'documents' and (
    authz.can_manage_content()
    or exists (
      select 1 from public.document_versions v join public.documents d on d.current_version_id = v.id
      where v.storage_path = storage.objects.name and v.scan_status <> 'infected' and authz.document_visible(d.id)
    )
  )
);
create policy documents_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and authz.has_permission('content.edit'));
