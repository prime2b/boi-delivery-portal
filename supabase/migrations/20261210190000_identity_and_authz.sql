-- P1 · Identidade, rede, papéis, permissões e auditoria (PRD §3, §8, §9).
-- Princípios: autorização vem de memberships ativas (nunca de user_metadata);
-- RLS em todas as tabelas expostas; funções privilegiadas mínimas em schema não exposto.

create extension if not exists citext with schema extensions;

-- Schema de funções de autorização (não exposto pela API).
create schema if not exists authz;
revoke all on schema authz from public;
grant usage on schema authz to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Utilitários
-- ---------------------------------------------------------------------------
create or replace function authz.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Rede
-- ---------------------------------------------------------------------------
create table public.regions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 80),
  created_at timestamptz not null default now()
);

create table public.franchises (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  region_id uuid references public.regions(id) on delete restrict,
  city text,
  state char(2),
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  activated_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index franchises_region_idx on public.franchises(region_id);
create trigger franchises_updated before update on public.franchises for each row execute function authz.set_updated_at();

create table public.territories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  city text not null,
  state char(2) not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, city, state)
);
create trigger territories_updated before update on public.territories for each row execute function authz.set_updated_at();

create table public.franchise_territories (
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  territory_id uuid not null references public.territories(id) on delete cascade,
  exclusive boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (franchise_id, territory_id)
);
create index franchise_territories_territory_idx on public.franchise_territories(territory_id);

-- ---------------------------------------------------------------------------
-- Identidade
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (full_name is null or length(full_name) <= 120),
  phone text check (phone is null or length(phone) <= 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function authz.set_updated_at();

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  scope text not null check (scope in ('network', 'franchise')),
  rank int not null default 100 -- menor = mais privilegiado; usado para impedir elevação
);

create table public.permissions (
  key text primary key,
  description text not null
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  franchise_id uuid references public.franchises(id) on delete cascade, -- null = franqueadora
  role_id uuid not null references public.roles(id),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended', 'revoked')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  activated_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete set null
);
create unique index memberships_unique_live on public.memberships(user_id, coalesce(franchise_id, '00000000-0000-0000-0000-000000000000'::uuid), role_id) where status <> 'revoked';
create index memberships_user_idx on public.memberships(user_id) where status = 'active';
create index memberships_franchise_idx on public.memberships(franchise_id);
create trigger memberships_updated before update on public.memberships for each row execute function authz.set_updated_at();

-- Coerência entre escopo do papel e franquia.
create or replace function authz.check_membership_scope() returns trigger
language plpgsql set search_path = '' as $$
declare v_scope text;
begin
  select scope into v_scope from public.roles where id = new.role_id;
  if v_scope = 'network' and new.franchise_id is not null then
    raise exception 'Papel da franqueadora não pode estar vinculado a uma franquia' using errcode = '23514';
  elsif v_scope = 'franchise' and new.franchise_id is null then
    raise exception 'Papel de franquia exige franchise_id' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger memberships_scope before insert or update of role_id, franchise_id on public.memberships
  for each row execute function authz.check_membership_scope();

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null,
  franchise_id uuid references public.franchises(id) on delete cascade,
  role_id uuid not null references public.roles(id),
  membership_id uuid references public.memberships(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_franchise_idx on public.invitations(franchise_id);
create unique index invitations_one_pending on public.invitations(email, coalesce(franchise_id, '00000000-0000-0000-0000-000000000000'::uuid), role_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Auditoria (somente escrita por funções privilegiadas)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  franchise_id uuid,
  summary jsonb not null default '{}'::jsonb,
  correlation_id text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity, entity_id);

create or replace function authz.audit(p_action text, p_entity text, p_entity_id text, p_franchise uuid, p_summary jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs(actor_id, action, entity, entity_id, franchise_id, summary, correlation_id)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_franchise, coalesce(p_summary, '{}'::jsonb),
          nullif(current_setting('request.headers', true)::jsonb ->> 'x-correlation-id', ''));
end $$;
revoke all on function authz.audit(text, text, text, uuid, jsonb) from public;

-- Trigger genérico: registra operação, sem copiar conteúdo sensível (só campos alterados e chaves).
create or replace function authz.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_changed jsonb := '{}'::jsonb;
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(v_new) loop
      if k not in ('updated_at') and v_new -> k is distinct from v_old -> k then
        v_changed := v_changed || jsonb_build_object(k, jsonb_build_object('de', v_old -> k, 'para', v_new -> k));
      end if;
    end loop;
    if v_changed = '{}'::jsonb then return new; end if;
  end if;
  perform authz.audit(
    lower(tg_op), tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'franchise_id', v_old ->> 'franchise_id'),
    coalesce((v_new ->> 'franchise_id')::uuid, (v_old ->> 'franchise_id')::uuid,
             case when tg_table_name = 'franchises' then coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid) end),
    case tg_op when 'UPDATE' then jsonb_build_object('alterado', v_changed)
               when 'INSERT' then jsonb_build_object('criado', v_new - 'email')
               else jsonb_build_object('removido', v_old - 'email') end
  );
  return coalesce(new, old);
end $$;

create trigger franchises_audit after insert or update or delete on public.franchises for each row execute function authz.audit_row();
create trigger territories_audit after insert or update or delete on public.territories for each row execute function authz.audit_row();
create trigger franchise_territories_audit after insert or update or delete on public.franchise_territories for each row execute function authz.audit_row();
create trigger memberships_audit after insert or update or delete on public.memberships for each row execute function authz.audit_row();
create trigger invitations_audit after insert or update or delete on public.invitations for each row execute function authz.audit_row();

-- ---------------------------------------------------------------------------
-- Perfil criado a partir de auth.users (metadados só para exibição)
-- ---------------------------------------------------------------------------
create or replace function authz.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, left(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function authz.handle_new_user();

-- ---------------------------------------------------------------------------
-- Funções de autorização (SECURITY DEFINER, STABLE, search_path vazio)
-- ---------------------------------------------------------------------------

-- Sessão com MFA verificado (exigido para papéis da franqueadora).
create or replace function authz.has_aal2() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
$$;

-- Permissão do usuário atual. Papéis de rede valem para todas as franquias, mas exigem aal2.
-- Papéis de franquia valem só na própria franquia ativa.
create or replace function authz.has_permission(p_permission text, p_franchise uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships m
    join public.roles r on r.id = m.role_id
    join public.role_permissions rp on rp.role_id = r.id and rp.permission_key = p_permission
    left join public.franchises f on f.id = m.franchise_id
    where m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        (r.scope = 'network' and authz.has_aal2())
        or (r.scope = 'franchise' and p_franchise is not null and m.franchise_id = p_franchise and f.status = 'active')
      )
  )
$$;

-- Franquias em que o usuário atual tem vínculo ativo (franquia ativa).
create or replace function authz.my_franchise_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.franchise_id
  from public.memberships m
  join public.franchises f on f.id = m.franchise_id and f.status = 'active'
  where m.user_id = (select auth.uid()) and m.status = 'active'
$$;

create or replace function authz.is_network_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_aal2() and exists (
    select 1 from public.memberships m join public.roles r on r.id = m.role_id
    where m.user_id = (select auth.uid()) and m.status = 'active' and r.scope = 'network'
  )
$$;

-- Algum vínculo ativo (rede ou franquia)? Base para conteúdo "para todos".
create or replace function authz.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.is_network_staff() or exists (select 1 from authz.my_franchise_ids())
$$;

revoke all on all functions in schema authz from public;
grant execute on function authz.has_aal2(), authz.has_permission(text, uuid), authz.my_franchise_ids(),
  authz.is_network_staff(), authz.is_active_user() to authenticated;

-- ---------------------------------------------------------------------------
-- Dados de referência: papéis e permissões (matriz PRD §3, padrão proposto)
-- ---------------------------------------------------------------------------
insert into public.permissions(key, description) values
  ('network.manage', 'Administrar franquias e regiões'),
  ('territories.manage', 'Administrar territórios'),
  ('users.manage', 'Convidar, suspender e revogar usuários em toda a rede'),
  ('team.manage', 'Administrar equipe local da própria franquia'),
  ('home.manage', 'Administrar banners e destaques da home'),
  ('content.edit', 'Editar conteúdo oficial'),
  ('content.approve', 'Aprovar versões de conteúdo'),
  ('content.publish', 'Publicar conteúdo aprovado'),
  ('courses.manage', 'Administrar cursos e avaliações'),
  ('tickets.manage', 'Atender chamados do setor'),
  ('studio.create', 'Criar projetos no Marketing Studio'),
  ('ai.configure', 'Configurar IA, limites e custos'),
  ('audit.read', 'Consultar trilha de auditoria'),
  ('settings.manage', 'Administrar configurações e integrações');

insert into public.roles(key, name, scope, rank) values
  ('superadmin', 'Superadministrador', 'network', 10),
  ('gestor', 'Gestor da rede', 'network', 20),
  ('marketing', 'Marketing / editor', 'network', 30),
  ('treinamento', 'Treinamento', 'network', 30),
  ('atendimento', 'Atendimento', 'network', 30),
  ('titular', 'Franqueado titular', 'franchise', 50),
  ('equipe', 'Colaborador local', 'franchise', 60);

-- "Delegado" na matriz do PRD não é concedido por padrão; superadmin pode ajustar role_permissions.
insert into public.role_permissions(role_id, permission_key)
select r.id, p.key from public.roles r join public.permissions p on (
  (r.key = 'superadmin')
  or (r.key = 'gestor' and p.key in ('network.manage', 'territories.manage', 'users.manage', 'home.manage', 'audit.read'))
  or (r.key = 'marketing' and p.key in ('content.edit', 'home.manage', 'studio.create'))
  or (r.key = 'treinamento' and p.key in ('courses.manage'))
  or (r.key = 'atendimento' and p.key in ('tickets.manage'))
  or (r.key = 'titular' and p.key in ('team.manage', 'studio.create'))
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.regions enable row level security;
alter table public.franchises enable row level security;
alter table public.territories enable row level security;
alter table public.franchise_territories enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_logs enable row level security;

-- Regiões: leitura para usuários ativos; escrita por network.manage.
create policy regions_select on public.regions for select to authenticated using ((select authz.is_active_user()));
create policy regions_write on public.regions for all to authenticated
  using ((select authz.has_permission('network.manage'))) with check ((select authz.has_permission('network.manage')));

-- Franquias: membro vê a própria; equipe da franqueadora vê todas.
create policy franchises_select on public.franchises for select to authenticated
  using (id in (select authz.my_franchise_ids()) or (select authz.is_network_staff()));
create policy franchises_insert on public.franchises for insert to authenticated with check ((select authz.has_permission('network.manage')));
create policy franchises_update on public.franchises for update to authenticated
  using ((select authz.has_permission('network.manage'))) with check ((select authz.has_permission('network.manage')));
create policy franchises_delete on public.franchises for delete to authenticated using ((select authz.has_permission('network.manage')));

-- Territórios: franquia vê os próprios; franqueadora vê todos; escrita territories.manage.
create policy territories_select on public.territories for select to authenticated using (
  (select authz.is_network_staff())
  or id in (select ft.territory_id from public.franchise_territories ft where ft.franchise_id in (select authz.my_franchise_ids()))
);
create policy territories_write on public.territories for all to authenticated
  using ((select authz.has_permission('territories.manage'))) with check ((select authz.has_permission('territories.manage')));
create policy franchise_territories_select on public.franchise_territories for select to authenticated
  using ((select authz.is_network_staff()) or franchise_id in (select authz.my_franchise_ids()));
create policy franchise_territories_write on public.franchise_territories for all to authenticated
  using ((select authz.has_permission('territories.manage'))) with check ((select authz.has_permission('territories.manage')));

-- Perfis: o próprio; titular vê a equipe da franquia; gestão de usuários vê todos.
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select authz.has_permission('users.manage'))
  or exists (
    select 1 from public.memberships m
    where m.user_id = profiles.id and m.franchise_id is not null and authz.has_permission('team.manage', m.franchise_id)
  )
);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Catálogo de papéis/permissões: leitura para autenticados; escrita só por migration.
create policy roles_select on public.roles for select to authenticated using (true);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);

-- Vínculos: o próprio; titular vê os da franquia; gestão de usuários vê todos.
-- Escrita direta proibida: somente via funções/Edge Functions com checagem de escopo.
create policy memberships_select on public.memberships for select to authenticated using (
  user_id = (select auth.uid())
  or (select authz.has_permission('users.manage'))
  or (franchise_id is not null and authz.has_permission('team.manage', franchise_id))
);

create policy invitations_select on public.invitations for select to authenticated using (
  (select authz.has_permission('users.manage'))
  or (franchise_id is not null and authz.has_permission('team.manage', franchise_id))
);

create policy audit_logs_select on public.audit_logs for select to authenticated using ((select authz.has_permission('audit.read')));

-- ---------------------------------------------------------------------------
-- Grants explícitos (auto_expose_new_tables = false)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on public.regions, public.franchises, public.territories, public.franchise_territories,
  public.profiles, public.roles, public.permissions, public.role_permissions, public.memberships,
  public.invitations, public.audit_logs to authenticated;
grant insert, update, delete on public.regions, public.franchises, public.territories, public.franchise_territories to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant all on all tables in schema public to service_role;
