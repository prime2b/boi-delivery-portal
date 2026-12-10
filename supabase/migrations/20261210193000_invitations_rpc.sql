-- P1 · Criação de convite com o JWT de quem convida (autoria e auditoria corretas).
-- A Edge Function `invite-member` cria/encontra o usuário no Auth (service role) e chama esta RPC com o
-- token do solicitante; a RPC revalida a permissão e a coerência e-mail ↔ usuário.

create or replace function public.find_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = lower(trim(p_email)) limit 1
$$;
revoke all on function public.find_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_id_by_email(text) to service_role;

create or replace function public.create_invitation(p_email text, p_franchise uuid, p_role_key text, p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_role_id uuid;
  v_membership uuid;
  v_invitation uuid;
  v_email text := lower(trim(p_email));
begin
  if auth.uid() is null then raise exception 'Não autenticado' using errcode = '42501'; end if;
  if not public.can_manage_role(p_franchise, p_role_key) then
    raise exception 'Sem permissão para convidar este papel' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = p_user and email = v_email) then
    raise exception 'Usuário não corresponde ao e-mail informado' using errcode = '22023';
  end if;
  if p_user = auth.uid() then raise exception 'Não é possível convidar a si mesmo' using errcode = '22023'; end if;

  select id into v_role_id from public.roles where key = p_role_key;

  if exists (
    select 1 from public.memberships
    where user_id = p_user and role_id = v_role_id and status in ('pending', 'active', 'suspended')
      and coalesce(franchise_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_franchise, '00000000-0000-0000-0000-000000000000'::uuid)
  ) then
    raise exception 'Já existe vínculo ou convite pendente para este usuário neste papel' using errcode = '23505';
  end if;

  insert into public.profiles(id) values (p_user) on conflict (id) do nothing;
  insert into public.memberships(user_id, franchise_id, role_id, status, created_by)
    values (p_user, p_franchise, v_role_id, 'pending', auth.uid()) returning id into v_membership;
  insert into public.invitations(email, franchise_id, role_id, membership_id, user_id, invited_by)
    values (v_email, p_franchise, v_role_id, v_membership, p_user, auth.uid()) returning id into v_invitation;
  return v_invitation;
end $$;
revoke all on function public.create_invitation(text, uuid, text, uuid) from public, anon;
grant execute on function public.create_invitation(text, uuid, text, uuid) to authenticated;
