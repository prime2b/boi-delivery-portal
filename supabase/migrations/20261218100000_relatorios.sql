-- P9 · Relatórios do painel (PRD §6): indicadores reais de uso, com período, denominadores explícitos e escopo por
-- permissão. Sem pedidos, receitas ou royalties. Inclui o registro de downloads feitos pelo portal (antes não gravado).

insert into public.permissions(key, description) values ('reports.view', 'Consultar relatórios de uso da rede') on conflict do nothing;
insert into public.role_permissions(role_id, permission_key)
select id, 'reports.view' from public.roles where key in ('superadmin', 'gestor') on conflict do nothing;

-- ------------------------------------------------------------------ downloads iniciados no portal
-- O app registra o download depois de obter a URL assinada. A política só aceita conteúdo que o próprio usuário enxerga
-- (as subconsultas rodam com a RLS de quem insere), então não dá para registrar download de arquivo alheio.
create table public.download_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('document_version', 'campaign_asset')),
  content_id uuid not null,
  created_at timestamptz not null default now()
);
create index download_events_period_idx on public.download_events(created_at, content_type);
create index download_events_user_idx on public.download_events(user_id);
alter table public.download_events enable row level security;
create policy download_events_insert on public.download_events for insert to authenticated with check (
  user_id = (select auth.uid()) and (
    (content_type = 'document_version' and exists (select 1 from public.document_versions v where v.id = content_id))
    or (content_type = 'campaign_asset' and exists (select 1 from public.campaign_assets a where a.id = content_id))
  )
);
grant insert (content_type, content_id) on public.download_events to authenticated;
grant all on public.download_events to service_role;

-- ------------------------------------------------------------------ relatório consolidado
-- Período em datas de Brasília (inclusive). Usuários de franquia = vínculo ativo em papel de franquia, franquia ativa;
-- equipe da franqueadora fica fora dos denominadores de uso (PRD §12: excluir usuários internos).
create or replace function public.admin_usage_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz;
  v_to timestamptz;
  v_users uuid[];
  v_out jsonb;
  v_costs jsonb := null;
begin
  if not authz.has_permission('reports.view') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Período inválido' using errcode = '22023'; end if;
  if p_to - p_from > 366 then raise exception 'Período máximo de 1 ano' using errcode = '22023'; end if;
  v_from := (p_from::timestamp at time zone 'America/Sao_Paulo');
  v_to := ((p_to + 1)::timestamp at time zone 'America/Sao_Paulo');

  select coalesce(array_agg(distinct m.user_id), '{}') into v_users
  from public.memberships m
  join public.roles r on r.id = m.role_id and r.scope = 'franchise'
  join public.franchises f on f.id = m.franchise_id and f.status = 'active'
  where m.status = 'active';

  v_out := jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'users', (
      select jsonb_build_object(
        'franchise_users', cardinality(v_users),
        'activated', (select count(*) from auth.users u where u.id = any(v_users) and u.last_sign_in_at is not null),
        'active_in_period', (
          select count(distinct x.uid) from (
            select u.id uid from auth.users u where u.id = any(v_users) and u.last_sign_in_at >= v_from and u.last_sign_in_at < v_to
            union all select d.user_id from public.document_reads d where d.read_at >= v_from and d.read_at < v_to
            union all select fr.user_id from public.feed_reads fr where fr.read_at >= v_from and fr.read_at < v_to
            union all select de.user_id from public.download_events de where de.created_at >= v_from and de.created_at < v_to
            union all select lp.user_id from public.lesson_progress lp where lp.updated_at >= v_from and lp.updated_at < v_to
            union all select t.requester_id from public.tickets t where t.created_at >= v_from and t.created_at < v_to
            union all select tm.author_id from public.ticket_messages tm where tm.created_at >= v_from and tm.created_at < v_to
            union all select s.author_id from public.suggestions s where s.created_at >= v_from and s.created_at < v_to
            union all select sv.created_by from public.studio_versions sv where sv.created_at >= v_from and sv.created_at < v_to
            union all select a.user_id from public.ai_usage_events a where a.created_at >= v_from and a.created_at < v_to
            union all select mu.user_id from public.map_usage_events mu where mu.created_at >= v_from and mu.created_at < v_to
          ) x where x.uid = any(v_users)
        ),
        'staff_users', (select count(distinct m.user_id) from public.memberships m join public.roles r on r.id = m.role_id and r.scope = 'network' where m.status = 'active'),
        'pending_invitations', (select count(*) from public.invitations i where i.status = 'pending' and i.expires_at > now())
      )
    ),
    -- Leituras obrigatórias: situação atual das versões vigentes que exigem leitura (público elegível × confirmações).
    'required_reads', (
      select jsonb_build_object(
        'documents', count(*),
        'expected', coalesce(sum(e.expected), 0),
        'done', coalesce(sum(e.done), 0)
      ) from (
        select (select count(*) from authz.audience_user_ids('document', d.id)) expected,
               (select count(*) from public.document_reads r where r.document_version_id = d.current_version_id
                  and r.user_id in (select authz.audience_user_ids('document', d.id))) done
        from public.documents d join public.document_versions v on v.id = d.current_version_id
        where d.status = 'published' and v.requires_read
      ) e
    ),
    'feed', (
      select jsonb_build_object(
        'published_in_period', (select count(*) from public.feed_posts p where p.published_at >= v_from and p.published_at < v_to),
        'reads_in_period', (select count(*) from public.feed_reads r where r.read_at >= v_from and r.read_at < v_to and r.user_id = any(v_users)),
        'must_read_expected', coalesce(sum(e.expected), 0),
        'must_read_done', coalesce(sum(e.done), 0)
      ) from (
        select (select count(*) from authz.audience_user_ids('feed_post', p.id)) expected,
               (select count(*) from public.feed_reads r where r.post_version_id = p.published_version_id
                  and r.user_id in (select authz.audience_user_ids('feed_post', p.id))) done
        from public.feed_posts p join public.feed_post_versions v on v.id = p.published_version_id
        where p.status = 'published' and v.must_read
      ) e
    ),
    'downloads', (
      select jsonb_build_object(
        'total', count(*),
        'documents', count(*) filter (where de.content_type = 'document_version'),
        'campaign_assets', count(*) filter (where de.content_type = 'campaign_asset'),
        'users', count(distinct de.user_id)
      ) from public.download_events de
      where de.created_at >= v_from and de.created_at < v_to and de.user_id = any(v_users)
    ),
    'learning', jsonb_build_object(
      'certificates', (select count(*) from public.certificates c where c.issued_at >= v_from and c.issued_at < v_to and c.user_id = any(v_users)),
      'lessons_completed', (select count(*) from public.lesson_progress lp where lp.completed_at >= v_from and lp.completed_at < v_to and lp.user_id = any(v_users)),
      'learners', (select count(distinct lp.user_id) from public.lesson_progress lp where lp.updated_at >= v_from and lp.updated_at < v_to and lp.user_id = any(v_users))
    ),
    'onboarding', jsonb_build_object(
      'active', (select count(*) from public.onboarding_assignments a where a.status = 'active'),
      'completed_in_period', (select count(*) from public.onboarding_assignments a where a.completed_at >= v_from and a.completed_at < v_to),
      'evidence_pending', (select count(*) from public.onboarding_progress p join public.onboarding_assignments a on a.id = p.assignment_id
                           where a.status = 'active' and p.status = 'submitted')
    ),
    'tickets', (
      select jsonb_build_object(
        'opened', count(*),
        'by_status', coalesce((select jsonb_object_agg(s.status, s.n) from (
            select t2.status, count(*) n from public.tickets t2 where t2.created_at >= v_from and t2.created_at < v_to group by t2.status) s), '{}'::jsonb),
        'first_response_measured', count(*) filter (where t.first_responded_at is not null),
        'first_response_on_time', count(*) filter (where t.first_responded_at is not null and t.first_responded_at <= t.first_response_due_at),
        'resolution_measured', count(*) filter (where t.resolved_at is not null),
        'resolution_on_time', count(*) filter (where t.resolved_at is not null and t.resolved_at <= t.resolution_due_at),
        'open_overdue_now', (select count(*) from public.tickets t3 where t3.status not in ('resolvido', 'encerrado') and t3.resolution_due_at < now()),
        'satisfaction_count', (select count(*) from public.satisfaction_reviews sr where sr.created_at >= v_from and sr.created_at < v_to),
        'satisfaction_avg', (select round(avg(sr.rating)::numeric, 2) from public.satisfaction_reviews sr where sr.created_at >= v_from and sr.created_at < v_to)
      ) from public.tickets t where t.created_at >= v_from and t.created_at < v_to
    ),
    'pending_now', jsonb_build_object(
      'feed_in_review', (select count(*) from public.feed_posts p where p.status = 'in_review'),
      'campaigns_in_review', (select count(*) from public.campaigns c where c.origin = 'ia' and c.review_status = 'in_review' and c.status <> 'archived'),
      'studio_in_review', (select count(*) from public.studio_projects s where s.status = 'in_review'),
      'suggestions_untriaged', (select count(*) from public.suggestions s where s.status = 'recebida'),
      'documents_infected', (select count(*) from public.document_versions v where v.scan_status = 'infected')
    )
  );

  -- Custos e falhas de IA/mapa: só para quem configura IA ou a plataforma (PRD §3: consultar custos é permissão separada).
  if authz.has_permission('ai.configure') or authz.has_permission('settings.manage') then
    v_costs := jsonb_build_object(
      'boi_ia', (select jsonb_build_object('calls', count(*), 'failed', count(*) filter (where a.status = 'failed'), 'cost_usd', coalesce(sum(a.cost_usd), 0))
                 from public.ai_usage_events a where a.created_at >= v_from and a.created_at < v_to),
      'studio', (select jsonb_build_object('calls', count(*), 'failed', count(*) filter (where g.status = 'failed'), 'cost_usd', coalesce(sum(g.cost_usd), 0))
                 from public.studio_generations g where g.created_at >= v_from and g.created_at < v_to),
      'mapa', (select jsonb_build_object('calls', count(*), 'failed', count(*) filter (where m.status = 'failed'), 'cost_usd', coalesce(sum(m.cost_usd), 0))
               from public.map_usage_events m where m.created_at >= v_from and m.created_at < v_to),
      'automacao', (select jsonb_build_object('calls', count(*), 'failed', count(*) filter (where g.status = 'failed'), 'cost_usd', coalesce(sum(g.cost_usd), 0))
                    from public.generation_attempts g where g.created_at >= v_from and g.created_at < v_to)
    );
  end if;
  return v_out || jsonb_build_object('costs', v_costs);
end $$;
revoke all on function public.admin_usage_report(date, date) from public, anon;
grant execute on function public.admin_usage_report(date, date) to authenticated;
