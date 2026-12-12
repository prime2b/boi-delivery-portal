-- P9 · FR-12: preferências por categoria e registro de entrega.
-- Só categorias informativas podem ser desligadas. Leitura obrigatória (documento com requires_read, comunicado
-- must_read), chamados, sugestões, onboarding, Studio, automação editorial e boas-vindas são sempre entregues.
-- Canal único hoje: caixa de entrada ('inbox'). E-mail transacional fica "não configurado" até haver provedor autorizado.

create or replace function public.notification_category(p_event_key text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case split_part(p_event_key, ':', 1)
    when 'feed' then 'conecta'
    when 'document' then 'documentos'
    when 'campaign' then 'marketing'
    when 'template' then 'marketing'
    when 'course' then 'ensina'
    when 'certificate' then 'ensina'
    when 'ticket' then 'atendimento'
    when 'suggestion' then 'sugestoes'
    when 'studio_submit' then 'studio'
    when 'studio_review' then 'studio'
    when 'studio_revoke' then 'studio'
    when 'editorial' then 'automacao'
    when 'welcome' then 'conta'
    else case when p_event_key like 'onboarding%' then 'onboarding' else 'outros' end
  end
$$;

create table public.notification_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  category text not null check (category in ('conecta', 'documentos', 'marketing', 'ensina')),
  inbox_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);
alter table public.notification_preferences enable row level security;
create policy notification_preferences_own on public.notification_preferences
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;
create trigger notification_preferences_updated before update on public.notification_preferences
  for each row execute function authz.set_updated_at();

create table public.notification_deliveries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null,
  category text not null,
  channel text not null default 'inbox' check (channel in ('inbox', 'email')),
  status text not null check (status in ('delivered', 'skipped_preference', 'failed')),
  detail text,
  created_at timestamptz not null default now(),
  unique (user_id, event_key, channel)
);
create index notification_deliveries_created on public.notification_deliveries (created_at desc);
alter table public.notification_deliveries enable row level security;
-- Leitura só do próprio registro; o histórico agregado do painel passa por admin_notification_history.
create policy notification_deliveries_own on public.notification_deliveries for select to authenticated using (user_id = (select auth.uid()));
grant select on public.notification_deliveries to authenticated;
grant all on public.notification_deliveries to service_role;

-- Obrigatória? Leitura obrigatória vem da versão publicada; categorias fora da lista configurável são sempre obrigatórias.
create or replace function authz.notification_is_mandatory(p_event_key text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare cat text := public.notification_category(p_event_key); ref uuid;
begin
  if cat not in ('conecta', 'documentos', 'marketing', 'ensina') then return true; end if;
  begin ref := split_part(p_event_key, ':', 2)::uuid; exception when others then return false; end;
  if cat = 'conecta' then return coalesce((select must_read from public.feed_post_versions where id = ref), false); end if;
  if cat = 'documentos' then return coalesce((select requires_read from public.document_versions where id = ref), false); end if;
  return false;
end $$;

create or replace function authz.notifications_apply_preferences() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cat text := public.notification_category(new.event_key);
begin
  if not authz.notification_is_mandatory(new.event_key) and exists (
    select 1 from public.notification_preferences p where p.user_id = new.user_id and p.category = cat and not p.inbox_enabled
  ) then
    insert into public.notification_deliveries(user_id, event_key, category, channel, status)
    values (new.user_id, new.event_key, cat, 'inbox', 'skipped_preference') on conflict do nothing;
    return null;
  end if;
  return new;
end $$;

create or replace function authz.notifications_log_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notification_deliveries(user_id, event_key, category, channel, status)
  values (new.user_id, new.event_key, public.notification_category(new.event_key), 'inbox', 'delivered')
  on conflict (user_id, event_key, channel) do update set status = 'delivered', created_at = now();
  return null;
end $$;

create trigger notifications_preferences before insert on public.notifications
  for each row execute function authz.notifications_apply_preferences();
create trigger notifications_delivery after insert on public.notifications
  for each row execute function authz.notifications_log_delivery();
revoke all on function authz.notification_is_mandatory(text), authz.notifications_apply_preferences(), authz.notifications_log_delivery() from public, anon, authenticated;

-- Histórico agregado por evento para o painel (sem conteúdo por pessoa). Exige audit.read.
create or replace function public.admin_notification_history(p_days int default 30)
returns table (event_key text, category text, title text, first_at timestamptz, delivered int, skipped int, read int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not authz.has_permission('audit.read') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
  select d.event_key, min(d.category), (select n.title from public.notifications n where n.event_key = d.event_key limit 1),
         min(d.created_at),
         count(*) filter (where d.status = 'delivered')::int,
         count(*) filter (where d.status = 'skipped_preference')::int,
         (select count(*) from public.notifications n where n.event_key = d.event_key and n.read_at is not null)::int
  from public.notification_deliveries d
  where d.created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 366)))
  group by d.event_key
  order by min(d.created_at) desc
  limit 200;
end $$;
revoke all on function public.admin_notification_history(int) from public, anon;
grant execute on function public.admin_notification_history(int) to authenticated;

-- Notificações já existentes entram no histórico como entregues na caixa de entrada.
insert into public.notification_deliveries(user_id, event_key, category, channel, status, created_at)
select user_id, event_key, public.notification_category(event_key), 'inbox', 'delivered', created_at from public.notifications
on conflict do nothing;
