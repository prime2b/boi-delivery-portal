-- P2 · Grants de funções determinísticos entre ambientes.
-- Na nuvem, os privilégios padrão concedem EXECUTE ao service_role em funções novas (no local, não).
-- O service_role já ignora RLS e só existe no servidor; a revogação apenas iguala os ambientes
-- (verificado por scripts/cloud-parity.mjs). Funções que o servidor precisa recebem grant explícito.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where n.nspname = 'public' and d.objid is null and p.proname <> 'find_user_id_by_email'
  loop
    execute format('revoke execute on function %s from service_role', f.sig);
  end loop;
end $$;
alter default privileges for role postgres in schema public revoke execute on functions from service_role;
grant execute on function public.find_user_id_by_email(text) to service_role;
