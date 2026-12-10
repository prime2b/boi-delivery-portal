-- Impressão digital de segurança (RLS, políticas, funções, grants, papéis, bucket) para comparar ambientes.
select json_build_object(
 'rls', (select json_agg(c.relname||':'||c.relrowsecurity order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),
 'policies', (select md5(string_agg(schemaname||tablename||policyname||cmd||coalesce(qual,'')||coalesce(with_check,'')||array_to_string(roles,','), '|' order by schemaname,tablename,policyname)) from pg_policies where schemaname in ('public','storage') and (schemaname='public' or policyname like 'banners_%')),
 'n_policies', (select count(*) from pg_policies where schemaname='public' or (schemaname='storage' and policyname like 'banners_%')),
 'functions', (select md5(string_agg(n.nspname||p.proname||pg_get_function_identity_arguments(p.oid)||p.prosrc||p.prosecdef, '|' order by n.nspname,p.proname)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('authz') or (n.nspname='public' and p.proname in ('can_manage_role','accept_invitations','set_membership_status','create_invitation','find_user_id_by_email','list_members','my_context','mark_all_notifications_read'))),
 'grants', (select md5(string_agg(table_name||grantee||privilege_type, '|' order by table_name,grantee,privilege_type)) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
 'func_grants', (select md5(string_agg(routine_name||grantee, '|' order by routine_name,grantee)) from information_schema.role_routine_grants where routine_schema in ('public','authz') and grantee in ('anon','authenticated','service_role') and routine_name not like 'pg%'),
 'roles', (select count(*) from public.roles), 'permissions', (select count(*) from public.permissions), 'role_permissions', (select count(*) from public.role_permissions),
 'bucket', (select json_agg(json_build_object('id',id,'public',public,'limit',file_size_limit)) from storage.buckets where id='banners')
) as fp;
