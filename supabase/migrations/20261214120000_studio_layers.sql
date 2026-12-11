-- P5 — Separação em camadas com IA (Nano Banana 3, "layer decomposition").
-- A imagem é dividida em 3 a 6 camadas de tela cheia (fundo reconstruído + elementos com transparência).
-- Cada camada é cobrada pelo provedor como uma imagem: a reserva de orçamento conta N imagens.
-- O trabalho roda em segundo plano na Edge Function; o cliente acompanha pelo registro da geração.

alter table public.studio_generations drop constraint studio_generations_mode_check;
alter table public.studio_generations add constraint studio_generations_mode_check
  check (mode in ('generate', 'edit', 'remove_background', 'decompose'));
alter table public.studio_generations
  add column images int not null default 1 check (images between 1 and 8),
  add column output_layers jsonb check (output_layers is null or jsonb_typeof(output_layers) = 'array');

alter table public.studio_assets drop constraint studio_assets_source_check;
alter table public.studio_assets add constraint studio_assets_source_check
  check (source in ('upload', 'generated', 'edited', 'layer'));

-- Reserva com quantidade de imagens (camadas). Substitui a versão de 6 parâmetros.
drop function public.studio_reserve(uuid, text, text, uuid, uuid, text);
create function public.studio_reserve(p_user uuid, p_mode text, p_prompt text, p_project uuid, p_input uuid, p_correlation text,
  p_images int default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.studio_settings; v_used int; v_month numeric; v_id uuid; v_cost numeric;
begin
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

-- Conclusão da separação: grava as camadas produzidas (refs do editor) e o custo real (camadas devolvidas × preço).
create function public.studio_finalize_layers(p_generation uuid, p_status text, p_cost numeric, p_latency int, p_error text,
  p_provider_id text, p_layers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('succeeded', 'failed') then raise exception 'Status inválido' using errcode = '22023'; end if;
  update public.studio_generations set status = p_status, cost_usd = coalesce(p_cost, 0), latency_ms = p_latency,
    error = left(p_error, 500), provider_id = left(p_provider_id, 200), output_layers = p_layers, finished_at = now()
  where id = p_generation and status = 'reserved' and mode = 'decompose';
end $$;

-- Pode gravar ativos oficiais (fotos dos templates)? Mesma regra da política de Storage do bucket studio-brand.
create function public.studio_can_edit_brand() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.is_active_user() and authz.has_permission('content.edit')
$$;

revoke all on function public.studio_reserve(uuid, text, text, uuid, uuid, text, int),
  public.studio_finalize_layers(uuid, text, numeric, int, text, text, jsonb), public.studio_can_edit_brand() from public, anon;
grant execute on function public.studio_reserve(uuid, text, text, uuid, uuid, text, int),
  public.studio_finalize_layers(uuid, text, numeric, int, text, text, jsonb) to service_role;
grant execute on function public.studio_can_edit_brand() to authenticated;
