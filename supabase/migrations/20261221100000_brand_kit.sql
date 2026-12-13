-- P9 · Brand Kit (Marketing): central de identidade visual, ativos e referências de marca da rede.
-- Convive com o "Brand Kit" do Studio (brand_kit_versions: cores/fontes/logos aprovados para o editor): aquele é configuração do Studio;
-- este é a biblioteca de ativos. O Studio lê daqui só o que for marcado como referência de IA (brand_kit_ai_references).
-- Publicação e aprovação são exclusivas da franqueadora (content.publish). Importação idempotente por catálogo + SHA-256.

-- ------------------------------------------------------------------ categorias
create table public.brand_kit_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (length(trim(name)) between 2 and 80),
  description text check (description is null or length(description) <= 500),
  parent_id uuid references public.brand_kit_categories(id) on delete restrict,
  icon text check (icon is null or length(icon) <= 40),
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index brand_kit_categories_parent_idx on public.brand_kit_categories(parent_id, sort_order);
create trigger brand_kit_categories_updated before update on public.brand_kit_categories for each row execute function authz.set_updated_at();

insert into public.brand_kit_categories(slug, name, description, icon, sort_order) values
  ('brand_book', 'Brand Book', 'Documento oficial da marca, em PDF e em páginas individuais.', 'book-open', 10),
  ('logotipos', 'Logotipos', 'Versões Dark, Light e ícone, em PNG e WebP transparentes.', 'badge', 20),
  ('mascote', 'Mascote', 'Referências oficiais do personagem, expressões e versões.', 'smile', 30),
  ('identidade_visual', 'Identidade visual', 'Paleta, tipografia e universo gráfico.', 'palette', 40),
  ('campanhas', 'Campanhas', 'Referências de comunicação e acervo histórico de artes.', 'megaphone', 50),
  ('franquias', 'Franquias', 'Materiais comerciais aprovados para captação de franqueados.', 'store', 60),
  ('banco_imagens', 'Banco de imagens', 'Biblioteca fotográfica oficial (em desenvolvimento).', 'image', 70),
  ('templates', 'Templates', 'Modelos publicitários editáveis (em desenvolvimento).', 'layout-template', 80),
  ('digital', 'Marketing Studio e digital', 'Tokens e referências técnicas para produto e IA.', 'cpu', 90),
  ('documentacao', 'Documentação', 'Catálogos e guias do kit.', 'file-text', 95),
  ('pendencias', 'Em desenvolvimento', 'Materiais previstos que ainda não têm arquivo aprovado.', 'hourglass', 99);
insert into public.brand_kit_categories(slug, name, parent_id, sort_order)
select v.slug, v.name, (select id from public.brand_kit_categories where slug = 'banco_imagens'), v.ord
from (values ('carnes_bovinas', 'Carnes bovinas', 10), ('carnes_suinas', 'Carnes suínas', 20), ('aves', 'Aves', 30),
  ('carnes_preparadas', 'Carnes preparadas', 40), ('kits_combos', 'Kits e combos', 50), ('lifestyle', 'Lifestyle', 60)) v(slug, name, ord);
insert into public.brand_kit_categories(slug, name, parent_id, sort_order)
select v.slug, v.name, (select id from public.brand_kit_categories where slug = 'templates'), v.ord
from (values ('tpl_feed', 'Feed', 10), ('tpl_stories', 'Stories', 20), ('tpl_carrosseis', 'Carrosséis', 30), ('tpl_ofertas', 'Ofertas', 40),
  ('tpl_banners', 'Banners', 50), ('tpl_institucional', 'Campanhas institucionais', 60), ('tpl_parceiros', 'Captação de parceiros', 70),
  ('tpl_franqueados', 'Captação de franqueados', 80)) v(slug, name, ord);

-- ------------------------------------------------------------------ ativos
create table public.brand_kit_assets (
  id uuid primary key default gen_random_uuid(),
  catalog_id text unique,                      -- id estável do catálogo oficial (idempotência da importação)
  category_id uuid not null references public.brand_kit_categories(id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 160),
  description text check (description is null or length(description) <= 1500),
  slug text check (slug is null or slug ~ '^[a-z0-9_-]{1,120}$'),
  asset_type text not null default 'image' check (asset_type in ('image', 'pdf', 'presentation', 'vector', 'document', 'data', 'placeholder')),
  storage_path text,                           -- null só em itens "em desenvolvimento" (sem arquivo ainda)
  thumbnail_path text,
  mime_type text,
  file_size bigint check (file_size is null or (file_size > 0 and file_size <= 104857600)),
  width int check (width is null or width > 0),
  height int check (height is null or height > 0),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'historical_reference', 'in_development', 'archived')),
  visibility text not null default 'hidden' check (visibility in ('hidden', 'franchisor', 'franchisees')),
  version int not null default 1 check (version >= 1),
  source text check (source is null or length(source) <= 300),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  is_featured boolean not null default false,
  ai_reference_enabled boolean not null default false,
  carousel_group_id text check (carousel_group_id is null or length(carousel_group_id) <= 120),
  carousel_position int check (carousel_position is null or carousel_position >= 0),
  sort_order int not null default 100,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((storage_path is null) = (asset_type = 'placeholder')),
  check (storage_path is null or (storage_path not like '%..%' and storage_path not like '/%')),
  check (not ai_reference_enabled or status in ('approved', 'historical_reference'))
);
create index brand_kit_assets_cat_idx on public.brand_kit_assets(category_id, status, sort_order);
create index brand_kit_assets_vis_idx on public.brand_kit_assets(visibility, status);
create index brand_kit_assets_tags_idx on public.brand_kit_assets using gin (tags);
create index brand_kit_assets_sha_idx on public.brand_kit_assets(sha256) where sha256 is not null;
create index brand_kit_assets_carousel_idx on public.brand_kit_assets(carousel_group_id, carousel_position) where carousel_group_id is not null;
create index brand_kit_assets_featured_idx on public.brand_kit_assets(is_featured) where is_featured;
create index brand_kit_assets_meta_idx on public.brand_kit_assets using gin (metadata jsonb_path_ops);
create trigger brand_kit_assets_updated before update on public.brand_kit_assets for each row execute function authz.set_updated_at();

create table public.brand_kit_asset_versions (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.brand_kit_assets(id) on delete cascade,
  version int not null,
  storage_path text,
  sha256 text,
  file_size bigint,
  change_description text check (change_description is null or length(change_description) <= 500),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (asset_id, version)
);

create table public.brand_kit_activity_logs (
  id bigint generated always as identity primary key,
  asset_id uuid references public.brand_kit_assets(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null default auth.uid(),
  action text not null check (length(action) <= 40),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index brand_kit_activity_asset_idx on public.brand_kit_activity_logs(asset_id, created_at desc);
create index brand_kit_activity_time_idx on public.brand_kit_activity_logs(created_at desc);

-- versão 1 e registro de atividade acompanham o ativo (a exclusão do ativo preserva o log com asset_id nulo)
create or replace function authz.brand_kit_asset_trail() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.brand_kit_asset_versions(asset_id, version, storage_path, sha256, file_size, change_description)
    values (new.id, new.version, new.storage_path, new.sha256, new.file_size, 'Versão inicial');
    insert into public.brand_kit_activity_logs(asset_id, action, metadata) values (new.id, 'created', jsonb_build_object('title', new.title, 'status', new.status));
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      insert into public.brand_kit_activity_logs(asset_id, action, metadata) values (new.id, 'status', jsonb_build_object('de', old.status, 'para', new.status));
    end if;
    if new.visibility is distinct from old.visibility then
      insert into public.brand_kit_activity_logs(asset_id, action, metadata) values (new.id, 'visibility', jsonb_build_object('de', old.visibility, 'para', new.visibility));
    end if;
    if new.ai_reference_enabled is distinct from old.ai_reference_enabled then
      insert into public.brand_kit_activity_logs(asset_id, action, metadata) values (new.id, 'ai_reference', jsonb_build_object('para', new.ai_reference_enabled));
    end if;
    if new.title is distinct from old.title or new.description is distinct from old.description or new.category_id is distinct from old.category_id
       or new.tags is distinct from old.tags or new.sort_order is distinct from old.sort_order or new.is_featured is distinct from old.is_featured then
      insert into public.brand_kit_activity_logs(asset_id, action, metadata) values (new.id, 'edited', jsonb_build_object('title', new.title));
    end if;
  end if;
  return null;
end $$;
create trigger brand_kit_assets_trail after insert or update on public.brand_kit_assets for each row execute function authz.brand_kit_asset_trail();

-- ------------------------------------------------------------------ autorização
-- Franqueadora (content.edit/publish) vê tudo; demais só o que foi liberado e aprovado para o seu perfil.
create or replace function authz.brand_kit_asset_visible(p_status text, p_visibility text) returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.can_manage_content()
    or (p_status in ('approved', 'historical_reference', 'in_development')
        and ((p_visibility = 'franchisees' and authz.is_active_user()) or (p_visibility = 'franchisor' and authz.is_network_staff())))
$$;
revoke all on function authz.brand_kit_asset_visible(text, text) from public;
grant execute on function authz.brand_kit_asset_visible(text, text) to authenticated;

alter table public.brand_kit_categories enable row level security;
alter table public.brand_kit_assets enable row level security;
alter table public.brand_kit_asset_versions enable row level security;
alter table public.brand_kit_activity_logs enable row level security;

create policy brand_kit_categories_select on public.brand_kit_categories for select to authenticated using ((select authz.is_active_user()));
create policy brand_kit_categories_write on public.brand_kit_categories for all to authenticated
  using ((select authz.has_permission('content.publish'))) with check ((select authz.has_permission('content.publish')));

create policy brand_kit_assets_select on public.brand_kit_assets for select to authenticated using (authz.brand_kit_asset_visible(status, visibility));
-- edição: só a franqueadora; o que publica/aprova passa pelas RPCs (colunas protegidas por grant)
create policy brand_kit_assets_insert on public.brand_kit_assets for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and visibility = 'hidden' and status in ('draft', 'in_review', 'in_development') and not ai_reference_enabled);
create policy brand_kit_assets_update on public.brand_kit_assets for update to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));

create policy brand_kit_versions_select on public.brand_kit_asset_versions for select to authenticated using ((select authz.can_manage_content()));
create policy brand_kit_activity_select on public.brand_kit_activity_logs for select to authenticated using ((select authz.can_manage_content()));

grant select on public.brand_kit_categories, public.brand_kit_assets, public.brand_kit_asset_versions, public.brand_kit_activity_logs to authenticated;
grant insert, update, delete on public.brand_kit_categories to authenticated;
grant insert (catalog_id, category_id, title, description, slug, asset_type, storage_path, thumbnail_path, mime_type, file_size, width, height, tags, status, visibility, source, sha256,
  is_featured, carousel_group_id, carousel_position, sort_order, metadata) on public.brand_kit_assets to authenticated;
grant update (category_id, title, description, slug, tags, is_featured, sort_order, carousel_group_id, carousel_position, thumbnail_path, metadata) on public.brand_kit_assets to authenticated;
grant all on public.brand_kit_categories, public.brand_kit_assets, public.brand_kit_asset_versions, public.brand_kit_activity_logs to service_role;

-- ------------------------------------------------------------------ operações privilegiadas (franqueadora com content.publish)
create or replace function public.set_brand_kit_status(p_ids uuid[], p_status text, p_visibility text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão para aprovar e publicar' using errcode = '42501'; end if;
  if p_status not in ('draft', 'in_review', 'approved', 'historical_reference', 'in_development', 'archived') then raise exception 'Status inválido' using errcode = '22023'; end if;
  if p_visibility is not null and p_visibility not in ('hidden', 'franchisor', 'franchisees') then raise exception 'Visibilidade inválida' using errcode = '22023'; end if;
  if p_status = 'archived' then
    update public.brand_kit_assets set status = 'archived', visibility = 'hidden', ai_reference_enabled = false, is_featured = false where id = any(p_ids);
  else
    update public.brand_kit_assets set status = p_status, visibility = coalesce(p_visibility, visibility),
      ai_reference_enabled = ai_reference_enabled and p_status in ('approved', 'historical_reference'),
      approved_by = case when p_status in ('approved', 'historical_reference') then auth.uid() else approved_by end,
      approved_at = case when p_status in ('approved', 'historical_reference') then now() else approved_at end
    where id = any(p_ids) and (asset_type <> 'placeholder' or p_status in ('in_development', 'draft', 'archived'));
  end if;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.set_brand_kit_ai_reference(p_ids uuid[], p_enabled boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.brand_kit_assets set ai_reference_enabled = p_enabled
  where id = any(p_ids) and storage_path is not null and (not p_enabled or status in ('approved', 'historical_reference'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Substitui o arquivo de um ativo gerando nova versão; volta para revisão (nova aprovação) e preserva o histórico.
create or replace function public.replace_brand_kit_asset(p_asset uuid, p_storage_path text, p_thumbnail_path text, p_sha256 text, p_size bigint,
  p_mime text, p_width int, p_height int, p_note text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_next int;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_storage_path is null or p_storage_path like '%..%' or p_storage_path like '/%' then raise exception 'Caminho inválido' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'brand-kit' and o.name = p_storage_path) then raise exception 'Arquivo não encontrado' using errcode = 'P0002'; end if;
  select version + 1 into v_next from public.brand_kit_assets where id = p_asset for update;
  if not found then raise exception 'Ativo inexistente' using errcode = 'P0002'; end if;
  update public.brand_kit_assets set version = v_next, storage_path = p_storage_path, thumbnail_path = p_thumbnail_path, sha256 = p_sha256, file_size = p_size,
    mime_type = p_mime, width = p_width, height = p_height, asset_type = case when asset_type = 'placeholder' then 'image' else asset_type end,
    status = 'in_review', visibility = 'hidden', ai_reference_enabled = false, approved_by = null, approved_at = null where id = p_asset;
  insert into public.brand_kit_asset_versions(asset_id, version, storage_path, sha256, file_size, change_description)
  values (p_asset, v_next, p_storage_path, p_sha256, p_size, left(p_note, 500));
  insert into public.brand_kit_activity_logs(asset_id, action, metadata) values (p_asset, 'replaced', jsonb_build_object('version', v_next));
  return v_next;
end $$;

create or replace function public.delete_brand_kit_asset(p_asset uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if not exists (select 1 from public.brand_kit_assets where id = p_asset and status in ('archived', 'draft')) then
    raise exception 'Só é possível excluir itens arquivados ou em rascunho' using errcode = '22023';
  end if;
  insert into public.brand_kit_activity_logs(asset_id, action, metadata) select null, 'deleted', jsonb_build_object('title', title, 'catalog_id', catalog_id) from public.brand_kit_assets where id = p_asset;
  delete from public.brand_kit_assets where id = p_asset;
end $$;

-- Importação idempotente: mesmo catalog_id + mesmo SHA = nada a fazer; SHA diferente = nova versão; novo = cria (sempre oculto e a aprovar).
create or replace function public.import_brand_kit_asset(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cat uuid; v_old public.brand_kit_assets; v_id uuid;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select id into v_cat from public.brand_kit_categories where slug = p ->> 'category';
  if v_cat is null then raise exception 'Categoria desconhecida: %', p ->> 'category' using errcode = '22023'; end if;
  select * into v_old from public.brand_kit_assets where catalog_id = p ->> 'catalog_id';
  if found then
    if v_old.sha256 is not distinct from (p ->> 'sha256') then return jsonb_build_object('id', v_old.id, 'action', 'skipped'); end if;
    perform public.replace_brand_kit_asset(v_old.id, p ->> 'storage_path', p ->> 'thumbnail_path', p ->> 'sha256', (p ->> 'file_size')::bigint, p ->> 'mime_type',
      (p ->> 'width')::int, (p ->> 'height')::int, 'Atualizado pela importação do catálogo');
    return jsonb_build_object('id', v_old.id, 'action', 'versioned');
  end if;
  insert into public.brand_kit_assets(catalog_id, category_id, title, description, asset_type, storage_path, thumbnail_path, mime_type, file_size, width, height, tags,
    status, visibility, source, sha256, carousel_group_id, carousel_position, sort_order, metadata)
  values (p ->> 'catalog_id', v_cat, left(p ->> 'title', 160), nullif(p ->> 'description', ''), coalesce(p ->> 'asset_type', 'image'), p ->> 'storage_path', p ->> 'thumbnail_path',
    p ->> 'mime_type', (p ->> 'file_size')::bigint, (p ->> 'width')::int, (p ->> 'height')::int,
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p -> 'tags', '[]'::jsonb)) x), '{}'),
    case when p ->> 'asset_type' = 'placeholder' then 'in_development' else 'in_review' end, 'hidden', left(p ->> 'source', 300), p ->> 'sha256',
    p ->> 'carousel_group_id', (p ->> 'carousel_position')::int, coalesce((p ->> 'sort_order')::int, 100), coalesce(p -> 'metadata', '{}'::jsonb))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'action', 'created');
end $$;

-- Referências de marca para o motor de geração do Studio: só ativos aprovados e marcados pela franqueadora para uso de IA.
-- Executa com os direitos de quem chama (RLS); a Edge Function do Studio usa a chave de serviço no servidor.
create or replace function public.brand_kit_ai_references(p_category_slugs text[] default null)
returns table (id uuid, title text, category_slug text, storage_path text, mime_type text, width int, height int, tags text[], metadata jsonb)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.title, c.slug, a.storage_path, a.mime_type, a.width, a.height, a.tags, a.metadata
  from public.brand_kit_assets a join public.brand_kit_categories c on c.id = a.category_id
  where a.ai_reference_enabled and a.storage_path is not null and a.status in ('approved', 'historical_reference') and a.visibility <> 'hidden'
    and (p_category_slugs is null or c.slug = any(p_category_slugs))
  order by c.sort_order, a.sort_order, a.title
$$;

revoke all on function public.set_brand_kit_status(uuid[], text, text), public.set_brand_kit_ai_reference(uuid[], boolean), public.replace_brand_kit_asset(uuid, text, text, text, bigint, text, int, int, text),
  public.delete_brand_kit_asset(uuid), public.import_brand_kit_asset(jsonb), public.brand_kit_ai_references(text[]) from public, anon;
grant execute on function public.set_brand_kit_status(uuid[], text, text), public.set_brand_kit_ai_reference(uuid[], boolean), public.replace_brand_kit_asset(uuid, text, text, text, bigint, text, int, int, text),
  public.delete_brand_kit_asset(uuid), public.import_brand_kit_asset(jsonb), public.brand_kit_ai_references(text[]) to authenticated, service_role;

-- downloads do Brand Kit entram no registro de uso
alter table public.download_events drop constraint download_events_content_type_check;
alter table public.download_events add constraint download_events_content_type_check
  check (content_type in ('document_version', 'campaign_asset', 'gallery_item', 'brand_kit_asset'));
drop policy download_events_insert on public.download_events;
create policy download_events_insert on public.download_events for insert to authenticated with check (
  user_id = (select auth.uid()) and (
    (content_type = 'document_version' and exists (select 1 from public.document_versions v where v.id = content_id))
    or (content_type = 'campaign_asset' and exists (select 1 from public.campaign_assets a where a.id = content_id))
    or (content_type = 'gallery_item' and exists (select 1 from public.gallery_items g where g.id = content_id))
    or (content_type = 'brand_kit_asset' and exists (select 1 from public.brand_kit_assets b where b.id = content_id))
  )
);

-- ------------------------------------------------------------------ Storage privado
-- files/{sha256}/{arquivo}: um arquivo por conteúdo (duplicatas do catálogo compartilham o mesmo objeto); thumbs/{sha256}.webp
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-kit', 'brand-kit', false, 104857600, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/json', 'text/markdown', 'text/css', 'application/zip'])
on conflict (id) do nothing;

create policy brand_kit_objects_read on storage.objects for select to authenticated using (
  bucket_id = 'brand-kit' and (
    authz.can_manage_content()
    or exists (select 1 from public.brand_kit_assets a where (a.storage_path = storage.objects.name or a.thumbnail_path = storage.objects.name)
               and authz.brand_kit_asset_visible(a.status, a.visibility))
  )
);
create policy brand_kit_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'brand-kit' and authz.has_permission('content.edit'));
create policy brand_kit_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'brand-kit' and authz.has_permission('content.publish'));
