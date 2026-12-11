-- P5 · Marketing Studio (FR-05): Brand Kit versionado, templates oficiais com campos editáveis, projetos com
-- composição (JSON v1), versões imutáveis, revisão humana, exportação registrada e IA visual com limites internos.
-- Princípios:
--  * a composição salva é a fonte de verdade; a exportação é renderizada no servidor (Edge Function studio-export);
--  * template oficial só exporta sem aprovação se a composição for conforme à versão do template (campos permitidos);
--    qualquer alteração fora deles converte o projeto em criação livre (gatilho), que exige aprovação da versão;
--  * a aprovação referencia uma versão imutável (hash); edição posterior volta o projeto a rascunho;
--  * nenhuma geração de IA aprova a própria saída; o revisor não pode ser o autor.

-- ---------------------------------------------------------------- permissões
insert into public.permissions(key, description) values ('studio.review', 'Revisar e aprovar criações do Marketing Studio')
on conflict (key) do nothing;
insert into public.role_permissions(role_id, permission_key)
select r.id, 'studio.review' from public.roles r where r.key = 'superadmin'
on conflict do nothing;

alter table public.content_audiences drop constraint content_audiences_content_type_check;
alter table public.content_audiences add constraint content_audiences_content_type_check
  check (content_type in ('banner', 'document', 'campaign', 'feed_post', 'course', 'article', 'template'));
drop policy content_audiences_all on public.content_audiences;
create policy content_audiences_all on public.content_audiences for all to authenticated
  using (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post', 'template') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
    or (content_type = 'article' and (select authz.has_permission('ai.configure')))
  )
  with check (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post', 'template') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
    or (content_type = 'article' and (select authz.has_permission('ai.configure')))
  );

-- Composição: verificação estrutural mínima no banco (a validação completa roda no módulo compartilhado).
create or replace function authz.studio_comp_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
    and (p ->> 'v') = '1'
    and jsonb_typeof(p -> 'layers') = 'array'
    and jsonb_array_length(p -> 'layers') <= 60
    and coalesce((p ->> 'width')::int, 0) between 200 and 4000
    and coalesce((p ->> 'height')::int, 0) between 200 and 4000
    and octet_length(p::text) <= 200000
$$;

create or replace function authz.studio_hash(p jsonb) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p::text, 'UTF8')), 'hex')
$$;

-- ---------------------------------------------------------------- configuração da IA visual (linha única)
create table public.studio_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,                         -- desligado até homologação e autorização
  provider text not null default 'gemini' check (provider in ('gemini')),
  image_model text not null default 'gemini-nano-banana-3' check (length(image_model) between 2 and 80),
  image_size text not null default '1K' check (image_size in ('1K', '2K')),
  price_per_image_usd numeric(10, 4) not null default 0 check (price_per_image_usd >= 0),
  monthly_budget_usd numeric(10, 2) not null default 30 check (monthly_budget_usd >= 0),
  user_daily_generations int not null default 20 check (user_daily_generations between 1 and 500),
  background_removal_verified boolean not null default false,     -- só anunciar depois de validar com a conta real
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.studio_settings default values;
create trigger studio_settings_updated before update on public.studio_settings for each row execute function authz.set_updated_at();
create trigger studio_settings_audit after update on public.studio_settings for each row execute function authz.audit_row();
alter table public.studio_settings enable row level security;
create policy studio_settings_select on public.studio_settings for select to authenticated using ((select authz.has_permission('ai.configure')));
create policy studio_settings_update on public.studio_settings for update to authenticated
  using ((select authz.has_permission('ai.configure'))) with check ((select authz.has_permission('ai.configure')));
grant select on public.studio_settings to authenticated;
grant update (enabled, image_model, image_size, price_per_image_usd, monthly_budget_usd, user_daily_generations) on public.studio_settings to authenticated;
grant all on public.studio_settings to service_role;

create or replace function authz.studio_settings_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  if new.enabled and new.price_per_image_usd = 0 then
    raise exception 'Informe o preço por imagem antes de ligar a IA visual' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger studio_settings_stamp before update on public.studio_settings for each row execute function authz.studio_settings_stamp();

-- ---------------------------------------------------------------- Brand Kit versionado
create table public.brand_kit_versions (
  id uuid primary key default gen_random_uuid(),
  version int,                                                   -- atribuída ao publicar
  colors jsonb not null default '[]' check (jsonb_typeof(colors) = 'array' and jsonb_array_length(colors) <= 24),
  fonts text[] not null default array['Inter', 'Nunito'] check (fonts <@ array['Inter', 'Nunito']),
  logos jsonb not null default '[]' check (jsonb_typeof(logos) = 'array' and jsonb_array_length(logos) <= 12),
  mandatory_text text check (mandatory_text is null or length(mandatory_text) <= 300),
  notes text check (notes is null or length(notes) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (version),
  check ((status = 'published') = (version is not null and published_at is not null))
);
create unique index brand_kit_one_draft on public.brand_kit_versions((true)) where status = 'draft';
create trigger brand_kit_updated before update on public.brand_kit_versions for each row execute function authz.set_updated_at();
create trigger brand_kit_audit after insert or update or delete on public.brand_kit_versions for each row execute function authz.audit_row();

create or replace function authz.brand_kit_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'published' then raise exception 'Versão publicada do Brand Kit é imutável' using errcode = '42501'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger brand_kit_immutable before update or delete on public.brand_kit_versions for each row execute function authz.brand_kit_immutable();

alter table public.brand_kit_versions enable row level security;
create policy brand_kit_select on public.brand_kit_versions for select to authenticated
  using ((status = 'published' and (select authz.is_active_user())) or (select authz.can_manage_content()));
create policy brand_kit_insert on public.brand_kit_versions for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and status = 'draft' and version is null);
create policy brand_kit_update on public.brand_kit_versions for update to authenticated
  using ((select authz.has_permission('content.edit')) and status = 'draft')
  with check ((select authz.has_permission('content.edit')) and status = 'draft');
create policy brand_kit_delete on public.brand_kit_versions for delete to authenticated
  using ((select authz.has_permission('content.edit')) and status = 'draft');
grant select, insert, delete on public.brand_kit_versions to authenticated;
grant update (colors, fonts, logos, mandatory_text, notes) on public.brand_kit_versions to authenticated;
grant all on public.brand_kit_versions to service_role;

create or replace function public.publish_brand_kit(p_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  perform 1 from public.brand_kit_versions where id = p_id and status = 'draft' for update;
  if not found then raise exception 'Rascunho do Brand Kit inexistente' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.brand_kit_versions where id = p_id and jsonb_array_length(logos) > 0) then
    raise exception 'Inclua ao menos um logotipo oficial' using errcode = '22023';
  end if;
  select coalesce(max(version), 0) + 1 into v from public.brand_kit_versions;
  -- o gatilho de imutabilidade só bloqueia versões já publicadas
  update public.brand_kit_versions set status = 'published', version = v, published_at = now(), published_by = auth.uid() where id = p_id;
  return v;
end $$;

-- ---------------------------------------------------------------- templates oficiais
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 2 and 120),
  description text check (description is null or length(description) <= 1000),
  campaign_id uuid references public.campaigns(id) on delete set null,
  draft_composition jsonb not null check (authz.studio_comp_ok(draft_composition)),
  draft_editable jsonb not null default '{}' check (jsonb_typeof(draft_editable) = 'object'),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  current_version_id uuid,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index templates_campaign_idx on public.templates(campaign_id) where campaign_id is not null;
create trigger templates_updated before update on public.templates for each row execute function authz.set_updated_at();
create trigger templates_audit after insert or update or delete on public.templates for each row execute function authz.audit_row();

create table public.template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id) on delete cascade,
  version int not null check (version >= 1),
  composition jsonb not null check (authz.studio_comp_ok(composition)),
  editable jsonb not null check (jsonb_typeof(editable) = 'object'),
  brand_kit_version_id uuid references public.brand_kit_versions(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (template_id, version)
);
alter table public.templates add constraint templates_current_version_fk foreign key (current_version_id) references public.template_versions(id);
create trigger template_versions_audit after insert or update or delete on public.template_versions for each row execute function authz.audit_row();

create or replace function authz.template_version_immutable() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'Versão de template é imutável' using errcode = '42501'; end $$;
create trigger template_versions_immutable before update on public.template_versions for each row execute function authz.template_version_immutable();

create or replace function authz.template_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.templates t where t.id = p_id and t.status = 'published' and t.current_version_id is not null)
     and authz.audience_matches('template', p_id)
$$;
revoke all on function authz.template_visible(uuid) from public;
grant execute on function authz.template_visible(uuid) to authenticated;

alter table public.templates enable row level security;
alter table public.template_versions enable row level security;
create policy templates_select on public.templates for select to authenticated
  using ((select authz.can_manage_content()) or authz.template_visible(id));
create policy templates_insert on public.templates for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and status = 'draft' and current_version_id is null);
create policy templates_update on public.templates for update to authenticated
  using ((select authz.has_permission('content.edit'))) with check ((select authz.has_permission('content.edit')));
create policy template_versions_select on public.template_versions for select to authenticated using (
  (select authz.can_manage_content())
  or exists (select 1 from public.templates t where t.id = template_id and t.current_version_id = template_versions.id and authz.template_visible(t.id))
);
grant select on public.templates, public.template_versions to authenticated;
grant insert on public.templates to authenticated;
grant update (title, description, campaign_id, draft_composition, draft_editable) on public.templates to authenticated;
grant all on public.templates, public.template_versions to service_role;

-- Publica o rascunho atual como nova versão imutável (exige Brand Kit publicado e audiência definida).
create or replace function public.publish_template(p_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare t public.templates; v int; vid uuid; kit uuid;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into t from public.templates where id = p_id for update;
  if not found or t.status = 'archived' then raise exception 'Template inexistente ou arquivado' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.content_audiences where content_type = 'template' and content_id = p_id) then
    raise exception 'Defina a audiência' using errcode = '22023';
  end if;
  if not exists (select 1 from jsonb_each(t.draft_editable)) then
    raise exception 'Marque ao menos um campo editável' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(t.draft_editable) k
             where not exists (select 1 from jsonb_array_elements(t.draft_composition -> 'layers') l where l ->> 'id' = k)) then
    raise exception 'Campo editável aponta para camada inexistente' using errcode = '22023';
  end if;
  select id into kit from public.brand_kit_versions where status = 'published' order by version desc limit 1;
  if kit is null then raise exception 'Publique o Brand Kit antes do template' using errcode = '22023'; end if;
  select coalesce(max(version), 0) + 1 into v from public.template_versions where template_id = p_id;
  insert into public.template_versions(template_id, version, composition, editable, brand_kit_version_id)
  values (p_id, v, t.draft_composition, t.draft_editable, kit) returning id into vid;
  update public.templates set status = 'published', current_version_id = vid where id = p_id;
  perform authz.notify_audience('template', p_id, 'template:' || vid::text, 'Novo template no Marketing Studio', t.title, '/portal/studio');
  return v;
end $$;

create or replace function public.archive_template(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.templates set status = 'archived' where id = p_id;
  if not found then raise exception 'Template inexistente' using errcode = 'P0002'; end if;
end $$;

-- Conformidade de uma composição com a versão do template: mesma tela e mesmas camadas, na mesma ordem;
-- só as propriedades liberadas podem mudar (texto: "text"; imagem: "src" e "crop"); limites de caracteres e
-- quebras manuais verificados aqui; quebra automática de linhas verificada também na exportação.
create or replace function authz.studio_conforms(p_template_version uuid, p_comp jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare tv public.template_versions; tl jsonb; pl jsonb; ed jsonb; allowed text[]; i int; n int; txt text;
begin
  select * into tv from public.template_versions where id = p_template_version;
  if not found then return false; end if;
  if (p_comp - 'layers') is distinct from (tv.composition - 'layers') then return false; end if;
  n := jsonb_array_length(tv.composition -> 'layers');
  if jsonb_array_length(p_comp -> 'layers') <> n then return false; end if;
  for i in 0 .. n - 1 loop
    tl := tv.composition -> 'layers' -> i;
    pl := p_comp -> 'layers' -> i;
    ed := tv.editable -> (tl ->> 'id');
    allowed := case
      when ed is null then array[]::text[]
      when tl ->> 'type' = 'text' then array['text']
      when tl ->> 'type' = 'image' and coalesce((ed ->> 'replace')::boolean, false) then array['src', 'crop']
      else array[]::text[] end;
    if (pl - allowed) is distinct from (tl - allowed) then return false; end if;
    if tl ->> 'type' = 'text' and ed is not null then
      txt := coalesce(pl ->> 'text', '');
      if length(trim(txt)) = 0 then return false; end if;
      if length(txt) > coalesce((ed ->> 'maxChars')::int, 200) then return false; end if;
      if array_length(string_to_array(txt, E'\n'), 1) > coalesce((ed ->> 'maxLines')::int, 3) then return false; end if;
    end if;
  end loop;
  return true;
end $$;
revoke all on function authz.studio_conforms(uuid, jsonb) from public;
grant execute on function authz.studio_conforms(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- projetos
create table public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  franchise_id uuid references public.franchises(id) on delete cascade,         -- null = equipe da franqueadora
  title text not null check (length(trim(title)) between 1 and 120),
  kind text not null check (kind in ('template', 'free')),
  template_version_id uuid references public.template_versions(id) on delete set null,
  composition jsonb not null check (authz.studio_comp_ok(composition)),
  content_hash text not null,
  status text not null default 'draft' check (status in ('draft', 'in_review', 'changes_requested', 'approved', 'rejected', 'revoked')),
  converted_at timestamptz,                                                     -- quando deixou de ser template conforme
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'free' or template_version_id is not null),
  check (kind = 'free' or status = 'draft')
);
create index studio_projects_owner_idx on public.studio_projects(owner_id, updated_at desc);
create index studio_projects_review_idx on public.studio_projects(status, updated_at) where status <> 'draft';
create trigger studio_projects_updated before update on public.studio_projects for each row execute function authz.set_updated_at();
create trigger studio_projects_audit after insert or update or delete on public.studio_projects for each row execute function authz.audit_row();

create table public.studio_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.studio_projects(id) on delete cascade,
  version int not null check (version >= 1),
  kind text not null check (kind in ('template', 'free')),
  composition jsonb not null check (authz.studio_comp_ok(composition)),
  content_hash text not null,
  reason text not null check (reason in ('submitted', 'exported')),
  preview_path text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (project_id, version)
);
create unique index studio_versions_hash on public.studio_versions(project_id, content_hash, reason);
create trigger studio_versions_audit after insert or update or delete on public.studio_versions for each row execute function authz.audit_row();
create or replace function authz.studio_version_immutable() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.composition is distinct from old.composition or new.content_hash is distinct from old.content_hash
     or new.project_id is distinct from old.project_id or new.version is distinct from old.version then
    raise exception 'Versão do projeto é imutável' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger studio_versions_immutable before update on public.studio_versions for each row execute function authz.studio_version_immutable();

create table public.studio_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.studio_projects(id) on delete cascade,
  version_id uuid not null references public.studio_versions(id) on delete cascade,
  decision text not null check (decision in ('approved', 'changes_requested', 'rejected', 'revoked')),
  note text check (note is null or length(note) <= 2000),
  reviewer_id uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (decision = 'approved' or length(trim(coalesce(note, ''))) >= 3)
);
create index studio_reviews_project_idx on public.studio_reviews(project_id, created_at desc);
create trigger studio_reviews_audit after insert or update or delete on public.studio_reviews for each row execute function authz.audit_row();

create table public.studio_exports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.studio_projects(id) on delete set null,
  version_id uuid references public.studio_versions(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  franchise_id uuid references public.franchises(id) on delete set null,
  kind text not null check (kind in ('template', 'free')),
  format text not null check (format in ('png', 'jpg')),
  width int not null, height int not null,
  storage_path text not null unique,
  size_bytes bigint not null,
  content_hash text not null,
  created_at timestamptz not null default now()
);
create index studio_exports_project_idx on public.studio_exports(project_id, created_at desc);
create trigger studio_exports_audit after insert or update or delete on public.studio_exports for each row execute function authz.audit_row();

-- Ativos do usuário (upload, gerados e editados por IA) em bucket privado: studio/{owner_id}/{uuid}.{ext}
create table public.studio_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  source text not null check (source in ('upload', 'generated', 'edited')),
  storage_path text not null unique,
  mime text not null check (mime in ('image/png', 'image/jpeg', 'image/webp')),
  width int check (width is null or width between 1 and 10000),
  height int check (height is null or height between 1 and 10000),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  generation_id uuid,
  created_at timestamptz not null default now(),
  check (storage_path like owner_id::text || '/%' and storage_path not like '%..%')
);
create index studio_assets_owner_idx on public.studio_assets(owner_id, created_at desc);

-- Gerações de IA visual: reserva atômica de limite/orçamento, resultado e custo (sem conteúdo de terceiros).
create table public.studio_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  project_id uuid references public.studio_projects(id) on delete set null,
  mode text not null check (mode in ('generate', 'edit', 'remove_background')),
  prompt text check (prompt is null or length(prompt) <= 4000),
  input_asset_id uuid references public.studio_assets(id) on delete set null,
  output_asset_id uuid references public.studio_assets(id) on delete set null,
  status text not null check (status in ('reserved', 'succeeded', 'failed')),
  model text,
  estimated_cost_usd numeric(12, 6) not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  latency_ms int,
  error text check (error is null or length(error) <= 500),
  provider_id text,
  correlation_id text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index studio_generations_user_idx on public.studio_generations(user_id, created_at desc);
create index studio_generations_month_idx on public.studio_generations(created_at);
alter table public.studio_assets add constraint studio_assets_generation_fk foreign key (generation_id) references public.studio_generations(id) on delete set null;

-- ---------------------------------------------------------------- autorização de projetos
-- Pode criar/editar no escopo informado? Franquia: studio.create na franquia ativa. Rede (null): papel de rede com aal2.
create or replace function authz.can_studio(p_franchise uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_franchise is null then authz.is_network_staff() and authz.has_permission('studio.create')
              else p_franchise in (select authz.my_franchise_ids()) and authz.has_permission('studio.create', p_franchise) end
$$;
create or replace function authz.can_review_studio() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_permission('studio.review')
$$;
revoke all on function authz.can_studio(uuid), authz.can_review_studio() from public;
grant execute on function authz.can_studio(uuid), authz.can_review_studio() to authenticated;

-- Gatilho de projeto: hash, conformidade do template, invalidação de aprovação e bloqueios por estado.
create or replace function authz.studio_project_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  new.content_hash := authz.studio_hash(new.composition);
  if tg_op = 'INSERT' then
    if new.kind = 'template' and not authz.studio_conforms(new.template_version_id, new.composition) then
      new.kind := 'free'; new.converted_at := now();
    end if;
    return new;
  end if;
  if new.owner_id is distinct from old.owner_id or new.franchise_id is distinct from old.franchise_id
     or new.template_version_id is distinct from old.template_version_id then
    raise exception 'Campos imutáveis do projeto' using errcode = '42501';
  end if;
  if new.content_hash is distinct from old.content_hash then
    if old.status = 'in_review' then raise exception 'Projeto em revisão: cancele o envio para editar' using errcode = '55000'; end if;
    if old.status in ('rejected', 'revoked') then raise exception 'Projeto encerrado: duplique para continuar' using errcode = '55000'; end if;
    if old.status = 'approved' then new.status := 'draft'; end if;      -- alteração material invalida a aprovação
    if old.status = 'changes_requested' then new.status := 'draft'; end if;
    if new.kind = 'template' and not authz.studio_conforms(new.template_version_id, new.composition) then
      new.kind := 'free'; new.converted_at := now();
    end if;
  end if;
  if old.kind = 'free' and new.kind = 'template' then
    raise exception 'Criação livre não volta a ser template' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger studio_projects_guard before insert or update on public.studio_projects for each row execute function authz.studio_project_guard();

alter table public.studio_projects enable row level security;
alter table public.studio_versions enable row level security;
alter table public.studio_reviews enable row level security;
alter table public.studio_exports enable row level security;
alter table public.studio_assets enable row level security;
alter table public.studio_generations enable row level security;

-- Dono com vínculo e permissão vigentes; revisores veem projetos enviados (nunca rascunhos privados).
create policy studio_projects_select on public.studio_projects for select to authenticated using (
  (owner_id = (select auth.uid()) and authz.can_studio(franchise_id))
  or (status <> 'draft' and (select authz.can_review_studio()))
);
create policy studio_projects_update on public.studio_projects for update to authenticated
  using (owner_id = (select auth.uid()) and authz.can_studio(franchise_id))
  with check (owner_id = (select auth.uid()) and authz.can_studio(franchise_id));
create policy studio_projects_delete on public.studio_projects for delete to authenticated
  using (owner_id = (select auth.uid()) and authz.can_studio(franchise_id) and status <> 'in_review');
grant select, delete on public.studio_projects to authenticated;
grant update (title, composition) on public.studio_projects to authenticated;

create policy studio_versions_select on public.studio_versions for select to authenticated using (
  exists (select 1 from public.studio_projects p where p.id = project_id
          and ((p.owner_id = (select auth.uid()) and authz.can_studio(p.franchise_id))
               or (reason = 'submitted' and (select authz.can_review_studio()))))
);
create policy studio_reviews_select on public.studio_reviews for select to authenticated using (
  (select authz.can_review_studio())
  or exists (select 1 from public.studio_projects p where p.id = project_id and p.owner_id = (select auth.uid()) and authz.can_studio(p.franchise_id))
);
create policy studio_exports_select on public.studio_exports for select to authenticated using (
  user_id = (select auth.uid()) or (select authz.can_review_studio())
);
create policy studio_assets_select on public.studio_assets for select to authenticated using (owner_id = (select auth.uid()));
create policy studio_assets_delete on public.studio_assets for delete to authenticated using (owner_id = (select auth.uid()));
create policy studio_generations_select on public.studio_generations for select to authenticated using (user_id = (select auth.uid()));
grant select on public.studio_versions, public.studio_reviews, public.studio_exports, public.studio_generations to authenticated;
grant select, delete on public.studio_assets to authenticated;
grant all on public.studio_projects, public.studio_versions, public.studio_reviews, public.studio_exports, public.studio_assets, public.studio_generations to service_role;

-- ---------------------------------------------------------------- RPCs de projeto (SECURITY DEFINER, validação explícita)
create or replace function public.studio_create_project(p_title text, p_franchise uuid, p_composition jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not authz.can_studio(p_franchise) then raise exception 'Sem permissão para criar projetos neste escopo' using errcode = '42501'; end if;
  if not authz.studio_comp_ok(p_composition) then raise exception 'Composição inválida' using errcode = '22023'; end if;
  insert into public.studio_projects(owner_id, franchise_id, title, kind, composition, content_hash)
  values (auth.uid(), p_franchise, p_title, 'free', p_composition, '') returning id into v;
  return v;
end $$;

create or replace function public.studio_create_from_template(p_template uuid, p_franchise uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.templates; tv public.template_versions; v uuid;
begin
  if not authz.can_studio(p_franchise) then raise exception 'Sem permissão para criar projetos neste escopo' using errcode = '42501'; end if;
  select * into t from public.templates where id = p_template;
  if not found or not (authz.template_visible(p_template) or authz.can_manage_content()) or t.current_version_id is null then
    raise exception 'Template indisponível' using errcode = 'P0002';
  end if;
  select * into tv from public.template_versions where id = t.current_version_id;
  insert into public.studio_projects(owner_id, franchise_id, title, kind, template_version_id, composition, content_hash)
  values (auth.uid(), p_franchise, t.title, 'template', tv.id, tv.composition, '') returning id into v;
  return v;
end $$;

create or replace function public.studio_duplicate(p_project uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.studio_projects; v uuid;
begin
  select * into p from public.studio_projects where id = p_project;
  if not found or p.owner_id <> auth.uid() or not authz.can_studio(p.franchise_id) then
    raise exception 'Projeto inexistente' using errcode = 'P0002';
  end if;
  insert into public.studio_projects(owner_id, franchise_id, title, kind, template_version_id, composition, content_hash)
  values (p.owner_id, p.franchise_id, left('Cópia de ' || p.title, 120), p.kind,
          case when p.kind = 'template' then p.template_version_id end, p.composition, '') returning id into v;
  return v;
end $$;

-- Converte explicitamente um template em criação livre (o editor pede confirmação antes de liberar camadas travadas).
create or replace function public.studio_convert_to_free(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.studio_projects set kind = 'free', converted_at = now()
  where id = p_project and owner_id = auth.uid() and authz.can_studio(franchise_id) and kind = 'template';
  if not found then raise exception 'Projeto inexistente ou já é criação livre' using errcode = 'P0002'; end if;
end $$;

-- Grava versão imutável (reutiliza a mesma versão para o mesmo hash e motivo). Uso interno.
create or replace function authz.studio_snapshot(p_project uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.studio_projects; v uuid; n int;
begin
  select * into p from public.studio_projects where id = p_project;
  select id into v from public.studio_versions where project_id = p_project and content_hash = p.content_hash and reason = p_reason;
  if v is not null then return v; end if;
  select coalesce(max(version), 0) + 1 into n from public.studio_versions where project_id = p_project;
  insert into public.studio_versions(project_id, version, kind, composition, content_hash, reason, created_by)
  values (p_project, n, p.kind, p.composition, p.content_hash, p_reason, auth.uid()) returning id into v;
  return v;
end $$;
revoke all on function authz.studio_snapshot(uuid, text) from public;

-- Envia a criação livre para revisão: congela a versão e avisa os revisores.
create or replace function public.studio_submit(p_project uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.studio_projects; v uuid; r record;
begin
  select * into p from public.studio_projects where id = p_project for update;
  if not found or p.owner_id <> auth.uid() or not authz.can_studio(p.franchise_id) then
    raise exception 'Projeto inexistente' using errcode = 'P0002';
  end if;
  if p.kind <> 'free' then raise exception 'Template conforme não precisa de aprovação' using errcode = '22023'; end if;
  if p.status not in ('draft', 'changes_requested') then raise exception 'Projeto não pode ser enviado neste estado' using errcode = '55000'; end if;
  if jsonb_array_length(p.composition -> 'layers') = 0 then raise exception 'Projeto vazio' using errcode = '22023'; end if;
  v := authz.studio_snapshot(p_project, 'submitted');
  update public.studio_projects set status = 'in_review' where id = p_project;
  for r in
    select distinct m.user_id from public.memberships m
    join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'studio.review'
    where m.status = 'active' and m.user_id <> p.owner_id
  loop
    perform authz.notify(r.user_id, 'studio_submit:' || v::text, 'Criação enviada para revisão', p.title, '/admin/studio/aprovacoes?p=' || p_project::text);
  end loop;
  return v;
end $$;

create or replace function public.studio_cancel_submission(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.studio_projects set status = 'draft'
  where id = p_project and owner_id = auth.uid() and authz.can_studio(franchise_id) and status = 'in_review';
  if not found then raise exception 'Projeto não está em revisão' using errcode = '55000'; end if;
end $$;

-- Decisão humana sobre a versão enviada. O autor nunca revisa a própria criação.
create or replace function public.studio_review(p_project uuid, p_version uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.studio_projects; latest uuid; label text;
begin
  if not authz.can_review_studio() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'changes_requested', 'rejected') then raise exception 'Decisão inválida' using errcode = '22023'; end if;
  select * into p from public.studio_projects where id = p_project for update;
  if not found then raise exception 'Projeto inexistente' using errcode = 'P0002'; end if;
  if p.owner_id = auth.uid() then raise exception 'O autor não pode revisar a própria criação' using errcode = '42501'; end if;
  if p.status <> 'in_review' then raise exception 'Projeto não está em revisão' using errcode = '55000'; end if;
  select id into latest from public.studio_versions where project_id = p_project and reason = 'submitted' order by version desc limit 1;
  if latest is distinct from p_version then raise exception 'Versão desatualizada' using errcode = '55000'; end if;
  if (select content_hash from public.studio_versions where id = p_version) <> p.content_hash then
    raise exception 'A composição mudou desde o envio' using errcode = '55000';
  end if;
  insert into public.studio_reviews(project_id, version_id, decision, note) values (p_project, p_version, p_decision, nullif(trim(p_note), ''));
  update public.studio_projects set status = p_decision where id = p_project;
  label := case p_decision when 'approved' then 'Criação aprovada: exportação liberada'
                           when 'changes_requested' then 'Ajustes solicitados na sua criação' else 'Criação não aprovada' end;
  perform authz.notify(p.owner_id, 'studio_review:' || p_version::text || ':' || p_decision, label, p.title, '/portal/studio/' || p_project::text);
end $$;

create or replace function public.studio_revoke(p_project uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.studio_projects; v uuid;
begin
  if not authz.can_review_studio() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into p from public.studio_projects where id = p_project for update;
  if not found or p.status <> 'approved' then raise exception 'Somente criações aprovadas podem ser revogadas' using errcode = '55000'; end if;
  select id into v from public.studio_versions where project_id = p_project and reason = 'submitted' and content_hash = p.content_hash
  order by version desc limit 1;
  insert into public.studio_reviews(project_id, version_id, decision, note) values (p_project, v, 'revoked', p_note);
  update public.studio_projects set status = 'revoked' where id = p_project;
  perform authz.notify(p.owner_id, 'studio_revoke:' || v::text, 'Aprovação revogada: novas exportações bloqueadas', p.title, '/portal/studio/' || p_project::text);
end $$;

-- Exportação: decide se a composição atual pode ser exportada e devolve a versão a registrar (chamada pela Edge Function
-- com o JWT do usuário). Template conforme → versão "exported"; criação livre → versão aprovada com o mesmo hash.
create or replace function public.studio_export_check(p_project uuid)
returns table (version_id uuid, kind text, content_hash text, composition jsonb, franchise_id uuid)
language plpgsql security definer set search_path = '' as $$
declare p public.studio_projects; v uuid;
begin
  select * into p from public.studio_projects where id = p_project for update;
  if not found or p.owner_id <> auth.uid() or not authz.can_studio(p.franchise_id) then
    raise exception 'Projeto inexistente' using errcode = 'P0002';
  end if;
  if p.kind = 'template' then
    if not authz.studio_conforms(p.template_version_id, p.composition) then
      raise exception 'Composição fora dos campos permitidos' using errcode = '42501';
    end if;
    if not exists (select 1 from public.template_versions tv join public.templates t on t.id = tv.template_id
                   where tv.id = p.template_version_id and t.status = 'published') then
      raise exception 'Template arquivado: exportação indisponível' using errcode = '42501';
    end if;
    v := authz.studio_snapshot(p_project, 'exported');
  else
    if p.status <> 'approved' then raise exception 'Criação livre só pode ser exportada após aprovação' using errcode = '42501'; end if;
    select r.version_id into v from public.studio_reviews r join public.studio_versions sv on sv.id = r.version_id
    where r.project_id = p_project and r.decision = 'approved' and sv.content_hash = p.content_hash
    order by r.created_at desc limit 1;
    if v is null then raise exception 'Versão aprovada não corresponde à composição atual' using errcode = '42501'; end if;
  end if;
  return query select v, p.kind, p.content_hash, p.composition, p.franchise_id;
end $$;

-- Prévia de revisão: grava o caminho da prévia (somente service_role, após renderizar com marca de rascunho).
create or replace function public.studio_set_preview(p_version uuid, p_path text) returns void
language sql security definer set search_path = '' as $$
  update public.studio_versions set preview_path = p_path where id = p_version
$$;

-- Registro de ativo enviado pelo próprio usuário (o arquivo precisa existir no Storage na pasta dele).
create or replace function public.studio_register_upload(p_path text, p_mime text, p_size bigint, p_width int, p_height int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not exists (select 1 from public.memberships m join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'studio.create'
                 where m.user_id = auth.uid() and m.status = 'active') then
    raise exception 'Sem permissão' using errcode = '42501';
  end if;
  if p_path not like auth.uid()::text || '/%' or p_path like '%..%' then raise exception 'Caminho inválido' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'studio' and o.name = p_path) then
    raise exception 'Arquivo não encontrado no armazenamento' using errcode = 'P0002';
  end if;
  insert into public.studio_assets(owner_id, source, storage_path, mime, width, height, size_bytes)
  values (auth.uid(), 'upload', p_path, p_mime, p_width, p_height, p_size) returning id into v;
  return v;
end $$;

-- ---------------------------------------------------------------- orçamento atômico da IA visual (somente service_role)
create or replace function public.studio_reserve(p_user uuid, p_mode text, p_prompt text, p_project uuid, p_input uuid, p_correlation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.studio_settings; v_used int; v_month numeric; v_id uuid;
begin
  select * into s from public.studio_settings where id for update;
  if not s.enabled then raise exception 'IA visual desativada pela franqueadora' using errcode = 'P0001', hint = 'disabled'; end if;
  if p_mode = 'remove_background' and not s.background_removal_verified then
    raise exception 'Remoção de fundo ainda não validada' using errcode = 'P0001', hint = 'unavailable';
  end if;
  select count(*) into v_used from public.studio_generations g where g.user_id = p_user and g.status in ('reserved', 'succeeded')
    and g.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_used >= s.user_daily_generations then raise exception 'Limite diário de gerações atingido' using errcode = 'P0001', hint = 'daily_limit'; end if;
  select coalesce(sum(case when g.status = 'reserved' then g.estimated_cost_usd else g.cost_usd end), 0) into v_month
  from public.studio_generations g
  where g.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_month + s.price_per_image_usd > s.monthly_budget_usd then
    raise exception 'Orçamento mensal de IA visual atingido' using errcode = 'P0001', hint = 'budget';
  end if;
  insert into public.studio_generations(user_id, project_id, mode, prompt, input_asset_id, status, model, estimated_cost_usd, correlation_id)
  values (p_user, p_project, p_mode, left(p_prompt, 4000), p_input, 'reserved', s.image_model, s.price_per_image_usd, p_correlation)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.studio_finalize(p_generation uuid, p_status text, p_cost numeric, p_latency int, p_error text,
  p_provider_id text, p_output uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('succeeded', 'failed') then raise exception 'Status inválido' using errcode = '22023'; end if;
  update public.studio_generations set status = p_status, cost_usd = coalesce(p_cost, 0), latency_ms = p_latency,
    error = left(p_error, 500), provider_id = left(p_provider_id, 200), output_asset_id = p_output, finished_at = now()
  where id = p_generation and status = 'reserved';
end $$;

-- Reservas órfãs (função interrompida) expiram em 15 minutos para não travar limite e orçamento.
create or replace function authz.studio_expire_reservations() returns void
language sql security definer set search_path = '' as $$
  update public.studio_generations set status = 'failed', error = 'Reserva expirada', finished_at = now()
  where status = 'reserved' and created_at < now() - interval '15 minutes'
$$;

create or replace function public.studio_usage_summary(p_days int default 30)
returns table (day date, generations int, failed int, cost_usd numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('ai.configure') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  perform authz.studio_expire_reservations();
  return query
  select (g.created_at at time zone 'America/Sao_Paulo')::date, count(*)::int, count(*) filter (where g.status = 'failed')::int, coalesce(sum(g.cost_usd), 0)
  from public.studio_generations g
  where g.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
  group by 1 order by 1 desc;
end $$;

create or replace function public.studio_month_spend() returns numeric
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('ai.configure') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return (select coalesce(sum(case when g.status = 'reserved' then g.estimated_cost_usd else g.cost_usd end), 0) from public.studio_generations g
          where g.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'));
end $$;

-- Estado público mínimo para o portal: ligado? limite do dia? (sem custos nem saldo)
create or replace function public.studio_status()
returns table (ai_enabled boolean, daily_limit int, used_today int, background_removal boolean)
language sql stable security definer set search_path = '' as $$
  select s.enabled, s.user_daily_generations,
    (select count(*)::int from public.studio_generations g where g.user_id = auth.uid() and g.status in ('reserved', 'succeeded')
       and g.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')),
    s.enabled and s.background_removal_verified
  from public.studio_settings s
  where authz.is_active_user()
$$;

-- ---------------------------------------------------------------- grants das funções
revoke all on function public.studio_status(), public.publish_brand_kit(uuid), public.publish_template(uuid), public.archive_template(uuid),
  public.studio_create_project(text, uuid, jsonb), public.studio_create_from_template(uuid, uuid), public.studio_duplicate(uuid),
  public.studio_convert_to_free(uuid), public.studio_submit(uuid), public.studio_cancel_submission(uuid),
  public.studio_review(uuid, uuid, text, text), public.studio_revoke(uuid, text), public.studio_export_check(uuid),
  public.studio_register_upload(text, text, bigint, int, int), public.studio_usage_summary(int), public.studio_month_spend(),
  public.studio_set_preview(uuid, text), public.studio_reserve(uuid, text, text, uuid, uuid, text),
  public.studio_finalize(uuid, text, numeric, int, text, text, uuid), authz.studio_expire_reservations(),
  authz.studio_comp_ok(jsonb), authz.studio_hash(jsonb) from public, anon;
grant execute on function public.studio_status(), public.publish_brand_kit(uuid), public.publish_template(uuid), public.archive_template(uuid),
  public.studio_create_project(text, uuid, jsonb), public.studio_create_from_template(uuid, uuid), public.studio_duplicate(uuid),
  public.studio_convert_to_free(uuid), public.studio_submit(uuid), public.studio_cancel_submission(uuid),
  public.studio_review(uuid, uuid, text, text), public.studio_revoke(uuid, text), public.studio_export_check(uuid),
  public.studio_register_upload(text, text, bigint, int, int), public.studio_usage_summary(int), public.studio_month_spend() to authenticated;
grant execute on function authz.studio_comp_ok(jsonb), authz.studio_hash(jsonb) to authenticated, service_role;
grant execute on function public.studio_set_preview(uuid, text), public.studio_reserve(uuid, text, text, uuid, uuid, text),
  public.studio_finalize(uuid, text, numeric, int, text, text, uuid), authz.studio_expire_reservations(), public.studio_export_check(uuid) to service_role;

-- ---------------------------------------------------------------- Storage privado
-- studio-brand: ativos oficiais (logotipos, fotos dos templates). Leitura por qualquer usuário ativo; escrita pela equipe de conteúdo.
-- studio: ativos do usuário em {owner_id}/...; leitura e escrita só do dono (gerados são gravados pelo service_role).
-- studio-out: exportações (exports/{user_id}/...) e prévias de revisão (previews/{project_id}/...), entregues por URL assinada.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('studio-brand', 'studio-brand', false, 20971520, array['image/png', 'image/jpeg', 'image/webp']),
  ('studio', 'studio', false, 20971520, array['image/png', 'image/jpeg', 'image/webp']),
  ('studio-out', 'studio-out', false, 52428800, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy studio_brand_read on storage.objects for select to authenticated
  using (bucket_id = 'studio-brand' and authz.is_active_user());
create policy studio_brand_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'studio-brand' and authz.has_permission('content.edit'));
create policy studio_brand_delete on storage.objects for delete to authenticated
  using (bucket_id = 'studio-brand' and authz.has_permission('content.edit'));

create policy studio_user_read on storage.objects for select to authenticated
  using (bucket_id = 'studio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy studio_user_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'studio' and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.memberships m join public.role_permissions rp on rp.role_id = m.role_id and rp.permission_key = 'studio.create'
                where m.user_id = (select auth.uid()) and m.status = 'active'));
create policy studio_user_delete on storage.objects for delete to authenticated
  using (bucket_id = 'studio' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy studio_out_read on storage.objects for select to authenticated using (
  bucket_id = 'studio-out' and (
    ((storage.foldername(name))[1] = 'exports' and (storage.foldername(name))[2] = (select auth.uid())::text)
    or ((storage.foldername(name))[1] = 'previews' and exists (
          select 1 from public.studio_versions v join public.studio_projects p on p.id = v.project_id
          where v.preview_path = storage.objects.name
            and ((p.owner_id = (select auth.uid()) and authz.can_studio(p.franchise_id)) or authz.can_review_studio())))
  )
);
