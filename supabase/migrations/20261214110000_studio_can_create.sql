-- Studio: consulta de permissão para a Edge Function de IA visual (o schema authz não é exposto pela API REST).
-- Verdadeiro se o usuário pode criar no Studio em ao menos um escopo: equipe de rede ou alguma franquia ativa.
create or replace function public.studio_can_create() returns boolean
language sql stable security definer set search_path = '' as $$
  select authz.is_active_user() and (
    authz.can_studio(null)
    or exists (select 1 from authz.my_franchise_ids() f(id) where authz.can_studio(f.id))
  )
$$;
revoke all on function public.studio_can_create() from public, anon;
grant execute on function public.studio_can_create() to authenticated;
