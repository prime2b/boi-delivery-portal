-- Testes de autorização (PRD §11): acesso cruzado A/B, colaborador sem permissão, revogação,
-- MFA obrigatório para a franqueadora, banners segmentados, notificações e auditoria.
-- Executar: npx supabase test db  (independente de outros dados: filtra pelas fixtures)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(45);

-- ---------------------------------------------------------------- helpers
create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

-- ---------------------------------------------------------------- fixtures (como postgres)
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'gestor@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'mkt@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', 'equipe.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'titular.b@teste.local', 'authenticated', 'authenticated');

insert into regions (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Região 1'), ('10000000-0000-0000-0000-000000000002', 'Região 2');
insert into franchises (id, name, region_id) values
  ('20000000-0000-0000-0000-00000000000a', 'Franquia A', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000b', 'Franquia B', '10000000-0000-0000-0000-000000000002');

insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', null, (select id from roles where key = 'gestor'), 'active'),
  ('30000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-00000000000a', (select id from roles where key = 'equipe'), 'active'),
  ('30000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-00000000000b', (select id from roles where key = 'titular'), 'active');

-- Banners: A-only publicado, todos publicado, rascunho, expirado
insert into banners (id, title, status, starts_at, ends_at) values
  ('40000000-0000-0000-0000-000000000001', 'Somente franquia A', 'published', now() - interval '1 day', null),
  ('40000000-0000-0000-0000-000000000002', 'Para todos', 'published', now() - interval '1 day', null),
  ('40000000-0000-0000-0000-000000000003', 'Rascunho', 'draft', now() - interval '1 day', null),
  ('40000000-0000-0000-0000-000000000004', 'Expirado', 'published', now() - interval '10 day', now() - interval '1 day'),
  ('40000000-0000-0000-0000-000000000005', 'Só titulares', 'published', now() - interval '1 day', null);
insert into content_audiences (content_type, content_id, kind, target_id, target_role) values
  ('banner', '40000000-0000-0000-0000-000000000001', 'franchise', '20000000-0000-0000-0000-00000000000a', null),
  ('banner', '40000000-0000-0000-0000-000000000002', 'all', null, null),
  ('banner', '40000000-0000-0000-0000-000000000003', 'all', null, null),
  ('banner', '40000000-0000-0000-0000-000000000004', 'all', null, null),
  ('banner', '40000000-0000-0000-0000-000000000005', 'role', null, 'titular');

insert into notifications (user_id, event_key, title) values
  ('00000000-0000-0000-0000-0000000000b1', 'teste:1', 'Notificação do titular A'),
  ('00000000-0000-0000-0000-0000000000c1', 'teste:2', 'Notificação do titular B');

-- ---------------------------------------------------------------- anônimo
set local role anon;
select throws_ok($$ select * from franchises $$, '42501', null, 'anon não lê franquias');
select throws_ok($$ select * from banners $$, '42501', null, 'anon não lê banners');
reset role;

-- ---------------------------------------------------------------- titular A
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select results_eq($$ select name from franchises order by name $$, $$ values ('Franquia A'::text) $$, 'titular A vê só a própria franquia');
select is((select count(*) from franchises where id = '20000000-0000-0000-0000-00000000000b')::int, 0, 'titular A não vê franquia B por id');
select is((select count(*) from memberships where franchise_id = '20000000-0000-0000-0000-00000000000b')::int, 0, 'titular A não vê vínculos da franquia B');
select is((select count(*) from memberships where franchise_id = '20000000-0000-0000-0000-00000000000a')::int, 2, 'titular A vê a equipe da própria franquia');
select is((select count(*) from profiles where id = '00000000-0000-0000-0000-0000000000b2')::int, 1, 'titular A vê perfil da sua equipe');
select is((select count(*) from profiles where id = '00000000-0000-0000-0000-0000000000c1')::int, 0, 'titular A não vê perfil do titular B');
select is_empty($$ update franchises set name = 'Hack' where id = '20000000-0000-0000-0000-00000000000a' returning id $$, 'titular A não altera franquia (sem network.manage)');
select throws_ok($$ insert into franchises (name) values ('Nova') $$, '42501', null, 'titular A não cria franquia');
select throws_ok($$ insert into memberships (user_id, franchise_id, role_id, status) values ('00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-00000000000b', (select id from roles where key = 'titular'), 'active') $$,
  '42501', null, 'titular A não cria vínculo diretamente (sem grant)');
select throws_ok($$ update memberships set status = 'active' where id = '30000000-0000-0000-0000-0000000000b1' $$, '42501', null, 'titular A não altera vínculos diretamente');
select ok(public.can_manage_role('20000000-0000-0000-0000-00000000000a', 'equipe'), 'titular A pode convidar equipe na franquia A');
select ok(not public.can_manage_role('20000000-0000-0000-0000-00000000000a', 'titular'), 'titular A não convida outro titular (anti-elevação)');
select ok(not public.can_manage_role('20000000-0000-0000-0000-00000000000b', 'equipe'), 'titular A não convida na franquia B');
select ok(not public.can_manage_role(null, 'gestor'), 'titular A não convida papel da franqueadora');
select throws_ok($$ select set_membership_status('30000000-0000-0000-0000-0000000000c1', 'revoked') $$, '42501', null, 'titular A não revoga titular B');
select is_empty($$ select id from audit_logs $$, 'titular A não lê auditoria');
select results_eq($$ select title from banners where id::text like '40000000-%' order by id $$, $$ values ('Somente franquia A'::text), ('Para todos'), ('Só titulares') $$, 'titular A vê banners da sua audiência, vigentes e publicados');
select throws_ok($$ insert into banners (title, created_by) values ('x', '00000000-0000-0000-0000-0000000000b1') $$, '42501', null, 'titular A não cria banner');
select results_eq($$ select title from notifications $$, $$ values ('Notificação do titular A'::text) $$, 'titular A vê só as próprias notificações');
select throws_ok($$ insert into notifications (user_id, event_key, title) values ('00000000-0000-0000-0000-0000000000c1', 'x', 'spam') $$, '42501', null, 'titular A não cria notificação para terceiros');
select is_empty($$ update notifications set read_at = now() where user_id = '00000000-0000-0000-0000-0000000000c1' returning id $$, 'titular A não marca notificação alheia');

-- ---------------------------------------------------------------- colaborador A
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select is((select count(*) from memberships)::int, 1, 'colaborador vê apenas o próprio vínculo');
select ok(not public.can_manage_role('20000000-0000-0000-0000-00000000000a', 'equipe'), 'colaborador não convida ninguém');
select throws_ok($$ select set_membership_status('30000000-0000-0000-0000-0000000000b1', 'suspended') $$, '42501', null, 'colaborador não suspende o titular');
select results_eq($$ select title from banners where id::text like '40000000-%' order by id $$, $$ values ('Somente franquia A'::text), ('Para todos') $$, 'colaborador não vê banner segmentado para titulares');

-- ---------------------------------------------------------------- titular B
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c1');
select results_eq($$ select title from banners where id::text like '40000000-%' order by id $$, $$ values ('Para todos'::text), ('Só titulares') $$, 'titular B não vê banner da franquia A');
select is_empty($$ select id from profiles where id = '00000000-0000-0000-0000-0000000000b1' $$, 'titular B não vê perfil do titular A');

-- ---------------------------------------------------------------- superadmin sem MFA (aal1)
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal1');
select ok(not authz.has_permission('network.manage'), 'superadmin sem MFA não tem network.manage');
select is((select count(*) from franchises)::int, 0, 'superadmin sem MFA não vê franquias');
select throws_ok($$ insert into franchises (name) values ('Sem MFA') $$, '42501', null, 'superadmin sem MFA não cria franquia');

-- ---------------------------------------------------------------- superadmin com MFA (aal2)
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal2');
select is((select count(*) from franchises where id::text like '20000000-%')::int, 2, 'superadmin com MFA vê todas as franquias');
select lives_ok($$ insert into franchises (name) values ('Franquia C') $$, 'superadmin com MFA cria franquia');
select ok((select count(*) from audit_logs where entity = 'franchises' and action = 'insert') >= 1, 'criação de franquia gera auditoria');

-- ---------------------------------------------------------------- gestor
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', 'aal2');
select ok(not public.can_manage_role(null, 'superadmin'), 'gestor não concede papel de superadmin (anti-elevação)');
select ok(public.can_manage_role(null, 'marketing'), 'gestor pode convidar marketing');
select is((select count(*) from banners where id::text like '40000000-%')::int, 5, 'gestor (home.manage) vê todos os banners, inclusive rascunho e expirado');

-- ---------------------------------------------------------------- marketing
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a3', 'aal2');
select ok(not authz.has_permission('users.manage'), 'marketing não gerencia usuários');
select is((select count(*) from memberships)::int, 1, 'marketing vê apenas o próprio vínculo');

-- ---------------------------------------------------------------- revogação com efeito imediato
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select lives_ok($$ select set_membership_status('30000000-0000-0000-0000-0000000000b2', 'revoked') $$, 'titular A revoga o colaborador da sua equipe');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select is((select count(*) from franchises)::int, 0, 'colaborador revogado perde acesso à franquia com a mesma sessão');
select is((select count(*) from banners)::int, 0, 'colaborador revogado não vê mais banners');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal2');
select lives_ok($$ select set_membership_status('30000000-0000-0000-0000-0000000000b1', 'suspended') $$, 'superadmin suspende titular A');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is((select count(*) from franchises)::int, 0, 'titular suspenso perde acesso imediatamente');

select * from finish();
rollback;
