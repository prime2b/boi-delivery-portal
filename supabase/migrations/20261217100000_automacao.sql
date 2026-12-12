-- P8 · Automação editorial simplificada (PRD §7), somente Boi Conecta (feed_post) e Central de Marketing (marketing_campaign).
-- Tarefas persistentes com chave única por configuração + janela, claim atômico com lease, até 3 tentativas com backoff,
-- orçamento por reserva atômica e saída SEMPRE em revisão humana. Nenhuma tarefa publica.

-- ---------------------------------------------------------------- permissão
insert into public.permissions(key, description) values
  ('editorial.automate', 'Configurar a automação editorial (ligar, agenda, temas, orçamento)')
on conflict (key) do nothing;
insert into public.role_permissions(role_id, permission_key)
select r.id, 'editorial.automate' from public.roles r where r.key = 'superadmin'
on conflict do nothing;

-- ---------------------------------------------------------------- configuração (uma por tipo)
create or replace function authz.editorial_audience_ok(a jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(a) = 'array' and jsonb_array_length(a) <= 50 and not exists (
    select 1 from jsonb_array_elements(a) e
    where not (
      (e->>'kind' = 'all' and e->>'target_id' is null and e->>'target_role' is null)
      or (e->>'kind' in ('region', 'franchise') and coalesce(e->>'target_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and e->>'target_role' is null)
      or (e->>'kind' = 'role' and coalesce(e->>'target_role', '') ~ '^[a-z_]{2,40}$' and e->>'target_id' is null)
    )
  )
$$;

create table public.editorial_configs (
  kind text primary key check (kind in ('feed_post', 'marketing_campaign')),
  enabled boolean not null default false,                      -- desligado até homologação e autorização
  weekdays int[] not null check (array_length(weekdays, 1) between 1 and 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),
  run_time time not null default '09:00',                      -- horário de Brasília (America/Sao_Paulo)
  weekly_limit int not null check (weekly_limit between 1 and 21),
  themes text[] not null default '{}' check (array_length(themes, 1) is null or array_length(themes, 1) <= 12),
  tone text check (tone is null or length(tone) <= 300),
  instructions text check (instructions is null or length(instructions) <= 2000),
  audience jsonb not null default '[]' check (authz.editorial_audience_ok(audience)),
  campaign_audience_type text check (campaign_audience_type is null or campaign_audience_type in ('B2C', 'B2B', 'institucional')),
  template_ids uuid[] not null default '{}' check (array_length(template_ids, 1) is null or array_length(template_ids, 1) <= 4),
  monthly_budget_usd numeric(10, 2) not null default 5 check (monthly_budget_usd >= 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.editorial_configs(kind, weekdays, weekly_limit, themes, campaign_audience_type) values
  ('feed_post', array[1, 3, 5], 3, array['Boas práticas da operação', 'Marketing regional', 'Educação comercial', 'Sazonalidade'], null),
  ('marketing_campaign', array[2, 4], 2, array['Sazonalidade', 'Marketing regional', 'Relacionamento com clientes'], 'B2C');
create trigger editorial_configs_updated before update on public.editorial_configs for each row execute function authz.set_updated_at();
create trigger editorial_configs_audit after update on public.editorial_configs for each row execute function authz.audit_row();

create or replace function authz.editorial_config_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  if exists (select 1 from unnest(new.themes) t where length(trim(t)) not between 2 and 80) then
    raise exception 'Cada tema precisa ter de 2 a 80 caracteres' using errcode = '22023';
  end if;
  if new.enabled then
    if coalesce(array_length(new.themes, 1), 0) = 0 then raise exception 'Informe ao menos um tema antes de ligar' using errcode = '22023'; end if;
    if jsonb_array_length(new.audience) = 0 then raise exception 'Defina a audiência antes de ligar' using errcode = '22023'; end if;
    if new.monthly_budget_usd <= 0 then raise exception 'Defina o orçamento mensal antes de ligar' using errcode = '22023'; end if;
    if new.kind = 'marketing_campaign' and new.campaign_audience_type is null then raise exception 'Escolha o público das campanhas' using errcode = '22023'; end if;
  end if;
  if new.kind = 'marketing_campaign' and coalesce(array_length(new.template_ids, 1), 0) > 0 and exists (
    select 1 from unnest(new.template_ids) t(id) left join public.templates tp on tp.id = t.id
    where tp.id is null or tp.status <> 'published' or tp.current_version_id is null
  ) then
    raise exception 'Use somente templates oficiais publicados' using errcode = '22023';
  end if;
  if new.kind = 'feed_post' and coalesce(array_length(new.template_ids, 1), 0) > 0 then
    raise exception 'Templates de peças valem só para o Marketing' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger editorial_configs_stamp before update on public.editorial_configs for each row execute function authz.editorial_config_stamp();

-- ---------------------------------------------------------------- tarefas e tentativas
create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null references public.editorial_configs(kind),
  trigger text not null check (trigger in ('schedule', 'manual')),
  window_key text not null check (length(window_key) between 5 and 80),
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  phase text not null default 'text' check (phase in ('text', 'pieces')),
  attempts int not null default 0 check (attempts >= 0),
  max_attempts int not null default 3 check (max_attempts between 1 and 5),
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  cancel_requested boolean not null default false,
  requested_by uuid references public.profiles(id) on delete set null,
  config_snapshot jsonb not null,
  output jsonb,                                                -- saída validada da etapa de texto (usada nas peças)
  prompt_version text,
  model text,
  feed_post_id uuid references public.feed_posts(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  error text check (error is null or length(error) <= 500),
  cost_usd numeric(12, 6) not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  unique (kind, window_key)                                    -- disparo duplicado do agendamento não duplica a tarefa
);
create index generation_jobs_claim_idx on public.generation_jobs(status, next_attempt_at) where status in ('queued', 'running');
create index generation_jobs_kind_idx on public.generation_jobs(kind, created_at desc);
create trigger generation_jobs_audit after insert on public.generation_jobs for each row execute function authz.audit_row();

create table public.generation_attempts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.generation_jobs(id) on delete cascade,
  kind text not null,
  attempt int not null check (attempt >= 1),
  phase text not null check (phase in ('text', 'pieces')),
  status text not null default 'reserved' check (status in ('reserved', 'succeeded', 'failed')),
  estimated_cost_usd numeric(12, 6) not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  model text,
  provider_id text check (provider_id is null or length(provider_id) <= 200),
  latency_ms int,
  error text check (error is null or length(error) <= 500),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index generation_attempts_job_idx on public.generation_attempts(job_id, created_at);
create index generation_attempts_month_idx on public.generation_attempts(kind, created_at);

-- Um rascunho por tarefa (retry não duplica a saída).
alter table public.feed_posts add column generation_job_id uuid unique references public.generation_jobs(id) on delete set null;

-- ---------------------------------------------------------------- campanhas geradas: aprovação humana da versão
alter table public.campaigns
  add column origin text not null default 'manual' check (origin in ('manual', 'ia')),
  add column generation_job_id uuid unique references public.generation_jobs(id) on delete set null,
  add column cta_text text check (cta_text is null or length(cta_text) <= 120),
  add column review_status text check (review_status is null or review_status in ('generating', 'in_review', 'changes_requested', 'approved', 'rejected')),
  add column review_note text check (review_note is null or length(review_note) <= 1000),
  add column approved_hash text,
  add column approved_by uuid references public.profiles(id) on delete set null,
  add column approved_at timestamptz,
  add constraint campaigns_ia_review check (origin = 'manual' or review_status is not null);
grant update (cta_text) on public.campaigns to authenticated;

-- Hash do conteúdo que o público verá: textos, vigência, público e peças.
create or replace function authz.campaign_hash(p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select md5(concat_ws('|', c.title, c.description, c.objective, c.instructions, c.captions, c.cta_text, c.audience_type, c.starts_at::text, c.ends_at::text,
    (select string_agg(a.storage_path, ',' order by a.storage_path) from public.campaign_assets a where a.campaign_id = c.id),
    (select string_agg(concat_ws(':', x.kind, x.target_id, x.target_role), ',' order by x.kind, x.target_id, x.target_role) from public.content_audiences x
      where x.content_type = 'campaign' and x.content_id = c.id)))
  from public.campaigns c where c.id = p_id
$$;
revoke all on function authz.campaign_hash(uuid) from public, anon, authenticated;

-- Edição material de campanha gerada invalida a aprovação e tira do ar (precisa de nova aprovação e publicação).
create or replace function authz.campaign_ia_invalidate(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.campaigns set review_status = 'in_review', approved_hash = null, approved_by = null, approved_at = null,
    status = case when status = 'published' then 'draft' else status end
  where id = p_id and origin = 'ia' and review_status = 'approved' and approved_hash is distinct from authz.campaign_hash(p_id);
end $$;
revoke all on function authz.campaign_ia_invalidate(uuid) from public, anon, authenticated;

create or replace function authz.campaign_ia_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'campaigns' then
    perform authz.campaign_ia_invalidate(new.id);
  elsif tg_table_name = 'campaign_assets' then
    perform authz.campaign_ia_invalidate(coalesce(new.campaign_id, old.campaign_id));
  elsif tg_table_name = 'content_audiences' then
    if coalesce(new.content_type, old.content_type) = 'campaign' then perform authz.campaign_ia_invalidate(coalesce(new.content_id, old.content_id)); end if;
  end if;
  return null;
end $$;
create trigger campaigns_ia_guard after update on public.campaigns for each row when (old.origin = 'ia') execute function authz.campaign_ia_guard();
-- Origem IA só pelo worker (service_role): o painel insere apenas campanhas manuais e não tem grant de update em origin/review_*.
drop policy campaigns_insert on public.campaigns;
create policy campaigns_insert on public.campaigns for insert to authenticated
  with check ((select authz.has_permission('content.edit')) and status = 'draft' and origin = 'manual' and generation_job_id is null
              and review_status is null and approved_hash is null);
create trigger campaign_assets_ia_guard after insert or update or delete on public.campaign_assets for each row execute function authz.campaign_ia_guard();
create trigger content_audiences_ia_guard after insert or update or delete on public.content_audiences for each row execute function authz.campaign_ia_guard();

-- Publicar: campanha gerada exige aprovação humana vigente (hash igual ao conteúdo atual).
create or replace function public.publish_campaign(p_campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.campaigns;
begin
  if not authz.has_permission('content.publish') then raise exception 'Sem permissão para publicar' using errcode = '42501'; end if;
  select * into v from public.campaigns where id = p_campaign for update;
  if not found then raise exception 'Campanha inexistente' using errcode = 'P0002'; end if;
  if v.origin = 'ia' and (v.review_status <> 'approved' or v.approved_hash is distinct from authz.campaign_hash(p_campaign)) then
    raise exception 'Campanha gerada por IA precisa de aprovação humana da versão atual antes de publicar' using errcode = '22023';
  end if;
  if not exists (select 1 from public.content_audiences where content_type = 'campaign' and content_id = p_campaign) then
    raise exception 'Defina a audiência antes de publicar' using errcode = '22023';
  end if;
  if not exists (select 1 from public.campaign_assets where campaign_id = p_campaign and scan_status <> 'infected') then
    raise exception 'Adicione ao menos uma peça antes de publicar' using errcode = '22023';
  end if;
  update public.campaigns set status = 'published', published_at = coalesce(published_at, now()) where id = p_campaign;
  perform authz.notify_audience('campaign', p_campaign, 'campaign:' || p_campaign, 'Nova campanha: ' || v.title,
    'Peças oficiais disponíveis na Central de Marketing.', '/portal/marketing/' || p_campaign);
end $$;

create or replace function public.review_campaign(p_campaign uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.campaigns;
begin
  if not authz.has_permission('content.approve') then raise exception 'Sem permissão para aprovar' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'changes_requested', 'rejected') then raise exception 'Decisão inválida' using errcode = '22023'; end if;
  if p_decision <> 'approved' and coalesce(trim(p_note), '') = '' then raise exception 'Informe o motivo' using errcode = '22023'; end if;
  select * into v from public.campaigns where id = p_campaign for update;
  if not found or v.origin <> 'ia' or v.review_status <> 'in_review' then raise exception 'Campanha não está em revisão' using errcode = '22023'; end if;
  update public.campaigns set review_status = p_decision, review_note = nullif(trim(p_note), ''),
    approved_hash = case when p_decision = 'approved' then authz.campaign_hash(p_campaign) end,
    approved_by = case when p_decision = 'approved' then auth.uid() end,
    approved_at = case when p_decision = 'approved' then now() end,
    status = case when p_decision = 'rejected' then 'archived' else status end
  where id = p_campaign;
end $$;

create or replace function public.resubmit_campaign(p_campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  update public.campaigns set review_status = 'in_review', review_note = null
  where id = p_campaign and origin = 'ia' and review_status = 'changes_requested';
  if not found then raise exception 'Estado não permite reenviar para revisão' using errcode = '22023'; end if;
end $$;

-- ---------------------------------------------------------------- RLS
create or replace function authz.can_see_editorial() returns boolean language sql stable security definer set search_path = '' as $$
  select authz.has_permission('content.edit') or authz.has_permission('content.approve') or authz.has_permission('content.publish')
      or authz.has_permission('editorial.automate')
$$;
revoke all on function authz.can_see_editorial() from public;
grant execute on function authz.can_see_editorial() to authenticated;

alter table public.editorial_configs enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.generation_attempts enable row level security;
create policy editorial_configs_select on public.editorial_configs for select to authenticated using ((select authz.can_see_editorial()));
create policy editorial_configs_update on public.editorial_configs for update to authenticated
  using ((select authz.has_permission('editorial.automate'))) with check ((select authz.has_permission('editorial.automate')));
create policy generation_jobs_select on public.generation_jobs for select to authenticated using ((select authz.can_see_editorial()));
create policy generation_attempts_select on public.generation_attempts for select to authenticated using ((select authz.can_see_editorial()));
grant select on public.editorial_configs, public.generation_jobs, public.generation_attempts to authenticated;
grant update (enabled, weekdays, run_time, weekly_limit, themes, tone, instructions, audience, campaign_audience_type, template_ids, monthly_budget_usd)
  on public.editorial_configs to authenticated;
grant all on public.editorial_configs, public.generation_jobs, public.generation_attempts to service_role;

-- Desligar impede novas tarefas: cancela as pendentes e pede cancelamento das em execução (que nunca publicam).
create or replace function authz.editorial_on_disable() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.enabled and not new.enabled then
    update public.generation_jobs set status = 'cancelled', error = 'Automação desligada', finished_at = now(), lease_until = null
    where kind = new.kind and status = 'queued';
    update public.generation_jobs set cancel_requested = true where kind = new.kind and status = 'running';
  end if;
  return null;
end $$;
create trigger editorial_configs_disable after update on public.editorial_configs for each row execute function authz.editorial_on_disable();

-- ---------------------------------------------------------------- comandos do painel
create or replace function authz.editorial_week_count(p_kind text) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.generation_jobs j
  where j.kind = p_kind and j.status not in ('cancelled', 'failed')
    and j.created_at >= (date_trunc('week', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')
$$;

-- "Gerar rascunho agora": comando autorizado, respeita liga/desliga e limite semanal; um pedido manual pendente por vez.
create or replace function public.editorial_request_job(p_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.editorial_configs; v_id uuid;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão para gerar rascunhos' using errcode = '42501'; end if;
  select * into c from public.editorial_configs where kind = p_kind for update;
  if not found then raise exception 'Tipo inválido' using errcode = '22023'; end if;
  if not c.enabled then raise exception 'A automação está desligada' using errcode = 'P0001', hint = 'disabled'; end if;
  if exists (select 1 from public.generation_jobs where kind = p_kind and trigger = 'manual' and status in ('queued', 'running')) then
    raise exception 'Já existe um rascunho sendo gerado. Aguarde terminar.' using errcode = 'P0001', hint = 'busy';
  end if;
  if authz.editorial_week_count(p_kind) >= c.weekly_limit then
    raise exception 'Limite semanal de produção atingido' using errcode = 'P0001', hint = 'weekly_limit';
  end if;
  insert into public.generation_jobs(kind, trigger, window_key, requested_by, config_snapshot)
  values (p_kind, 'manual', 'manual:' || gen_random_uuid(), auth.uid(), to_jsonb(c) - 'updated_by' - 'updated_at')
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.editorial_cancel_job(p_job uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.generation_jobs;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into v from public.generation_jobs where id = p_job for update;
  if not found then raise exception 'Tarefa inexistente' using errcode = 'P0002'; end if;
  if v.status = 'queued' then
    update public.generation_jobs set status = 'cancelled', error = 'Cancelada no painel', finished_at = now(), lease_until = null where id = p_job;
    return 'cancelled';
  elsif v.status = 'running' then
    update public.generation_jobs set cancel_requested = true where id = p_job;
    return 'cancel_requested';
  end if;
  raise exception 'Tarefa já encerrada' using errcode = '22023';
end $$;

-- Nova tentativa manual de tarefa que falhou (sem saída gerada), com a configuração vigente.
create or replace function public.editorial_retry_job(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.generation_jobs; c public.editorial_configs;
begin
  if not authz.has_permission('content.edit') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into v from public.generation_jobs where id = p_job for update;
  if not found or v.status <> 'failed' then raise exception 'Somente tarefa com falha pode ser repetida' using errcode = '22023'; end if;
  select * into c from public.editorial_configs where kind = v.kind;
  if not c.enabled then raise exception 'A automação está desligada' using errcode = 'P0001', hint = 'disabled'; end if;
  update public.generation_jobs set status = 'queued', attempts = 0, next_attempt_at = now(), lease_until = null, error = null, finished_at = null,
    cancel_requested = false, config_snapshot = to_jsonb(c) - 'updated_by' - 'updated_at',
    phase = case when campaign_id is not null then 'pieces' else 'text' end
  where id = p_job;
end $$;

create or replace function public.editorial_month_spend(p_kind text) returns numeric
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.can_see_editorial() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return (select coalesce(sum(case when a.status = 'reserved' then a.estimated_cost_usd else a.cost_usd end), 0) from public.generation_attempts a
          where a.kind = p_kind and a.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'));
end $$;

-- ---------------------------------------------------------------- agendador e worker (somente service_role)
-- Cria as tarefas cuja janela chegou (dia da semana + horário em Brasília). A chave da janela evita duplicar.
-- Só cria dentro de 3 h após o horário, para não gerar atrasados ao religar.
create or replace function authz.editorial_enqueue_due() returns int
language plpgsql security definer set search_path = '' as $$
declare c public.editorial_configs; v_local timestamp := now() at time zone 'America/Sao_Paulo'; n int := 0; v_key text;
begin
  for c in select * from public.editorial_configs where enabled for update skip locked loop
    if extract(dow from v_local)::int = any(c.weekdays) and v_local::time >= c.run_time and v_local::time < c.run_time + interval '3 hours'
       and authz.editorial_week_count(c.kind) < c.weekly_limit then
      v_key := to_char(v_local::date, 'YYYY-MM-DD') || 'T' || to_char(c.run_time, 'HH24:MI');
      insert into public.generation_jobs(kind, trigger, window_key, config_snapshot)
      values (c.kind, 'schedule', v_key, to_jsonb(c) - 'updated_by' - 'updated_at')
      on conflict (kind, window_key) do nothing;
      if found then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;

-- Claim atômico com lease. Recupera tarefas cujo lease venceu (worker caiu ou estourou o tempo).
create or replace function public.editorial_claim(p_lease_seconds int default 180)
returns setof public.generation_jobs language plpgsql security definer set search_path = '' as $$
declare v public.generation_jobs; v_enabled boolean;
begin
  loop
    select * into v from public.generation_jobs
    where (status = 'queued' and next_attempt_at <= now()) or (status = 'running' and lease_until < now())
    order by next_attempt_at, created_at limit 1 for update skip locked;
    if not found then return; end if;
    select enabled into v_enabled from public.editorial_configs where kind = v.kind;
    if not v_enabled or v.cancel_requested then
      update public.generation_jobs set status = 'cancelled', finished_at = now(), lease_until = null,
        error = case when v.cancel_requested then 'Cancelada no painel' else 'Automação desligada' end where id = v.id;
      continue;
    end if;
    if v.attempts >= v.max_attempts then
      -- Lease vencido na última tentativa: falha terminal visível.
      update public.generation_attempts set status = 'failed', error = 'Tempo esgotado', finished_at = now() where job_id = v.id and status = 'reserved';
      update public.generation_jobs set status = 'failed', finished_at = now(), lease_until = null, error = coalesce(v.error, 'Tempo esgotado nas tentativas') where id = v.id;
      if v.phase = 'pieces' and v.campaign_id is not null then
        update public.campaigns set review_status = 'in_review' where id = v.campaign_id and review_status = 'generating';
      end if;
      continue;
    end if;
    -- Reserva órfã de tentativa anterior (crash) deixa de contar como custo.
    update public.generation_attempts set status = 'failed', error = 'Tentativa interrompida', finished_at = now() where job_id = v.id and status = 'reserved';
    update public.generation_jobs set status = 'running', attempts = attempts + 1, lease_until = now() + make_interval(secs => least(greatest(p_lease_seconds, 30), 600)),
      started_at = coalesce(started_at, now())
    where id = v.id returning * into v;
    return next v;
    return;
  end loop;
end $$;

-- Reserva de orçamento antes de chamar o provedor (texto). Recusa com o orçamento esgotado.
create or replace function public.editorial_reserve(p_job uuid, p_estimated numeric, p_model text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare j public.generation_jobs; c public.editorial_configs; v_month numeric; v_id uuid;
begin
  select * into j from public.generation_jobs where id = p_job and status = 'running' for update;
  if not found then raise exception 'Tarefa não está em execução' using errcode = '22023'; end if;
  select * into c from public.editorial_configs where kind = j.kind for update;
  select coalesce(sum(case when a.status = 'reserved' then a.estimated_cost_usd else a.cost_usd end), 0) into v_month from public.generation_attempts a
  where a.kind = j.kind and a.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_month + coalesce(p_estimated, 0) > c.monthly_budget_usd then
    raise exception 'Orçamento mensal da automação atingido' using errcode = 'P0001', hint = 'budget';
  end if;
  insert into public.generation_attempts(job_id, kind, attempt, phase, estimated_cost_usd, model)
  values (j.id, j.kind, j.attempts, j.phase, coalesce(p_estimated, 0), p_model) returning id into v_id;
  return v_id;
end $$;

-- Falha: transitória volta para a fila com backoff (1, 2, 4 min…) até o limite; senão falha terminal visível.
create or replace function public.editorial_fail(p_job uuid, p_attempt uuid, p_error text, p_transient boolean,
  p_in int default 0, p_out int default 0, p_cost numeric default 0, p_latency int default null) returns text
language plpgsql security definer set search_path = '' as $$
declare j public.generation_jobs; v_terminal boolean;
begin
  if p_attempt is not null then
    update public.generation_attempts set status = 'failed', error = left(p_error, 500), input_tokens = coalesce(p_in, 0), output_tokens = coalesce(p_out, 0),
      cost_usd = coalesce(p_cost, 0), latency_ms = p_latency, finished_at = now()
    where id = p_attempt and status = 'reserved';
  end if;
  select * into j from public.generation_jobs where id = p_job for update;
  if not found or j.status <> 'running' then return 'ignored'; end if;
  v_terminal := not p_transient or j.attempts >= j.max_attempts or j.cancel_requested;
  update public.generation_jobs set cost_usd = cost_usd + coalesce(p_cost, 0), error = left(p_error, 500), lease_until = null,
    status = case when j.cancel_requested then 'cancelled' when v_terminal then 'failed' else 'queued' end,
    next_attempt_at = case when v_terminal then next_attempt_at else now() + make_interval(mins => power(2, j.attempts - 1)::int) end,
    finished_at = case when v_terminal then now() end
  where id = p_job;
  if v_terminal and j.phase = 'pieces' and j.campaign_id is not null then
    update public.campaigns set review_status = 'in_review' where id = j.campaign_id and review_status = 'generating';
  end if;
  return case when j.cancel_requested then 'cancelled' when v_terminal then 'failed' else 'retry' end;
end $$;

create or replace function authz.notify_editorial_reviewers(p_event text, p_title text, p_link text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  for u in select distinct m.user_id from public.memberships m join public.roles r on r.id = m.role_id
           join public.role_permissions rp on rp.role_id = r.id and rp.permission_key = 'content.approve'
           where m.status = 'active' and r.scope = 'network' loop
    perform authz.notify(u, p_event, p_title, 'Rascunho gerado pela automação editorial aguardando revisão humana.', p_link);
  end loop;
end $$;
revoke all on function authz.notify_editorial_reviewers(text, text, text) from public, anon, authenticated;

-- Conclusão da etapa de texto: cria o rascunho EM REVISÃO (nunca publica) na mesma transação. Idempotente por tarefa.
create or replace function public.editorial_complete_text(p_job uuid, p_attempt uuid, p_payload jsonb, p_in int, p_out int, p_cost numeric,
  p_model text, p_latency int, p_provider_id text, p_prompt_version text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare j public.generation_jobs; s jsonb; v_post uuid; v_ver uuid; v_camp uuid; v_has_tpl boolean; v_type text; v_cta text;
begin
  update public.generation_attempts set status = 'succeeded', input_tokens = coalesce(p_in, 0), output_tokens = coalesce(p_out, 0), cost_usd = coalesce(p_cost, 0),
    model = p_model, latency_ms = p_latency, provider_id = left(p_provider_id, 200), finished_at = now()
  where id = p_attempt and status = 'reserved';
  select * into j from public.generation_jobs where id = p_job for update;
  if not found or j.status <> 'running' or j.phase <> 'text' then raise exception 'Tarefa não está na etapa de texto' using errcode = '22023'; end if;
  update public.generation_jobs set cost_usd = cost_usd + coalesce(p_cost, 0), model = p_model, prompt_version = p_prompt_version, output = p_payload where id = p_job;
  if j.cancel_requested then
    update public.generation_jobs set status = 'cancelled', error = 'Cancelada no painel', finished_at = now(), lease_until = null where id = p_job;
    return null;
  end if;
  if j.feed_post_id is not null or j.campaign_id is not null then return coalesce(j.feed_post_id, j.campaign_id); end if;
  s := j.config_snapshot;

  if j.kind = 'feed_post' then
    v_type := coalesce(nullif(p_payload->>'category', ''), 'boas_praticas');
    if v_type not in ('comunicado', 'campanha', 'treinamento', 'sazonal', 'boas_praticas') then v_type := 'boas_praticas'; end if;
    v_cta := nullif(p_payload->>'cta_route', '');
    if v_cta is not null and v_cta !~ '^/portal(/[a-z0-9/_-]*)?$' then v_cta := null; end if;
    insert into public.feed_posts(status, origin, created_by, generation_job_id) values ('in_review', 'ia', j.requested_by, j.id) returning id into v_post;
    insert into public.feed_post_versions(post_id, version, title, body, post_type, cta_route, cta_label, must_read, author_id)
    values (v_post, 1, trim(p_payload->>'title'), trim(p_payload->>'body'), v_type, v_cta,
            case when v_cta is null then null else nullif(left(trim(coalesce(p_payload->>'cta_label', '')), 40), '') end, false, null)
    returning id into v_ver;
    update public.feed_posts set current_version_id = v_ver where id = v_post;
    insert into public.content_audiences(content_type, content_id, kind, target_id, target_role)
    select 'feed_post', v_post, e->>'kind', (e->>'target_id')::uuid, e->>'target_role' from jsonb_array_elements(s->'audience') e;
    update public.generation_jobs set feed_post_id = v_post, status = 'succeeded', finished_at = now(), lease_until = null, error = null where id = p_job;
    perform authz.notify_editorial_reviewers('editorial:' || j.id, 'Rascunho do Boi Conecta para revisar', '/admin/conecta/' || v_post);
    return v_post;
  end if;

  v_has_tpl := coalesce(jsonb_array_length(s->'template_ids'), 0) > 0;
  insert into public.campaigns(title, description, audience_type, objective, instructions, captions, cta_text, status, origin, generation_job_id, review_status, created_by)
  values (left(trim(p_payload->>'title'), 120), left(p_payload->>'concept', 2000), coalesce(s->>'campaign_audience_type', 'B2C'), left(p_payload->>'objective', 500),
          left(p_payload->>'briefing', 4000), left(p_payload->>'caption', 4000), left(p_payload->>'cta', 120), 'draft', 'ia', j.id,
          case when v_has_tpl then 'generating' else 'in_review' end, j.requested_by)
  returning id into v_camp;
  insert into public.content_audiences(content_type, content_id, kind, target_id, target_role)
  select 'campaign', v_camp, e->>'kind', (e->>'target_id')::uuid, e->>'target_role' from jsonb_array_elements(s->'audience') e;
  if v_has_tpl then
    update public.generation_jobs set campaign_id = v_camp, phase = 'pieces', status = 'queued', attempts = 0, next_attempt_at = now(), lease_until = null, error = null where id = p_job;
  else
    update public.generation_jobs set campaign_id = v_camp, status = 'succeeded', finished_at = now(), lease_until = null, error = null where id = p_job;
    perform authz.notify_editorial_reviewers('editorial:' || j.id, 'Campanha gerada para revisar', '/admin/marketing/' || v_camp);
  end if;
  return v_camp;
end $$;

-- Peças (render determinístico dos templates; sem custo de IA). Uma peça por chamada (limite de CPU do render):
-- registra os arquivos já gravados no Storage; com p_done, conclui; senão a tarefa volta para a fila para a próxima peça.
create or replace function public.editorial_complete_pieces(p_job uuid, p_assets jsonb, p_done boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.generation_jobs;
begin
  select * into j from public.generation_jobs where id = p_job for update;
  if not found or j.status <> 'running' or j.phase <> 'pieces' or j.campaign_id is null then raise exception 'Tarefa não está na etapa de peças' using errcode = '22023'; end if;
  insert into public.campaign_assets(campaign_id, title, format, storage_path, file_name, mime, size_bytes, position, created_by)
  select j.campaign_id, left(a->>'title', 120), left(a->>'format', 60), a->>'storage_path', left(a->>'file_name', 200), a->>'mime', (a->>'size_bytes')::bigint,
    (a->>'position')::int, j.requested_by
  from jsonb_array_elements(coalesce(p_assets, '[]')) a
  on conflict (storage_path) do nothing;
  if j.cancel_requested then
    update public.generation_jobs set status = 'cancelled', error = 'Cancelada no painel', finished_at = now(), lease_until = null where id = p_job;
    update public.campaigns set review_status = 'in_review' where id = j.campaign_id and review_status = 'generating';
    return;
  end if;
  if not p_done then
    update public.generation_jobs set status = 'queued', attempts = 0, next_attempt_at = now(), lease_until = null where id = p_job;
    return;
  end if;
  update public.campaigns set review_status = 'in_review' where id = j.campaign_id and review_status = 'generating';
  update public.generation_jobs set status = 'succeeded', finished_at = now(), lease_until = null, error = null where id = p_job;
  perform authz.notify_editorial_reviewers('editorial:' || j.id, 'Campanha gerada para revisar', '/admin/marketing/' || j.campaign_id);
end $$;

-- Acorda o worker (pg_net) quando há trabalho. URL e segredo vêm do Vault; sem eles, as tarefas ficam na fila (visível no painel).
create extension if not exists pg_net;
create or replace function authz.editorial_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  perform authz.editorial_enqueue_due();
  if not exists (select 1 from public.generation_jobs where (status = 'queued' and next_attempt_at <= now()) or (status = 'running' and lease_until < now())) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'editorial_worker_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'editorial_worker_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url, body := '{"action":"work"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-editorial-secret', v_secret), timeout_milliseconds := 5000);
end $$;

revoke all on function authz.editorial_enqueue_due(), authz.editorial_tick(), authz.editorial_week_count(text), authz.editorial_on_disable(),
  authz.editorial_config_stamp(), authz.campaign_ia_guard() from public, anon, authenticated;
revoke all on function public.editorial_claim(int), public.editorial_reserve(uuid, numeric, text),
  public.editorial_fail(uuid, uuid, text, boolean, int, int, numeric, int),
  public.editorial_complete_text(uuid, uuid, jsonb, int, int, numeric, text, int, text, text), public.editorial_complete_pieces(uuid, jsonb, boolean),
  public.editorial_request_job(text), public.editorial_cancel_job(uuid), public.editorial_retry_job(uuid), public.editorial_month_spend(text),
  public.review_campaign(uuid, text, text), public.resubmit_campaign(uuid) from public, anon, authenticated;
grant execute on function public.editorial_claim(int), public.editorial_reserve(uuid, numeric, text),
  public.editorial_fail(uuid, uuid, text, boolean, int, int, numeric, int),
  public.editorial_complete_text(uuid, uuid, jsonb, int, int, numeric, text, int, text, text), public.editorial_complete_pieces(uuid, jsonb, boolean) to service_role;
grant execute on function public.editorial_request_job(text), public.editorial_cancel_job(uuid), public.editorial_retry_job(uuid), public.editorial_month_spend(text),
  public.review_campaign(uuid, text, text), public.resubmit_campaign(uuid) to authenticated;

select cron.schedule('editorial-tick', '* * * * *', 'select authz.editorial_tick()');
