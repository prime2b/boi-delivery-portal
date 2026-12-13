-- P9 · Galeria de criativos (artes, vídeos e materiais da franqueadora para as franquias) e Solicitação de material de marketing.
-- Galeria: acervo individual de arquivos, com categoria, formato, etiquetas e audiência (reaproveita content_audiences).
-- Solicitações: pedido da franquia → fila da franqueadora → conversa, entregas e status. Nada é gerado por IA nem publicado sozinho.

-- ------------------------------------------------------------------ audiência, favoritos e downloads: novo tipo
alter table public.content_audiences drop constraint content_audiences_content_type_check;
alter table public.content_audiences add constraint content_audiences_content_type_check
  check (content_type in ('banner', 'document', 'campaign', 'feed_post', 'course', 'article', 'template', 'gallery_item'));
drop policy content_audiences_all on public.content_audiences;
create policy content_audiences_all on public.content_audiences for all to authenticated
  using (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post', 'template', 'gallery_item') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
    or (content_type = 'article' and (select authz.has_permission('ai.configure')))
  )
  with check (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post', 'template', 'gallery_item') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
    or (content_type = 'article' and (select authz.has_permission('ai.configure')))
  );

alter table public.favorites drop constraint if exists favorites_content_type_check;
alter table public.favorites add constraint favorites_content_type_check check (content_type in ('document', 'campaign', 'gallery_item'));

-- ------------------------------------------------------------------ Galeria
create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 120),
  description text check (description is null or length(description) <= 1500),
  category text not null default 'outros' check (category in ('redes_sociais', 'promocoes', 'datas_comemorativas', 'institucional', 'impressos', 'delivery', 'outros')),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  format text check (format is null or length(format) <= 60),
  storage_path text not null unique,
  poster_path text unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 104857600),
  kind text generated always as (case when mime like 'image/%' then 'image' when mime like 'video/%' then 'video' else 'document' end) stored,
  scan_status text not null default 'not_configured' check (scan_status in ('pending', 'clean', 'infected', 'not_configured')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (storage_path like id::text || '/%' and storage_path not like '%..%'),
  check (poster_path is null or (poster_path like id::text || '/%' and poster_path not like '%..%'))
);
create index gallery_items_live_idx on public.gallery_items(status, published_at desc);
create index gallery_items_category_idx on public.gallery_items(category);
create trigger gallery_items_updated before update on public.gallery_items for each row execute function authz.set_updated_at();
create trigger gallery_items_audit after insert or update or delete on public.gallery_items for each row execute function authz.audit_row();

create or replace function authz.gallery_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.gallery_items g where g.id = p_id and g.status = 'published' and g.scan_status <> 'infected')
    and authz.audience_matches('gallery_item', p_id)
$$;
revoke all on function authz.gallery_visible(uuid) from public;
grant execute on function authz.gallery_visible(uuid) to authenticated;

alter table public.gallery_items enable row level security;
create policy gallery_items_select on public.gallery_items for select to authenticated
  using ((select authz.can_manage_content()) or authz.gallery_visible(id));
create policy gallery_items_insert on public.gallery_items for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and status = 'draft');
create policy gallery_items_update on public.gallery_items for update to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));
create policy gallery_items_delete on public.gallery_items for delete to authenticated
  using ((select authz.has_permission('content.edit')) and status <> 'published');

grant select on public.gallery_items to authenticated;
grant insert (id, title, description, category, tags, format, storage_path, poster_path, file_name, mime, size_bytes) on public.gallery_items to authenticated;
grant update (title, description, category, tags, format, poster_path) on public.gallery_items to authenticated;
grant delete on public.gallery_items to authenticated;
grant all on public.gallery_items to service_role;

create or replace function public.publish_gallery_item(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão para publicar' using errcode = '42501'; end if;
  if not exists (select 1 from public.gallery_items where id = p_item) then raise exception 'Item inexistente' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.content_audiences where content_type = 'gallery_item' and content_id = p_item) then
    raise exception 'Defina a audiência antes de publicar' using errcode = '22023';
  end if;
  if exists (select 1 from public.gallery_items where id = p_item and scan_status = 'infected') then
    raise exception 'Arquivo bloqueado pela verificação' using errcode = '22023';
  end if;
  update public.gallery_items set status = 'published', published_at = coalesce(published_at, now()) where id = p_item;
end $$;

create or replace function public.archive_gallery_item(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.gallery_items set status = 'archived' where id = p_item;
  if not found then raise exception 'Item inexistente' using errcode = 'P0002'; end if;
end $$;
revoke all on function public.publish_gallery_item(uuid), public.archive_gallery_item(uuid) from public, anon;
grant execute on function public.publish_gallery_item(uuid), public.archive_gallery_item(uuid) to authenticated;

-- downloads da galeria entram no registro de uso
alter table public.download_events drop constraint download_events_content_type_check;
alter table public.download_events add constraint download_events_content_type_check
  check (content_type in ('document_version', 'campaign_asset', 'gallery_item'));
drop policy download_events_insert on public.download_events;
create policy download_events_insert on public.download_events for insert to authenticated with check (
  user_id = (select auth.uid()) and (
    (content_type = 'document_version' and exists (select 1 from public.document_versions v where v.id = content_id))
    or (content_type = 'campaign_asset' and exists (select 1 from public.campaign_assets a where a.id = content_id))
    or (content_type = 'gallery_item' and exists (select 1 from public.gallery_items g where g.id = content_id))
  )
);

-- Storage privado da galeria: {item_id}/{uuid}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', false, 104857600, array['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'])
on conflict (id) do nothing;

create policy gallery_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'gallery' and (
    authz.can_manage_content()
    or exists (select 1 from public.gallery_items g where (g.storage_path = storage.objects.name or g.poster_path = storage.objects.name) and authz.gallery_visible(g.id))
  )
);
create policy gallery_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and authz.has_permission('content.edit'));
create policy gallery_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'gallery' and authz.has_permission('content.edit'));

-- ------------------------------------------------------------------ Solicitação de material
insert into public.permissions(key, description) values ('material_requests.manage', 'Atender solicitações de arte e material de marketing') on conflict do nothing;
insert into public.role_permissions(role_id, permission_key)
select id, 'material_requests.manage' from public.roles where key in ('superadmin', 'gestor', 'marketing') on conflict do nothing;

create table public.material_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  franchise_id uuid not null references public.franchises(id) on delete restrict,
  requester_id uuid not null references public.profiles(id) on delete restrict,
  kind text not null check (kind in ('arte_redes', 'video', 'impresso', 'banner_delivery', 'apresentacao', 'outro')),
  title text not null check (length(trim(title)) between 4 and 140),
  description text not null check (length(trim(description)) between 10 and 8000),
  format_notes text check (format_notes is null or length(format_notes) <= 300),
  deadline date not null,
  status text not null default 'nova' check (status in ('nova', 'em_analise', 'aguardando_informacoes', 'em_producao', 'entregue', 'recusada', 'cancelada')),
  status_changed_at timestamptz not null default now(),
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index material_requests_franchise_idx on public.material_requests(franchise_id, created_at desc);
create index material_requests_queue_idx on public.material_requests(status, deadline);
create trigger material_requests_updated before update on public.material_requests for each row execute function authz.set_updated_at();
create trigger material_requests_audit after update on public.material_requests for each row execute function authz.audit_row();

create table public.material_request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 8000),
  internal boolean not null default false,
  status_to text check (status_to is null or status_to in ('nova', 'em_analise', 'aguardando_informacoes', 'em_producao', 'entregue', 'recusada', 'cancelada')),
  created_at timestamptz not null default now()
);
create index material_request_messages_idx on public.material_request_messages(request_id, created_at);

create table public.material_request_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests(id) on delete cascade,
  role text not null check (role in ('reference', 'deliverable')),
  storage_path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 104857600),
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (storage_path like request_id::text || '/%' and storage_path not like '%..%')
);
create index material_request_files_idx on public.material_request_files(request_id, created_at);

create or replace function authz.can_manage_material_requests() returns boolean
language sql stable security definer set search_path = '' as $$ select authz.has_permission('material_requests.manage') $$;
-- Membro com vínculo ativo na franquia do pedido (revogação corta o acesso).
create or replace function authz.is_request_member(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.material_requests r where r.id = p_request and r.franchise_id in (select authz.my_franchise_ids()))
$$;
revoke all on function authz.can_manage_material_requests(), authz.is_request_member(uuid) from public;
grant execute on function authz.can_manage_material_requests(), authz.is_request_member(uuid) to authenticated;

alter table public.material_requests enable row level security;
alter table public.material_request_messages enable row level security;
alter table public.material_request_files enable row level security;

create policy material_requests_select on public.material_requests for select to authenticated
  using (franchise_id in (select authz.my_franchise_ids()) or (select authz.can_manage_material_requests()));
create policy material_request_messages_select on public.material_request_messages for select to authenticated
  using ((authz.is_request_member(request_id) and not internal) or (select authz.can_manage_material_requests()));
create policy material_request_files_select on public.material_request_files for select to authenticated
  using (authz.is_request_member(request_id) or (select authz.can_manage_material_requests()));

grant select on public.material_requests, public.material_request_messages, public.material_request_files to authenticated;
grant all on public.material_requests, public.material_request_messages, public.material_request_files to service_role;

create or replace function authz.notify_material_staff(p_request uuid, p_event text, p_title text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  select distinct m.user_id, 'matreq:' || p_request || ':' || p_event, left(p_title, 160), null, '/admin/solicitacoes/' || p_request
  from public.memberships m
  join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'material_requests.manage'
  where m.status = 'active' and m.franchise_id is null and m.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  on conflict (user_id, event_key) do nothing
$$;
-- Avisa quem pediu e a equipe ativa da franquia que participa do pedido.
create or replace function authz.notify_material_franchise(p_request uuid, p_event text, p_title text, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  select distinct m.user_id, 'matreq:' || p_request || ':' || p_event, left(p_title, 160), left(p_body, 200), '/portal/solicitacoes/' || p_request
  from public.material_requests r
  join public.memberships m on m.franchise_id = r.franchise_id and m.status = 'active'
  where r.id = p_request and m.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  on conflict (user_id, event_key) do nothing
$$;
revoke all on function authz.notify_material_staff(uuid, text, text), authz.notify_material_franchise(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.create_material_request(p_franchise uuid, p_kind text, p_title text, p_description text, p_format_notes text, p_deadline date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_number bigint; v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_franchise is null or p_franchise not in (select authz.my_franchise_ids()) then
    raise exception 'Sem vínculo ativo com a franquia' using errcode = '42501';
  end if;
  if p_deadline is null or p_deadline < v_today then raise exception 'O prazo não pode ser no passado' using errcode = '22023'; end if;
  if p_deadline > v_today + 365 then raise exception 'Prazo máximo de 1 ano' using errcode = '22023'; end if;
  insert into public.material_requests(franchise_id, requester_id, kind, title, description, format_notes, deadline)
  values (p_franchise, auth.uid(), p_kind, trim(p_title), trim(p_description), nullif(trim(coalesce(p_format_notes, '')), ''), p_deadline)
  returning id, number into v_id, v_number;
  insert into public.material_request_messages(request_id, author_id, body, status_to) values (v_id, auth.uid(), 'Solicitação enviada.', 'nova');
  perform authz.notify_material_staff(v_id, 'created', 'Nova solicitação de material #' || v_number || ': ' || left(trim(p_title), 100));
  return v_id;
end $$;

create or replace function public.post_material_message(p_request uuid, p_body text, p_internal boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.material_requests; v_staff boolean; v_msg uuid;
begin
  select * into v from public.material_requests where id = p_request for update;
  if not found then raise exception 'Solicitação inexistente' using errcode = 'P0002'; end if;
  v_staff := authz.can_manage_material_requests();
  if not v_staff and not authz.is_request_member(p_request) then raise exception 'Sem acesso à solicitação' using errcode = '42501'; end if;
  if coalesce(p_internal, false) and not v_staff then raise exception 'Somente a franqueadora registra notas internas' using errcode = '42501'; end if;
  if not v_staff and v.status in ('recusada', 'cancelada') then raise exception 'Solicitação encerrada: abra uma nova solicitação' using errcode = '22023'; end if;
  insert into public.material_request_messages(request_id, author_id, body, internal) values (p_request, auth.uid(), trim(p_body), coalesce(p_internal, false)) returning id into v_msg;
  if v_staff and not coalesce(p_internal, false) then
    perform authz.notify_material_franchise(p_request, 'msg:' || v_msg, 'Resposta na solicitação #' || v.number, p_body);
  elsif not v_staff then
    perform authz.notify_material_staff(p_request, 'msg:' || v_msg, 'Nova mensagem na solicitação #' || v.number);
  end if;
  return v_msg;
end $$;

create or replace function public.change_material_request_status(p_request uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.material_requests; v_staff boolean; v_label text;
begin
  if p_status not in ('em_analise', 'aguardando_informacoes', 'em_producao', 'entregue', 'recusada', 'cancelada') then raise exception 'Status inválido' using errcode = '22023'; end if;
  select * into v from public.material_requests where id = p_request for update;
  if not found then raise exception 'Solicitação inexistente' using errcode = 'P0002'; end if;
  v_staff := authz.can_manage_material_requests();
  if not v_staff then
    if not authz.is_request_member(p_request) then raise exception 'Sem acesso à solicitação' using errcode = '42501'; end if;
    if p_status <> 'cancelada' then raise exception 'A franquia só pode cancelar a solicitação' using errcode = '42501'; end if;
    if v.status not in ('nova', 'em_analise', 'aguardando_informacoes') then raise exception 'Esta solicitação já está em produção ou encerrada' using errcode = '22023'; end if;
  elsif p_status = 'cancelada' then
    raise exception 'Somente a franquia cancela; use "recusada" com a justificativa' using errcode = '22023';
  end if;
  if v.status = p_status then raise exception 'A solicitação já está nesse status' using errcode = '22023'; end if;
  if v.status in ('recusada', 'cancelada') then raise exception 'Solicitação encerrada' using errcode = '22023'; end if;
  if p_status in ('recusada', 'aguardando_informacoes') and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Informe o motivo ou o que falta' using errcode = '22023'; end if;
  if p_status = 'entregue' and not exists (select 1 from public.material_request_files where request_id = p_request and role = 'deliverable') then
    raise exception 'Anexe ao menos um arquivo de entrega antes de concluir' using errcode = '22023';
  end if;
  update public.material_requests set status = p_status, status_changed_at = now(), delivered_at = case when p_status = 'entregue' then now() else delivered_at end where id = p_request;
  insert into public.material_request_messages(request_id, author_id, body, status_to)
  values (p_request, auth.uid(), coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Status atualizado.'), p_status);
  v_label := case p_status when 'em_analise' then 'em análise' when 'aguardando_informacoes' then 'aguardando informações' when 'em_producao' then 'em produção'
    when 'entregue' then 'entregue' when 'recusada' then 'recusada' else 'cancelada' end;
  if v_staff then
    perform authz.notify_material_franchise(p_request, 'status:' || p_status || ':' || extract(epoch from clock_timestamp())::bigint,
      'Solicitação #' || v.number || ': ' || v_label, coalesce(p_note, ''));
  else
    perform authz.notify_material_staff(p_request, 'status:cancelada', 'Solicitação #' || v.number || ' cancelada pela franquia');
  end if;
end $$;

create or replace function public.add_material_request_file(p_request uuid, p_role text, p_path text, p_file_name text, p_mime text, p_size bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.material_requests; v_staff boolean; v_id uuid;
begin
  if p_role not in ('reference', 'deliverable') then raise exception 'Tipo de arquivo inválido' using errcode = '22023'; end if;
  select * into v from public.material_requests where id = p_request for update;
  if not found then raise exception 'Solicitação inexistente' using errcode = 'P0002'; end if;
  v_staff := authz.can_manage_material_requests();
  if not v_staff and not authz.is_request_member(p_request) then raise exception 'Sem acesso à solicitação' using errcode = '42501'; end if;
  if p_role = 'deliverable' and not v_staff then raise exception 'Somente a franqueadora anexa entregas' using errcode = '42501'; end if;
  if v.status in ('recusada', 'cancelada') then raise exception 'Solicitação encerrada' using errcode = '22023'; end if;
  if not v_staff and v.status = 'entregue' then raise exception 'Solicitação entregue: envie uma mensagem ou abra uma nova' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'material-requests' and o.name = p_path) then raise exception 'Arquivo não encontrado' using errcode = 'P0002'; end if;
  insert into public.material_request_files(request_id, role, storage_path, file_name, mime, size_bytes)
  values (p_request, p_role, p_path, left(p_file_name, 200), p_mime, p_size) returning id into v_id;
  return v_id;
end $$;

revoke all on function public.create_material_request(uuid, text, text, text, text, date), public.post_material_message(uuid, text, boolean),
  public.change_material_request_status(uuid, text, text), public.add_material_request_file(uuid, text, text, text, text, bigint) from public, anon;
grant execute on function public.create_material_request(uuid, text, text, text, text, date), public.post_material_message(uuid, text, boolean),
  public.change_material_request_status(uuid, text, text), public.add_material_request_file(uuid, text, text, text, text, bigint) to authenticated;

-- Storage privado: {request_id}/{uuid}/{arquivo}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('material-requests', 'material-requests', false, 104857600, array['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'])
on conflict (id) do nothing;

create policy material_objects_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'material-requests' and (
    authz.is_request_member(nullif(split_part(name, '/', 1), '')::uuid) or authz.can_manage_material_requests()
  )
);
create policy material_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'material-requests' and exists (
    select 1 from public.material_request_files f where f.storage_path = storage.objects.name
      and (authz.is_request_member(f.request_id) or authz.can_manage_material_requests())
  )
);
