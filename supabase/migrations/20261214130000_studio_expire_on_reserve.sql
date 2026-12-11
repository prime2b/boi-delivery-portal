-- P5 · Marketing Studio: reservas órfãs expiram também na reserva seguinte.
-- Na homologação (11/12/2026), uma separação em camadas encerrada por falta de memória deixou a geração em 'reserved'.
-- A expiração (15 min) só rodava ao abrir o painel de uso, e a reserva órfã seguia contando no orçamento mensal.
-- Mesma assinatura e mesmos grants de studio_reserve (create or replace).

create or replace function public.studio_reserve(p_user uuid, p_mode text, p_prompt text, p_project uuid, p_input uuid, p_correlation text,
  p_images int default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.studio_settings; v_used int; v_month numeric; v_id uuid; v_cost numeric;
begin
  -- Reservas órfãs (função encerrada pelo provedor de execução antes de finalizar) saem do orçamento e do limite
  -- diário aqui, sem depender de alguém abrir o painel de uso.
  perform authz.studio_expire_reservations();
  if p_images is null or p_images < 1 or p_images > 8 then raise exception 'Quantidade de imagens inválida' using errcode = '22023'; end if;
  select * into s from public.studio_settings where id for update;
  if not s.enabled then raise exception 'IA visual desativada pela franqueadora' using errcode = 'P0001', hint = 'disabled'; end if;
  if p_mode = 'remove_background' and not s.background_removal_verified then
    raise exception 'Remoção de fundo ainda não validada' using errcode = 'P0001', hint = 'unavailable';
  end if;
  select count(*) into v_used from public.studio_generations g where g.user_id = p_user and g.status in ('reserved', 'succeeded')
    and g.created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_used >= s.user_daily_generations then raise exception 'Limite diário de gerações atingido' using errcode = 'P0001', hint = 'daily_limit'; end if;
  v_cost := s.price_per_image_usd * p_images;
  select coalesce(sum(case when g.status = 'reserved' then g.estimated_cost_usd else g.cost_usd end), 0) into v_month
  from public.studio_generations g
  where g.created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  if v_month + v_cost > s.monthly_budget_usd then
    raise exception 'Orçamento mensal de IA visual atingido' using errcode = 'P0001', hint = 'budget';
  end if;
  insert into public.studio_generations(user_id, project_id, mode, prompt, input_asset_id, status, model, estimated_cost_usd, correlation_id, images)
  values (p_user, p_project, p_mode, left(p_prompt, 4000), p_input, 'reserved', s.image_model, v_cost, p_correlation, p_images)
  returning id into v_id;
  return v_id;
end $$;
