-- P4 · Boi IA (FR-09): base de conhecimento com ACL, índice vetorial (pgvector), conversas privadas,
-- uso/custos com orçamento atômico, testes de perguntas e retenção (LGPD).
-- Princípio: a recuperação roda com o JWT do usuário e as políticas de chunk reaproveitam as regras de
-- visibilidade das fontes (documento vigente publicado + audiência, artigo publicado + audiência, aula de
-- curso publicado visível). Conteúdo revogado sai do índice por gatilho e nunca é retornado.

create extension if not exists vector with schema extensions;

alter table public.content_audiences drop constraint content_audiences_content_type_check;
alter table public.content_audiences add constraint content_audiences_content_type_check
  check (content_type in ('banner', 'document', 'campaign', 'feed_post', 'course', 'article'));
drop policy content_audiences_all on public.content_audiences;
create policy content_audiences_all on public.content_audiences for all to authenticated
  using (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
    or (content_type = 'article' and (select authz.has_permission('ai.configure')))
  )
  with check (
    (content_type = 'banner' and (select authz.has_permission('home.manage')))
    or (content_type in ('document', 'campaign', 'feed_post') and ((select authz.has_permission('content.edit')) or (select authz.has_permission('content.publish'))))
    or (content_type = 'course' and (select authz.has_permission('courses.manage')))
    or (content_type = 'article' and (select authz.has_permission('ai.configure')))
  );

-- ---------------------------------------------------------------- configuração (linha única)
create table public.ai_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,                 -- desligado até homologação e autorização
  provider text not null default 'openai' check (provider in ('openai')),
  chat_model text not null default 'gpt-5-mini' check (length(chat_model) between 2 and 80),
  embedding_model text not null default 'text-embedding-3-small' check (length(embedding_model) between 2 and 80),
  instructions text check (instructions is null or length(instructions) <= 4000),
  max_chunks int not null default 6 check (max_chunks between 1 and 12),
  min_similarity real not null default 0.30 check (min_similarity between 0 and 1),
  user_daily_messages int not null default 40 check (user_daily_messages between 1 and 1000),
  monthly_budget_usd numeric(10, 2) not null default 30 check (monthly_budget_usd >= 0),
  -- Preços por 1 milhão de tokens (US$), informados pelo administrador a partir da tabela oficial do provedor.
  price_input_mtok numeric(10, 4) not null default 0 check (price_input_mtok >= 0),
  price_output_mtok numeric(10, 4) not null default 0 check (price_output_mtok >= 0),
  price_embedding_mtok numeric(10, 4) not null default 0.02 check (price_embedding_mtok >= 0),
  retention_days int not null default 180 check (retention_days between 7 and 730),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.ai_settings(id) values (true);
create trigger ai_settings_updated before update on public.ai_settings for each row execute function authz.set_updated_at();
create trigger ai_settings_audit after insert or update or delete on public.ai_settings for each row execute function authz.audit_row();

-- ---------------------------------------------------------------- artigos da base (texto oficial)
create table public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) between 10 and 30000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger knowledge_articles_updated before update on public.knowledge_articles for each row execute function authz.set_updated_at();
create trigger knowledge_articles_audit after insert or update or delete on public.knowledge_articles for each row execute function authz.audit_row();

-- ---------------------------------------------------------------- índice vetorial
create table public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('document', 'article', 'lesson')),
  source_id uuid not null,
  document_version_id uuid references public.document_versions(id) on delete cascade,
  chunk_index int not null check (chunk_index >= 0),
  page int check (page is null or page >= 1),
  content text not null check (length(content) between 1 and 8000),
  tokens int not null default 0,
  embedding extensions.vector(1536) not null,
  embedding_model text not null,
  created_at timestamptz not null default now(),
  check ((source_type = 'document') = (document_version_id is not null))
);
create unique index knowledge_chunks_unique on public.knowledge_chunks(source_type, source_id, coalesce(document_version_id, '00000000-0000-0000-0000-000000000000'::uuid), chunk_index);
create index knowledge_chunks_source on public.knowledge_chunks(source_type, source_id);
create index knowledge_chunks_embedding on public.knowledge_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- Histórico de indexação (saúde do índice).
create table public.knowledge_index_runs (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('document', 'article', 'lesson')),
  source_id uuid not null,
  document_version_id uuid,
  status text not null check (status in ('running', 'succeeded', 'failed')),
  chunks int not null default 0,
  tokens int not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  error text check (error is null or length(error) <= 500),
  started_by uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index knowledge_index_runs_source on public.knowledge_index_runs(source_type, source_id, started_at desc);

-- ---------------------------------------------------------------- conversas privadas
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  title text not null default 'Nova conversa' check (length(title) between 1 and 120),
  scope_type text check (scope_type is null or scope_type in ('document', 'course')),
  scope_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope_type is null) = (scope_id is null))
);
create index ai_conversations_user on public.ai_conversations(user_id, updated_at desc);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) <= 20000),
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array'),
  status text not null default 'complete' check (status in ('complete', 'stopped', 'error', 'no_source', 'limited')),
  feedback smallint check (feedback is null or feedback in (-1, 1)),
  model text,
  created_at timestamptz not null default now()
);
create index ai_messages_conversation on public.ai_messages(conversation_id, created_at);

-- ---------------------------------------------------------------- uso e custos (sem conteúdo)
create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('chat', 'embedding', 'index')),
  status text not null check (status in ('reserved', 'succeeded', 'failed', 'no_source', 'stopped')),
  model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  estimated_cost_usd numeric(12, 6) not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  latency_ms int,
  error text check (error is null or length(error) <= 500),
  correlation_id text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ai_usage_events_created on public.ai_usage_events(created_at desc);
create index ai_usage_events_user_day on public.ai_usage_events(user_id, created_at) where kind = 'chat';

-- ---------------------------------------------------------------- testes de perguntas com referência
create table public.ai_eval_cases (
  id uuid primary key default gen_random_uuid(),
  question text not null check (length(trim(question)) between 5 and 500),
  expected_source_type text check (expected_source_type is null or expected_source_type in ('document', 'article', 'lesson')),
  expected_source_id uuid,
  expect_no_source boolean not null default false,
  last_result jsonb,
  last_run_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (expect_no_source or (expected_source_type is not null and expected_source_id is not null))
);

-- ---------------------------------------------------------------- visibilidade
create or replace function authz.article_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.knowledge_articles a where a.id = p_id and a.status = 'published')
     and authz.audience_matches('article', p_id)
$$;

create or replace function authz.lesson_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lessons l where l.id = p_id and authz.course_visible(l.course_id))
$$;

-- Um trecho só é visível se a fonte for visível AGORA ao usuário; para documentos, apenas a versão vigente.
create or replace function authz.chunk_visible(p_type text, p_source uuid, p_version uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_type
    when 'document' then exists (select 1 from public.documents d where d.id = p_source and d.current_version_id = p_version)
                         and authz.document_visible(p_source)
    when 'article' then authz.article_visible(p_source)
    when 'lesson' then authz.lesson_visible(p_source)
    else false end
$$;

-- Quem pode indexar a fonte (Edge Function ai-index revalida com o JWT do solicitante).
create or replace function public.can_index_source(p_type text, p_source uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.has_permission('ai.configure') and case p_type
    when 'document' then exists (select 1 from public.documents d where d.id = p_source and d.status = 'published' and d.current_version_id is not null)
    when 'article' then exists (select 1 from public.knowledge_articles a where a.id = p_source and a.status = 'published')
    when 'lesson' then exists (select 1 from public.lessons l join public.courses c on c.id = l.course_id where l.id = p_source and c.status = 'published')
    else false end
$$;

-- ---------------------------------------------------------------- RLS
alter table public.ai_settings enable row level security;
alter table public.knowledge_articles enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.knowledge_index_runs enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage_events enable row level security;
alter table public.ai_eval_cases enable row level security;

create policy ai_settings_select on public.ai_settings for select to authenticated using ((select authz.has_permission('ai.configure')));
create policy ai_settings_update on public.ai_settings for update to authenticated
  using ((select authz.has_permission('ai.configure'))) with check ((select authz.has_permission('ai.configure')));

create policy knowledge_articles_select on public.knowledge_articles for select to authenticated
  using ((select authz.has_permission('ai.configure')) or authz.article_visible(id));
create policy knowledge_articles_write on public.knowledge_articles for all to authenticated
  using ((select authz.has_permission('ai.configure'))) with check ((select authz.has_permission('ai.configure')));

-- Leitura do índice SÓ pelo que o usuário pode ver (inclusive administradores: não recuperam rascunhos).
create policy knowledge_chunks_select on public.knowledge_chunks for select to authenticated
  using (authz.chunk_visible(source_type, source_id, document_version_id));

create policy knowledge_index_runs_select on public.knowledge_index_runs for select to authenticated using ((select authz.has_permission('ai.configure')));

-- Conversas: somente o próprio usuário (administradores não leem conversas privadas).
create policy ai_conversations_own on public.ai_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy ai_conversations_insert on public.ai_conversations for insert to authenticated
  with check (user_id = (select auth.uid()) and authz.is_active_user());
create policy ai_conversations_update on public.ai_conversations for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_conversations_delete on public.ai_conversations for delete to authenticated using (user_id = (select auth.uid()));
create policy ai_messages_own on public.ai_messages for select to authenticated using (user_id = (select auth.uid()));

create policy ai_usage_select on public.ai_usage_events for select to authenticated using ((select authz.has_permission('ai.configure')));
create policy ai_eval_all on public.ai_eval_cases for all to authenticated
  using ((select authz.has_permission('ai.configure'))) with check ((select authz.has_permission('ai.configure')));

grant select, update (enabled, chat_model, embedding_model, instructions, max_chunks, min_similarity, user_daily_messages,
  monthly_budget_usd, price_input_mtok, price_output_mtok, price_embedding_mtok, retention_days) on public.ai_settings to authenticated;
grant select, insert, update, delete on public.knowledge_articles to authenticated;
grant select on public.knowledge_chunks to authenticated;
grant select on public.knowledge_index_runs to authenticated;
grant select, insert, delete on public.ai_conversations to authenticated;
grant update (title) on public.ai_conversations to authenticated;
grant select on public.ai_messages to authenticated;
grant select on public.ai_usage_events to authenticated;
grant select, insert, update, delete on public.ai_eval_cases to authenticated;
grant all on public.ai_settings, public.knowledge_articles, public.knowledge_chunks, public.knowledge_index_runs,
  public.ai_conversations, public.ai_messages, public.ai_usage_events, public.ai_eval_cases to service_role;

-- ---------------------------------------------------------------- recuperação (executa com o JWT do usuário)
-- SECURITY INVOKER: a política knowledge_chunks_select filtra a ACL ANTES de qualquer trecho sair do banco.
create or replace function public.match_knowledge(p_embedding extensions.vector(1536), p_k int default 6, p_min real default 0.3,
  p_scope_type text default null, p_scope_id uuid default null)
returns table (chunk_id uuid, source_type text, source_id uuid, document_version_id uuid, title text, version int, page int, content text, similarity real)
language sql stable security invoker set search_path = '' set hnsw.iterative_scan = 'relaxed_order' as $$
  with hits as (
    select k.*, (1 - (k.embedding operator(extensions.<=>) p_embedding))::real as sim
    from public.knowledge_chunks k
    where (p_scope_type is null
           or (p_scope_type = 'document' and k.source_type = 'document' and k.source_id = p_scope_id)
           or (p_scope_type = 'course' and k.source_type = 'lesson' and k.source_id in (select l.id from public.lessons l where l.course_id = p_scope_id)))
    order by k.embedding operator(extensions.<=>) p_embedding
    limit least(greatest(p_k, 1), 12) * 4
  )
  select h.id, h.source_type, h.source_id, h.document_version_id,
    case h.source_type
      when 'document' then (select d.title from public.documents d where d.id = h.source_id)
      when 'article' then (select a.title from public.knowledge_articles a where a.id = h.source_id)
      when 'lesson' then (select c.title || ' · ' || l.title from public.lessons l join public.courses c on c.id = l.course_id where l.id = h.source_id)
    end,
    (select v.version from public.document_versions v where v.id = h.document_version_id),
    h.page, h.content, h.sim
  from hits h
  where h.sim >= p_min
  order by h.sim desc
  limit least(greatest(p_k, 1), 12)
$$;

-- Estado público mínimo para a interface (sem expor configuração).
create or replace function public.ai_status() returns table (enabled boolean, daily_limit int, used_today int)
language sql stable security definer set search_path = '' as $$
  select s.enabled, s.user_daily_messages,
    (select count(*)::int from public.ai_usage_events e where e.user_id = auth.uid() and e.kind = 'chat'
       and e.status in ('reserved', 'succeeded', 'stopped')
       and e.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'))
  from public.ai_settings s
  where authz.is_active_user()
$$;

create or replace function public.ai_set_feedback(p_message uuid, p_value smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_value is not null and p_value not in (-1, 1) then raise exception 'Valor inválido' using errcode = '22023'; end if;
  update public.ai_messages set feedback = p_value where id = p_message and user_id = auth.uid() and role = 'assistant';
  if not found then raise exception 'Mensagem inexistente' using errcode = 'P0002'; end if;
end $$;

-- ---------------------------------------------------------------- orçamento atômico (somente service_role)
-- Serializa pela linha de configuração: duas chamadas simultâneas não estouram limite diário nem orçamento.
create or replace function public.ai_reserve(p_user uuid, p_estimated numeric, p_correlation text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.ai_settings; v_used int; v_month numeric; v_id uuid;
begin
  select * into s from public.ai_settings where id for update;
  if not s.enabled then raise exception 'Boi IA desativado pela franqueadora' using errcode = 'P0001', hint = 'disabled'; end if;
  select count(*) into v_used from public.ai_usage_events e where e.user_id = p_user and e.kind = 'chat'
    and e.status in ('reserved', 'succeeded', 'stopped')
    and e.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_used >= s.user_daily_messages then raise exception 'Limite diário de perguntas atingido' using errcode = 'P0001', hint = 'daily_limit'; end if;
  select coalesce(sum(case when e.status = 'reserved' then e.estimated_cost_usd else e.cost_usd end), 0) into v_month
  from public.ai_usage_events e
  where e.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_month + coalesce(p_estimated, 0) > s.monthly_budget_usd then
    raise exception 'Orçamento mensal de IA atingido' using errcode = 'P0001', hint = 'budget';
  end if;
  insert into public.ai_usage_events(user_id, kind, status, estimated_cost_usd, correlation_id)
  values (p_user, 'chat', 'reserved', coalesce(p_estimated, 0), p_correlation) returning id into v_id;
  return v_id;
end $$;

create or replace function public.ai_finalize(p_event uuid, p_status text, p_model text, p_in int, p_out int, p_cost numeric, p_latency int, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('succeeded', 'failed', 'no_source', 'stopped') then raise exception 'Status inválido' using errcode = '22023'; end if;
  update public.ai_usage_events set status = p_status, model = p_model, input_tokens = coalesce(p_in, 0), output_tokens = coalesce(p_out, 0),
    cost_usd = coalesce(p_cost, 0), latency_ms = p_latency, error = left(p_error, 500), finished_at = now()
  where id = p_event and status = 'reserved';
end $$;

-- ---------------------------------------------------------------- painel
create or replace function public.ai_knowledge_status()
returns table (source_type text, source_id uuid, title text, detail text, version_id uuid, chunks int, last_status text, last_error text, indexed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('ai.configure') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
  with src as (
    select 'document'::text as t, d.id, d.title, 'v' || v.version::text as detail, d.current_version_id as vid
    from public.documents d join public.document_versions v on v.id = d.current_version_id where d.status = 'published'
    union all
    select 'article', a.id, a.title, 'artigo', null::uuid from public.knowledge_articles a where a.status = 'published'
    union all
    select 'lesson', l.id, c.title || ' · ' || l.title, 'aula', null::uuid
    from public.lessons l join public.courses c on c.id = l.course_id where c.status = 'published' and coalesce(trim(l.content), '') <> ''
  )
  select s.t, s.id, s.title, s.detail, s.vid,
    (select count(*)::int from public.knowledge_chunks k where k.source_type = s.t and k.source_id = s.id
       and k.document_version_id is not distinct from s.vid),
    r.status, r.error, r.finished_at
  from src s
  left join lateral (select x.status, x.error, x.finished_at from public.knowledge_index_runs x
                     where x.source_type = s.t and x.source_id = s.id order by x.started_at desc limit 1) r on true
  order by s.t, s.title;
end $$;

create or replace function public.ai_usage_summary(p_days int default 30)
returns table (day date, questions int, no_source int, failed int, input_tokens bigint, output_tokens bigint, cost_usd numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('ai.configure') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
  select (e.created_at at time zone 'America/Sao_Paulo')::date,
    count(*) filter (where e.kind = 'chat')::int,
    count(*) filter (where e.status = 'no_source')::int,
    count(*) filter (where e.status = 'failed')::int,
    coalesce(sum(e.input_tokens), 0)::bigint, coalesce(sum(e.output_tokens), 0)::bigint, coalesce(sum(e.cost_usd), 0)
  from public.ai_usage_events e
  where e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
  group by 1 order by 1 desc;
end $$;

-- Feedback agregado: contagens apenas (sem conteúdo de conversas).
create or replace function public.ai_feedback_summary()
returns table (positive int, negative int, total_answers int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('ai.configure') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query select count(*) filter (where m.feedback = 1)::int, count(*) filter (where m.feedback = -1)::int, count(*)::int
  from public.ai_messages m where m.role = 'assistant';
end $$;

-- ---------------------------------------------------------------- revogação remove do índice
create or replace function authz.knowledge_prune_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'published' then
    delete from public.knowledge_chunks where source_type = 'document' and source_id = new.id;
  elsif new.current_version_id is distinct from old.current_version_id then
    delete from public.knowledge_chunks where source_type = 'document' and source_id = new.id and document_version_id is distinct from new.current_version_id;
  end if;
  return null;
end $$;
create trigger documents_knowledge_prune after update of status, current_version_id on public.documents
  for each row execute function authz.knowledge_prune_document();

create or replace function authz.knowledge_prune_article() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then delete from public.knowledge_chunks where source_type = 'article' and source_id = old.id; return null; end if;
  -- Arquivado ou texto alterado: o índice antigo sai (reindexação explícita pelo painel).
  if new.status <> 'published' or new.body is distinct from old.body or new.title is distinct from old.title then
    delete from public.knowledge_chunks where source_type = 'article' and source_id = new.id;
  end if;
  return null;
end $$;
create trigger knowledge_articles_prune after update or delete on public.knowledge_articles
  for each row execute function authz.knowledge_prune_article();

create or replace function authz.knowledge_prune_lesson() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then delete from public.knowledge_chunks where source_type = 'lesson' and source_id = old.id; return null; end if;
  if new.content is distinct from old.content or new.title is distinct from old.title then
    delete from public.knowledge_chunks where source_type = 'lesson' and source_id = new.id;
  end if;
  return null;
end $$;
create trigger lessons_knowledge_prune after update or delete on public.lessons
  for each row execute function authz.knowledge_prune_lesson();

create or replace function authz.knowledge_prune_course() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'published' then
    delete from public.knowledge_chunks where source_type = 'lesson' and source_id in (select l.id from public.lessons l where l.course_id = new.id);
  end if;
  return null;
end $$;
create trigger courses_knowledge_prune after update of status on public.courses
  for each row execute function authz.knowledge_prune_course();

-- ---------------------------------------------------------------- retenção (LGPD)
create or replace function authz.ai_purge_expired() returns void
language sql security definer set search_path = '' as $$
  delete from public.ai_conversations c
  where c.updated_at < now() - make_interval(days => (select s.retention_days from public.ai_settings s where s.id));
  -- Reservas órfãs (função interrompida) viram falha após 15 minutos para não bloquear limites.
  update public.ai_usage_events set status = 'failed', error = 'reserva expirada', finished_at = now()
  where status = 'reserved' and created_at < now() - interval '15 minutes';
$$;
select cron.schedule('boi-ia-retencao', '17 3 * * *', 'select authz.ai_purge_expired()');

-- ---------------------------------------------------------------- grants de funções
revoke all on function authz.article_visible(uuid), authz.lesson_visible(uuid), authz.chunk_visible(text, uuid, uuid) from public, anon;
grant execute on function authz.article_visible(uuid), authz.lesson_visible(uuid), authz.chunk_visible(text, uuid, uuid) to authenticated, service_role;
revoke all on function authz.knowledge_prune_document(), authz.knowledge_prune_article(), authz.knowledge_prune_lesson(),
  authz.knowledge_prune_course(), authz.ai_purge_expired() from public, anon, authenticated;
revoke all on function public.can_index_source(text, uuid), public.match_knowledge(extensions.vector, int, real, text, uuid),
  public.ai_status(), public.ai_set_feedback(uuid, smallint), public.ai_knowledge_status(), public.ai_usage_summary(int),
  public.ai_feedback_summary() from public, anon;
grant execute on function public.can_index_source(text, uuid), public.match_knowledge(extensions.vector, int, real, text, uuid),
  public.ai_status(), public.ai_set_feedback(uuid, smallint), public.ai_knowledge_status(), public.ai_usage_summary(int),
  public.ai_feedback_summary() to authenticated;
revoke all on function public.ai_reserve(uuid, numeric, text), public.ai_finalize(uuid, text, text, int, int, numeric, int, text) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, numeric, text), public.ai_finalize(uuid, text, text, int, int, numeric, int, text) to service_role;
