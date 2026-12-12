-- Orçamento diário do mapa (teto de gasto da rede por dia, horário de Brasília). Nulo = sem teto diário.
alter table public.map_settings add column daily_budget_usd numeric(10, 2) check (daily_budget_usd is null or daily_budget_usd >= 0);
grant update (daily_budget_usd) on public.map_settings to authenticated;

create or replace function public.map_reserve(p_user uuid, p_kind text, p_franchise uuid, p_territory uuid, p_correlation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.map_settings; v_used int; v_month numeric; v_day numeric; v_price numeric; v_id uuid;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  perform authz.map_expire_reservations();
  select * into s from public.map_settings where id for update;
  if not s.enabled then raise exception 'Mapa desativado pela franqueadora' using errcode = 'P0001', hint = 'disabled'; end if;
  if p_kind not in ('search', 'details') then raise exception 'Tipo inválido' using errcode = '22023'; end if;
  v_price := case p_kind when 'search' then s.search_price_usd else s.details_price_usd end;
  select count(*) into v_used from public.map_usage_events e where e.user_id = p_user and e.status in ('reserved', 'succeeded')
    and e.created_at >= v_day_start;
  if v_used >= s.user_daily_requests then raise exception 'Limite diário de consultas ao mapa atingido' using errcode = 'P0001', hint = 'daily_limit'; end if;
  select coalesce(sum(case when e.status = 'reserved' then e.estimated_cost_usd else e.cost_usd end), 0),
         coalesce(sum(case when e.status = 'reserved' then e.estimated_cost_usd else e.cost_usd end) filter (where e.created_at >= v_day_start), 0)
    into v_month, v_day
  from public.map_usage_events e
  where e.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_month + v_price > s.monthly_budget_usd then raise exception 'Orçamento mensal do mapa atingido' using errcode = 'P0001', hint = 'budget'; end if;
  if s.daily_budget_usd is not null and v_day + v_price > s.daily_budget_usd then
    raise exception 'Orçamento diário do mapa atingido. Tente amanhã.' using errcode = 'P0001', hint = 'budget';
  end if;
  insert into public.map_usage_events(user_id, franchise_id, territory_id, kind, status, estimated_cost_usd, correlation_id)
  values (p_user, p_franchise, p_territory, p_kind, 'reserved', v_price, left(p_correlation, 100)) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.map_reserve(uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.map_reserve(uuid, text, uuid, uuid, text) to service_role;
