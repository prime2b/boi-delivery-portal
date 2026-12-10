-- P1 · Grants determinísticos, independentes do padrão do ambiente.
-- Motivo: no Supabase em nuvem os privilégios padrão concedem ALL a anon/authenticated em tabelas novas
-- (no local isso está desligado). O RLS já barrava os acessos, mas os grants são a segunda camada de defesa
-- e precisam ser idênticos em todos os ambientes. Verificado por comparação de catálogo local × nuvem.

-- 1) Tabelas: zera e concede somente o necessário.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.regions, public.franchises, public.territories, public.franchise_territories,
  public.profiles, public.roles, public.permissions, public.role_permissions, public.memberships,
  public.invitations, public.audit_logs, public.notifications, public.banners, public.content_audiences to authenticated;
grant insert, update, delete on public.regions, public.franchises, public.territories, public.franchise_territories,
  public.banners, public.content_audiences to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on all tables in schema public to service_role;

-- 2) Funções expostas: somente quem precisa.
revoke all on function public.can_manage_role(uuid, text), public.accept_invitations(), public.set_membership_status(uuid, text),
  public.create_invitation(text, uuid, text, uuid), public.list_members(uuid), public.my_context(),
  public.mark_all_notifications_read() from public, anon, service_role;
grant execute on function public.can_manage_role(uuid, text), public.accept_invitations(), public.set_membership_status(uuid, text),
  public.create_invitation(text, uuid, text, uuid), public.list_members(uuid), public.my_context(),
  public.mark_all_notifications_read() to authenticated;
revoke all on function public.find_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_id_by_email(text) to service_role;

-- 3) Objetos futuros criados por migrations não herdam acesso automático.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
