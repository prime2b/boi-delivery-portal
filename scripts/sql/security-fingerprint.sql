-- Impressão digital de segurança (RLS, políticas, funções, grants, papéis, buckets, agendador) para comparar ambientes.
select json_build_object(
 'rls', (select json_agg(c.relname||':'||c.relrowsecurity order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),
 'policies', (select md5(string_agg(schemaname||tablename||policyname||cmd||coalesce(qual,'')||coalesce(with_check,'')||array_to_string(roles,','), '|' order by schemaname,tablename,policyname)) from pg_policies
   where schemaname='public' or (schemaname='storage' and split_part(policyname,'_',1) in ('banners','documents','campaigns','tickets'))),
 'n_policies', (select count(*) from pg_policies where schemaname='public' or (schemaname='storage' and split_part(policyname,'_',1) in ('banners','documents','campaigns','tickets'))),
 'functions', (select md5(string_agg(n.nspname||p.proname||pg_get_function_identity_arguments(p.oid)||p.prosrc||p.prosecdef, '|' order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)))
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace left join pg_depend d on d.objid=p.oid and d.deptype='e'
   where (n.nspname='authz' or n.nspname='public') and d.objid is null),
 'n_functions', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace left join pg_depend d on d.objid=p.oid and d.deptype='e' where n.nspname in ('authz','public') and d.objid is null),
 'grants', (select md5(string_agg(table_name||grantee||privilege_type, '|' order by table_name,grantee,privilege_type)) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')),
 'column_grants', (select md5(string_agg(table_name||column_name||grantee||privilege_type, '|' order by table_name,column_name,grantee,privilege_type)) from information_schema.column_privileges where table_schema='public' and grantee in ('anon','authenticated') and privilege_type='UPDATE'),
 'func_grants', (select md5(string_agg(routine_schema||routine_name||grantee, '|' order by routine_schema,routine_name,grantee)) from information_schema.role_routine_grants where routine_schema in ('public','authz') and grantee in ('anon','authenticated','service_role')),
 'roles', (select count(*) from public.roles), 'permissions', (select count(*) from public.permissions), 'role_permissions', (select count(*) from public.role_permissions),
 'buckets', (select json_agg(json_build_object('id',id,'public',public,'limit',file_size_limit,'mimes',allowed_mime_types) order by id) from storage.buckets where id in ('banners','documents','campaigns','tickets')),
 'cron', (select json_agg(jobname||':'||schedule||':'||command order by jobname) from cron.job where jobname like 'boi-%'),
 'reference_data', (select json_build_object('departments',(select count(*) from public.departments),'ticket_categories',(select count(*) from public.ticket_categories),'sla',(select count(*) from public.sla_policies),'doc_categories',(select count(*) from public.document_categories)))
) as fp;
