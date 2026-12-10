-- P1 · Diretório de membros para administração (e-mail vem do Auth, não exposto diretamente).
-- Retorna somente o que o solicitante pode administrar: rede inteira (users.manage) ou a equipe
-- das franquias em que possui team.manage.

create or replace function public.list_members(p_franchise uuid default null)
returns table (
  membership_id uuid, user_id uuid, full_name text, email text, franchise_id uuid, franchise_name text,
  role_key text, role_name text, role_scope text, status text, created_at timestamptz, activated_at timestamptz,
  invitation_status text, invitation_expires_at timestamptz, can_manage boolean
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.user_id, p.full_name, u.email::text, m.franchise_id, f.name, r.key, r.name, r.scope, m.status,
         m.created_at, m.activated_at, i.status, i.expires_at,
         (m.user_id <> auth.uid() and public.can_manage_role(m.franchise_id, r.key)) as can_manage
  from public.memberships m
  join public.roles r on r.id = m.role_id
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  left join public.franchises f on f.id = m.franchise_id
  left join lateral (
    select status, expires_at from public.invitations iv where iv.membership_id = m.id order by iv.created_at desc limit 1
  ) i on true
  where (p_franchise is null or m.franchise_id = p_franchise)
    and (
      authz.has_permission('users.manage')
      or (m.franchise_id is not null and authz.has_permission('team.manage', m.franchise_id))
    )
  order by m.created_at desc
$$;
revoke all on function public.list_members(uuid) from public, anon;
grant execute on function public.list_members(uuid) to authenticated;

-- Contexto do usuário atual para a interface (a autorização real continua no banco).
create or replace function public.my_context()
returns table (membership_id uuid, franchise_id uuid, franchise_name text, region_id uuid, role_key text, role_name text,
               role_scope text, status text, permissions text[])
language sql stable security definer set search_path = '' as $$
  select m.id, m.franchise_id, f.name, f.region_id, r.key, r.name, r.scope, m.status,
         coalesce(array_agg(rp.permission_key order by rp.permission_key) filter (where rp.permission_key is not null), '{}')
  from public.memberships m
  join public.roles r on r.id = m.role_id
  left join public.franchises f on f.id = m.franchise_id
  left join public.role_permissions rp on rp.role_id = r.id
  where m.user_id = auth.uid() and m.status in ('active', 'pending', 'suspended')
    and (m.franchise_id is null or f.status = 'active' or m.status <> 'active')
  group by m.id, f.name, f.region_id, r.key, r.name, r.scope
$$;
revoke all on function public.my_context() from public, anon;
grant execute on function public.my_context() to authenticated;
