-- P1 · Operações sensíveis de vínculo (somente via funções com checagem de escopo) e inbox de notificações.

-- ---------------------------------------------------------------------------
-- Notificações (FR-12 base)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null,
  title text not null check (length(title) <= 160),
  body text check (body is null or length(body) <= 500),
  deep_link text check (deep_link is null or deep_link ~ '^/(portal|admin)(/|$)'),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, event_key) -- deduplicação por evento e destinatário
);
create index notifications_user_unread_idx on public.notifications(user_id, created_at desc);

alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- Criação apenas por funções privilegiadas (eventos do sistema). Idempotente.
create or replace function authz.notify(p_user uuid, p_event_key text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id, event_key, title, body, deep_link)
  values (p_user, p_event_key, p_title, p_body, p_link)
  on conflict (user_id, event_key) do nothing
$$;
revoke all on function authz.notify(uuid, text, text, text, text) from public;

create or replace function public.mark_all_notifications_read() returns int
language sql security invoker set search_path = '' as $$
  with u as (
    update public.notifications set read_at = now()
    where user_id = (select auth.uid()) and read_at is null
    returning 1
  ) select count(*)::int from u
$$;
revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- ---------------------------------------------------------------------------
-- Regras de convite (anti-elevação de privilégio)
-- ---------------------------------------------------------------------------
-- Rank do papel mais privilegiado do usuário atual na rede (com aal2).
create or replace function authz.my_network_rank() returns int
language sql stable security definer set search_path = '' as $$
  select min(r.rank) from public.memberships m join public.roles r on r.id = m.role_id
  where m.user_id = (select auth.uid()) and m.status = 'active' and r.scope = 'network' and authz.has_aal2()
$$;

-- Pode o usuário atual convidar/administrar alguém com o papel p_role na franquia p_franchise?
create or replace function public.can_manage_role(p_franchise uuid, p_role_key text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_role public.roles;
begin
  select * into v_role from public.roles where key = p_role_key;
  if not found then return false; end if;

  if v_role.scope = 'network' then
    -- Somente gestão de usuários da rede, sem conceder papel mais privilegiado que o próprio.
    return p_franchise is null
       and authz.has_permission('users.manage')
       and coalesce(authz.my_network_rank(), 1000) <= v_role.rank;
  end if;

  if p_franchise is null then return false; end if;
  if not exists (select 1 from public.franchises where id = p_franchise and status = 'active') then return false; end if;
  -- Franqueadora com users.manage: titular ou equipe. Titular com team.manage: somente equipe da própria franquia.
  return authz.has_permission('users.manage')
      or (v_role.key = 'equipe' and authz.has_permission('team.manage', p_franchise));
end $$;
revoke all on function public.can_manage_role(uuid, text) from public, anon;
grant execute on function public.can_manage_role(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Aceite de convite: ativa vínculos pendentes do próprio usuário
-- ---------------------------------------------------------------------------
create or replace function public.accept_invitations() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_count int := 0;
  r record;
begin
  if v_uid is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  select email into v_email from auth.users where id = v_uid;

  for r in
    select i.id as invitation_id, i.membership_id, i.franchise_id
    from public.invitations i
    where i.status = 'pending' and i.user_id = v_uid and i.email = v_email::extensions.citext
  loop
    if (select expires_at from public.invitations where id = r.invitation_id) < now() then
      update public.invitations set status = 'expired' where id = r.invitation_id;
      continue;
    end if;
    update public.memberships set status = 'active', activated_at = now()
      where id = r.membership_id and status = 'pending';
    update public.invitations set status = 'accepted', accepted_at = now() where id = r.invitation_id;
    perform authz.notify(v_uid, 'welcome:' || r.membership_id, 'Boas-vindas ao Portal do Franqueado',
      'Seu acesso foi ativado. Comece pela sua jornada de onboarding.', '/portal');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke all on function public.accept_invitations() from public, anon;
grant execute on function public.accept_invitations() to authenticated;

-- ---------------------------------------------------------------------------
-- Suspender, reativar e revogar vínculo
-- ---------------------------------------------------------------------------
create or replace function public.set_membership_status(p_membership uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m record;
begin
  if p_status not in ('active', 'suspended', 'revoked') then
    raise exception 'Status inválido' using errcode = '22023';
  end if;
  select ms.*, r.key as role_key into m
  from public.memberships ms join public.roles r on r.id = ms.role_id where ms.id = p_membership;
  if not found then raise exception 'Vínculo não encontrado' using errcode = 'P0002'; end if;
  if m.user_id = auth.uid() then raise exception 'Não é possível alterar o próprio vínculo' using errcode = '42501'; end if;
  if not public.can_manage_role(m.franchise_id, m.role_key) then
    raise exception 'Sem permissão para alterar este vínculo' using errcode = '42501';
  end if;
  if m.status = 'revoked' then raise exception 'Vínculo já revogado' using errcode = '22023'; end if;
  if m.status = 'pending' and p_status = 'active' then
    raise exception 'Vínculo pendente só é ativado pelo aceite do convite' using errcode = '22023';
  end if;

  update public.memberships set
    status = p_status,
    revoked_at = case when p_status = 'revoked' then now() end,
    revoked_by = case when p_status = 'revoked' then auth.uid() end
  where id = p_membership;

  if p_status = 'revoked' then
    update public.invitations set status = 'revoked' where membership_id = p_membership and status = 'pending';
  end if;
end $$;
revoke all on function public.set_membership_status(uuid, text) from public, anon;
grant execute on function public.set_membership_status(uuid, text) to authenticated;
