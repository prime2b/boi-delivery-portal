-- P9 · Configurações (PRD §6 e §9 "health checks reais e status independente por provedor"): estado real da plataforma
-- para quem administra (settings.manage). Nunca devolve valores de segredos, só se existem.

create or replace function public.platform_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('settings.manage') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return jsonb_build_object(
    'modules', jsonb_build_object(
      'boi_ia', (select jsonb_build_object('enabled', s.enabled, 'model', s.chat_model, 'monthly_budget_usd', s.monthly_budget_usd,
                  'prices_set', s.price_input_mtok is not null and s.price_output_mtok is not null) from public.ai_settings s limit 1),
      'studio', (select jsonb_build_object('enabled', s.enabled, 'model', s.image_model, 'monthly_budget_usd', s.monthly_budget_usd,
                  'prices_set', s.price_per_image_usd is not null) from public.studio_settings s limit 1),
      'mapa', (select jsonb_build_object('enabled', s.enabled, 'monthly_budget_usd', s.monthly_budget_usd, 'daily_budget_usd', s.daily_budget_usd,
                  'prices_set', s.search_price_usd is not null and s.details_price_usd is not null) from public.map_settings s limit 1),
      'automacao', (select jsonb_object_agg(c.kind, jsonb_build_object('enabled', c.enabled, 'monthly_budget_usd', c.monthly_budget_usd)) from public.editorial_configs c),
      'brand_kit_published', exists (select 1 from public.brand_kit_versions b where b.status = 'published')
    ),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active,
        'last_status', l.status, 'last_run', l.start_time,
        'failures_24h', (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '24 hours'))
        order by j.jobname)
      from cron.job j
      left join lateral (select d.status, d.start_time from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) l on true
    ), '[]'::jsonb),
    'vault', (select coalesce(jsonb_agg(s.name order by s.name), '[]'::jsonb) from vault.secrets s where s.name like 'editorial_%'),
    'security', jsonb_build_object(
      'staff_without_mfa', (
        select count(distinct m.user_id) from public.memberships m join public.roles r on r.id = m.role_id and r.scope = 'network'
        where m.status = 'active' and not exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified')),
      'malware_scan', 'not_configured'
    ),
    'checked_at', now()
  );
end $$;
revoke all on function public.platform_status() from public, anon;
grant execute on function public.platform_status() to authenticated;
