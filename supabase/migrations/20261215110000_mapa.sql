-- P6 · Mapa de oportunidades (FR-02, ADR-0010): área geográfica dos territórios, configuração e orçamento do
-- provedor de lugares, lugares vistos pela franquia (só o ID do lugar), favoritos, notas e listas de visitas.
-- Nenhum dado licenciado do Google (nome, endereço, telefone, avaliação, coordenada) é gravado.

insert into public.permissions(key, description) values ('map.use', 'Usar o mapa de oportunidades') on conflict do nothing;
insert into public.role_permissions(role_id, permission_key)
select id, 'map.use' from public.roles where key in ('superadmin', 'gestor', 'titular', 'equipe') on conflict do nothing;

-- ---------------------------------------------------------------- área do território (círculo)
alter table public.territories
  add column center_lat double precision check (center_lat between -90 and 90),
  add column center_lng double precision check (center_lng between -180 and 180),
  add column radius_m int check (radius_m between 500 and 50000),
  add constraint territories_area_complete check ((center_lat is null) = (center_lng is null) and (center_lat is null) = (radius_m is null));

-- ---------------------------------------------------------------- configuração (linha única)
create table public.map_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,                       -- desligado até homologação e autorização de custo
  provider text not null default 'google_places' check (provider in ('google_places')),
  search_price_usd numeric(10, 4) not null default 0 check (search_price_usd >= 0),     -- Text Search Enterprise
  details_price_usd numeric(10, 4) not null default 0 check (details_price_usd >= 0),   -- Place Details Enterprise
  monthly_budget_usd numeric(10, 2) not null default 50 check (monthly_budget_usd >= 0),
  user_daily_requests int not null default 100 check (user_daily_requests between 1 and 2000),
  overlap_mode text not null default 'independent' check (overlap_mode in ('independent', 'flag_shared')),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.map_settings default values;
create trigger map_settings_updated before update on public.map_settings for each row execute function authz.set_updated_at();
create trigger map_settings_audit after update on public.map_settings for each row execute function authz.audit_row();
create or replace function authz.map_settings_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  if new.enabled and (new.search_price_usd = 0 or new.details_price_usd = 0) then
    raise exception 'Informe os preços de busca e de ficha antes de ligar o mapa' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger map_settings_stamp before update on public.map_settings for each row execute function authz.map_settings_stamp();
alter table public.map_settings enable row level security;
create policy map_settings_select on public.map_settings for select to authenticated using ((select authz.has_permission('settings.manage')));
create policy map_settings_update on public.map_settings for update to authenticated
  using ((select authz.has_permission('settings.manage'))) with check ((select authz.has_permission('settings.manage')));
grant select on public.map_settings to authenticated;
grant update (enabled, search_price_usd, details_price_usd, monthly_budget_usd, user_daily_requests, overlap_mode) on public.map_settings to authenticated;
grant all on public.map_settings to service_role;

-- ---------------------------------------------------------------- categorias de busca
create table public.map_categories (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (length(trim(label)) between 2 and 60),
  query text not null check (length(trim(query)) between 2 and 80),       -- texto enviado ao provedor
  included_type text check (included_type is null or included_type ~ '^[a-z_]{2,60}$'),
  position int not null default 100,
  active boolean not null default true
);
insert into public.map_categories(label, query, position) values
  ('Açougues', 'açougue', 10), ('Casas de carnes', 'casa de carnes', 20), ('Boutiques de carnes', 'boutique de carnes', 30);
create trigger map_categories_audit after insert or update or delete on public.map_categories for each row execute function authz.audit_row();
alter table public.map_categories enable row level security;
create policy map_categories_select on public.map_categories for select to authenticated using ((select authz.is_active_user()));
create policy map_categories_write on public.map_categories for all to authenticated
  using ((select authz.has_permission('settings.manage'))) with check ((select authz.has_permission('settings.manage')));
grant select, insert, update, delete on public.map_categories to authenticated;
grant all on public.map_categories to service_role;

-- ---------------------------------------------------------------- uso e orçamento (controle interno, sem créditos)
create table public.map_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  franchise_id uuid references public.franchises(id) on delete set null,
  territory_id uuid references public.territories(id) on delete set null,
  kind text not null check (kind in ('search', 'details')),
  status text not null check (status in ('reserved', 'succeeded', 'failed')),
  estimated_cost_usd numeric(12, 6) not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  results int,
  latency_ms int,
  error text check (error is null or length(error) <= 500),
  correlation_id text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index map_usage_user_idx on public.map_usage_events(user_id, created_at desc);
create index map_usage_month_idx on public.map_usage_events(created_at);
alter table public.map_usage_events enable row level security;   -- sem política: leitura só por RPC do painel
grant all on public.map_usage_events to service_role;

-- ---------------------------------------------------------------- dados próprios da rede (só o ID do lugar)
-- Lugar visto numa busca da franquia, dentro de um território autorizado. Base para aceitar favoritos e listas:
-- um ID enviado pelo cliente sem ter sido visto pela franquia é recusado (escopo territorial no banco).
create table public.opportunity_sightings (
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  place_id text not null check ((place_id ~ '^[A-Za-z0-9_-]+$' and length(place_id) between 10 and 300)),
  territory_id uuid not null references public.territories(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (franchise_id, place_id)
);
alter table public.opportunity_sightings enable row level security;
grant all on public.opportunity_sightings to service_role;

create table public.opportunity_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  place_id text not null check ((place_id ~ '^[A-Za-z0-9_-]+$' and length(place_id) between 10 and 300)),
  created_at timestamptz not null default now(),
  primary key (user_id, franchise_id, place_id)
);

create table public.opportunity_notes (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  place_id text not null check ((place_id ~ '^[A-Za-z0-9_-]+$' and length(place_id) between 10 and 300)),
  author_id uuid references public.profiles(id) on delete set null default auth.uid(),
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index opportunity_notes_idx on public.opportunity_notes(franchise_id, place_id, created_at desc);
create trigger opportunity_notes_updated before update on public.opportunity_notes for each row execute function authz.set_updated_at();

create table public.visit_lists (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  planned_for date,
  archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index visit_lists_franchise_idx on public.visit_lists(franchise_id, archived, created_at desc);
create trigger visit_lists_updated before update on public.visit_lists for each row execute function authz.set_updated_at();

create table public.visit_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.visit_lists(id) on delete cascade,
  place_id text not null check ((place_id ~ '^[A-Za-z0-9_-]+$' and length(place_id) between 10 and 300)),
  position int not null default 0,
  status text not null default 'a_visitar' check (status in ('a_visitar', 'visitado')),
  visited_at timestamptz,
  added_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (list_id, place_id)
);

-- ---------------------------------------------------------------- autorização
create or replace function authz.can_map(p_franchise uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select authz.has_permission('map.use', p_franchise) $$;
create or replace function authz.place_seen(p_franchise uuid, p_place text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.opportunity_sightings s where s.franchise_id = p_franchise and s.place_id = p_place)
$$;
create or replace function authz.visit_list_franchise(p_list uuid) returns uuid
language sql stable security definer set search_path = '' as $$ select franchise_id from public.visit_lists where id = p_list $$;
revoke all on function authz.can_map(uuid), authz.place_seen(uuid, text), authz.visit_list_franchise(uuid) from public;
grant execute on function authz.can_map(uuid), authz.place_seen(uuid, text), authz.visit_list_franchise(uuid) to authenticated;

alter table public.opportunity_favorites enable row level security;
alter table public.opportunity_notes enable row level security;
alter table public.visit_lists enable row level security;
alter table public.visit_list_items enable row level security;

-- Favorito: privado por usuário, na franquia em que ele usa o mapa, de lugar visto pela franquia.
create policy opportunity_favorites_select on public.opportunity_favorites for select to authenticated
  using (user_id = (select auth.uid()) and authz.can_map(franchise_id));
create policy opportunity_favorites_insert on public.opportunity_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and authz.can_map(franchise_id) and authz.place_seen(franchise_id, place_id));
create policy opportunity_favorites_delete on public.opportunity_favorites for delete to authenticated
  using (user_id = (select auth.uid()));

-- Notas: da franquia (equipe com acesso ao mapa lê); cada autor edita e exclui as próprias.
create policy opportunity_notes_select on public.opportunity_notes for select to authenticated using (authz.can_map(franchise_id));
create policy opportunity_notes_insert on public.opportunity_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and authz.can_map(franchise_id) and authz.place_seen(franchise_id, place_id));
create policy opportunity_notes_update on public.opportunity_notes for update to authenticated
  using (author_id = (select auth.uid()) and authz.can_map(franchise_id)) with check (author_id = (select auth.uid()) and authz.can_map(franchise_id));
create policy opportunity_notes_delete on public.opportunity_notes for delete to authenticated
  using (author_id = (select auth.uid()) and authz.can_map(franchise_id));

-- Listas de visitas: da franquia (planejamento de visitas pertence ao mapa; não é agenda da rede nem funil).
create policy visit_lists_all on public.visit_lists for all to authenticated
  using (authz.can_map(franchise_id)) with check (authz.can_map(franchise_id));
create policy visit_list_items_select on public.visit_list_items for select to authenticated using (authz.can_map(authz.visit_list_franchise(list_id)));
create policy visit_list_items_insert on public.visit_list_items for insert to authenticated
  with check (authz.can_map(authz.visit_list_franchise(list_id)) and authz.place_seen(authz.visit_list_franchise(list_id), place_id));
create policy visit_list_items_update on public.visit_list_items for update to authenticated
  using (authz.can_map(authz.visit_list_franchise(list_id))) with check (authz.can_map(authz.visit_list_franchise(list_id)));
create policy visit_list_items_delete on public.visit_list_items for delete to authenticated using (authz.can_map(authz.visit_list_franchise(list_id)));

grant select, insert, delete on public.opportunity_favorites to authenticated;
grant select, insert, delete on public.opportunity_notes to authenticated;
grant update (body) on public.opportunity_notes to authenticated;
grant select, insert, delete on public.visit_lists to authenticated;
grant update (name, planned_for, archived) on public.visit_lists to authenticated;
grant select, insert, delete on public.visit_list_items to authenticated;
grant update (position, status, visited_at) on public.visit_list_items to authenticated;
grant all on public.opportunity_favorites, public.opportunity_notes, public.visit_lists, public.visit_list_items to service_role;

-- A franquia de uma lista não muda depois de criada (o item herda o escopo da lista).
create or replace function authz.visit_list_lock() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.franchise_id <> old.franchise_id then raise exception 'A franquia da lista não pode mudar' using errcode = '42501'; end if;
  return new;
end $$;
create trigger visit_lists_lock before update on public.visit_lists for each row execute function authz.visit_list_lock();
create trigger visit_lists_audit after insert or update or delete on public.visit_lists for each row execute function authz.audit_row();

-- ---------------------------------------------------------------- territórios utilizáveis no mapa
-- Franquia: territórios atribuídos a ela, com área definida, para quem tem map.use nela.
-- Equipe da franqueadora com territories.manage: qualquer território com área (franchise_id nulo).
create or replace function public.map_my_territories()
returns table (territory_id uuid, name text, city text, state char(2), center_lat double precision, center_lng double precision,
  radius_m int, franchise_id uuid, franchise_name text, exclusive boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.city, t.state, t.center_lat, t.center_lng, t.radius_m, f.id, f.name, ft.exclusive
  from public.territories t
  join public.franchise_territories ft on ft.territory_id = t.id
  join public.franchises f on f.id = ft.franchise_id and f.status = 'active'
  where t.radius_m is not null and f.id in (select authz.my_franchise_ids()) and authz.has_permission('map.use', f.id)
  union all
  select t.id, t.name, t.city, t.state, t.center_lat, t.center_lng, t.radius_m, null, null, null
  from public.territories t
  where t.radius_m is not null and authz.has_permission('territories.manage') and authz.has_permission('map.use')
  order by 2
$$;

-- Escopo conferido com o JWT do usuário pela função `places` antes de chamar o provedor.
create or replace function public.map_check_scope(p_territory uuid, p_franchise uuid)
returns table (center_lat double precision, center_lng double precision, radius_m int, city text, state char(2))
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.map_my_territories() m where m.territory_id = p_territory and m.franchise_id is not distinct from p_franchise) then
    raise exception 'Território fora do seu escopo' using errcode = '42501';
  end if;
  return query select t.center_lat, t.center_lng, t.radius_m, t.city, t.state from public.territories t where t.id = p_territory;
end $$;

-- Pode abrir a ficha de um lugar? Franquia: lugar visto por ela. Equipe da franqueadora: sempre (auditado no uso).
create or replace function public.map_can_view_place(p_franchise uuid, p_place text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_franchise is null then authz.has_permission('territories.manage') and authz.has_permission('map.use')
              else authz.can_map(p_franchise) and authz.place_seen(p_franchise, p_place) end
$$;

-- Estado mínimo para o portal (sem custos).
create or replace function public.map_status() returns table (enabled boolean, daily_limit int, used_today int)
language sql stable security definer set search_path = '' as $$
  select s.enabled, s.user_daily_requests,
    (select count(*)::int from public.map_usage_events e where e.user_id = auth.uid() and e.status in ('reserved', 'succeeded')
       and e.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'))
  from public.map_settings s
  where authz.is_active_user()
$$;

-- ---------------------------------------------------------------- orçamento atômico (somente service_role)
create or replace function authz.map_expire_reservations() returns void
language sql security definer set search_path = '' as $$
  update public.map_usage_events set status = 'failed', error = 'Reserva expirada', finished_at = now()
  where status = 'reserved' and created_at < now() - interval '15 minutes'
$$;

create or replace function public.map_reserve(p_user uuid, p_kind text, p_franchise uuid, p_territory uuid, p_correlation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.map_settings; v_used int; v_month numeric; v_price numeric; v_id uuid;
begin
  perform authz.map_expire_reservations();
  select * into s from public.map_settings where id for update;
  if not s.enabled then raise exception 'Mapa desativado pela franqueadora' using errcode = 'P0001', hint = 'disabled'; end if;
  if p_kind not in ('search', 'details') then raise exception 'Tipo inválido' using errcode = '22023'; end if;
  v_price := case p_kind when 'search' then s.search_price_usd else s.details_price_usd end;
  select count(*) into v_used from public.map_usage_events e where e.user_id = p_user and e.status in ('reserved', 'succeeded')
    and e.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_used >= s.user_daily_requests then raise exception 'Limite diário de consultas ao mapa atingido' using errcode = 'P0001', hint = 'daily_limit'; end if;
  select coalesce(sum(case when e.status = 'reserved' then e.estimated_cost_usd else e.cost_usd end), 0) into v_month
  from public.map_usage_events e
  where e.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_month + v_price > s.monthly_budget_usd then raise exception 'Orçamento mensal do mapa atingido' using errcode = 'P0001', hint = 'budget'; end if;
  insert into public.map_usage_events(user_id, franchise_id, territory_id, kind, status, estimated_cost_usd, correlation_id)
  values (p_user, p_franchise, p_territory, p_kind, 'reserved', v_price, left(p_correlation, 100)) returning id into v_id;
  return v_id;
end $$;

-- Custo = preço da reserva quando o provedor respondeu com sucesso (preço cheio, sem descontar a cota gratuita).
create or replace function public.map_finalize(p_event uuid, p_status text, p_latency int, p_error text, p_results int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('succeeded', 'failed') then raise exception 'Status inválido' using errcode = '22023'; end if;
  update public.map_usage_events set status = p_status,
    cost_usd = case when p_status = 'succeeded' then estimated_cost_usd else 0 end,
    latency_ms = p_latency, error = left(p_error, 500), results = p_results, finished_at = now()
  where id = p_event and status = 'reserved';
end $$;

-- Registra os lugares vistos (só IDs) e devolve os que estão em lista de visitas de outra franquia que
-- compartilha o território (quando a configuração pede o aviso).
create or replace function public.map_record_sightings(p_franchise uuid, p_territory uuid, p_places text[])
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_mode text; v_shared text[];
begin
  if p_franchise is null or coalesce(array_length(p_places, 1), 0) = 0 then return '{}'; end if;
  insert into public.opportunity_sightings(franchise_id, place_id, territory_id)
  select p_franchise, p, p_territory from unnest(p_places) p where p ~ '^[A-Za-z0-9_-]+$' and length(p) between 10 and 300
  on conflict (franchise_id, place_id) do update set last_seen_at = now(), territory_id = excluded.territory_id;
  select overlap_mode into v_mode from public.map_settings;
  if v_mode <> 'flag_shared' then return '{}'; end if;
  select coalesce(array_agg(distinct i.place_id), '{}') into v_shared
  from public.visit_list_items i
  join public.visit_lists l on l.id = i.list_id and not l.archived
  join public.franchise_territories other on other.franchise_id = l.franchise_id and other.territory_id = p_territory and not other.exclusive
  join public.franchise_territories mine on mine.franchise_id = p_franchise and mine.territory_id = p_territory and not mine.exclusive
  where l.franchise_id <> p_franchise and i.place_id = any(p_places);
  return v_shared;
end $$;

-- ---------------------------------------------------------------- painel
create or replace function public.map_usage_summary(p_days int default 30)
returns table (day date, searches int, details int, failed int, cost_usd numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('settings.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  perform authz.map_expire_reservations();
  return query
  select (e.created_at at time zone 'America/Sao_Paulo')::date, count(*) filter (where e.kind = 'search')::int,
    count(*) filter (where e.kind = 'details')::int, count(*) filter (where e.status = 'failed')::int, coalesce(sum(e.cost_usd), 0)
  from public.map_usage_events e
  where e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
  group by 1 order by 1 desc;
end $$;

create or replace function public.map_month_spend() returns numeric
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('settings.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return (select coalesce(sum(case when e.status = 'reserved' then e.estimated_cost_usd else e.cost_usd end), 0) from public.map_usage_events e
          where e.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'));
end $$;

revoke all on function public.map_my_territories(), public.map_check_scope(uuid, uuid), public.map_can_view_place(uuid, text), public.map_status(),
  public.map_reserve(uuid, text, uuid, uuid, text), public.map_finalize(uuid, text, int, text, int), public.map_record_sightings(uuid, uuid, text[]),
  public.map_usage_summary(int), public.map_month_spend(), authz.map_expire_reservations() from public, anon, authenticated;
grant execute on function public.map_my_territories(), public.map_check_scope(uuid, uuid), public.map_can_view_place(uuid, text), public.map_status(),
  public.map_usage_summary(int), public.map_month_spend() to authenticated;
grant execute on function public.map_reserve(uuid, text, uuid, uuid, text), public.map_finalize(uuid, text, int, text, int),
  public.map_record_sightings(uuid, uuid, text[]), authz.map_expire_reservations() to service_role;
