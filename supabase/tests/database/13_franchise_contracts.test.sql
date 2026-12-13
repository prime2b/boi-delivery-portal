-- P9 · Contrato da franquia: só quem gerencia a rede registra e lê; titular e equipe não; versões; tipos e caminho validados.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0013-0000000000a1', 'fc.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0013-0000000000a2', 'fc.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0013-0000000000b1', 'fc.titular@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0013-00000000000a', 'FC A');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0013-0000000000a1', '00000000-0000-0000-0013-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0013-0000000000a2', '00000000-0000-0000-0013-0000000000a2', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0013-0000000000b1', '00000000-0000-0000-0013-0000000000b1', '20000000-0000-0000-0013-00000000000a', (select id from roles where key = 'titular'), 'active');
reset role;
insert into storage.objects (bucket_id, name, owner) values
  ('franchise-contracts', '20000000-0000-0000-0013-00000000000a/u1/contrato.pdf', null),
  ('franchise-contracts', '20000000-0000-0000-0013-00000000000a/u2/contrato-v2.pdf', null);
set local role authenticated;

select pg_temp.act_as('00000000-0000-0000-0013-0000000000b1');
select throws_ok($$ select add_franchise_contract('20000000-0000-0000-0013-00000000000a', '20000000-0000-0000-0013-00000000000a/u1/contrato.pdf', 'contrato.pdf', 'application/pdf', 1000) $$, '42501', null, 'titular não registra contrato');
select pg_temp.act_as('00000000-0000-0000-0013-0000000000a2', 'aal2');
select throws_ok($$ select add_franchise_contract('20000000-0000-0000-0013-00000000000a', '20000000-0000-0000-0013-00000000000a/u1/contrato.pdf', 'contrato.pdf', 'application/pdf', 1000) $$, '42501', null, 'marketing (sem network.manage) não registra');
select pg_temp.act_as('00000000-0000-0000-0013-0000000000a1', 'aal2');
select throws_ok($$ insert into franchise_contracts (franchise_id, version, storage_path, file_name, mime, size_bytes) values ('20000000-0000-0000-0013-00000000000a', 1, '20000000-0000-0000-0013-00000000000a/x/a.pdf', 'a.pdf', 'application/pdf', 10) $$, '42501', null, 'nem o superadmin grava direto na tabela');
select throws_ok($$ select add_franchise_contract('20000000-0000-0000-0013-00000000000a', 'outra-franquia/u1/contrato.pdf', 'contrato.pdf', 'application/pdf', 1000) $$, '22023', null, 'caminho precisa começar pelo id da franquia');
select throws_ok($$ select add_franchise_contract('20000000-0000-0000-0013-00000000000a', '20000000-0000-0000-0013-00000000000a/u1/contrato.pdf', 'contrato.exe', 'application/x-msdownload', 1000) $$, '22023', null, 'tipo de arquivo não permitido');
select throws_ok($$ select add_franchise_contract('20000000-0000-0000-0013-00000000000a', '20000000-0000-0000-0013-00000000000a/nao-existe/c.pdf', 'c.pdf', 'application/pdf', 1000) $$, 'P0002', null, 'arquivo precisa existir no Storage');
select is(add_franchise_contract('20000000-0000-0000-0013-00000000000a', '20000000-0000-0000-0013-00000000000a/u1/contrato.pdf', 'contrato.pdf', 'application/pdf', 1000), 1, 'superadmin registra a versão 1');
select is(add_franchise_contract('20000000-0000-0000-0013-00000000000a', '20000000-0000-0000-0013-00000000000a/u2/contrato-v2.pdf', 'contrato-v2.pdf', 'application/pdf', 2000), 2, 'e a versão 2 (histórico preservado)');
select is((select count(*)::int from franchise_contracts), 2, 'superadmin lê as duas versões');
select is((select count(*)::int from storage.objects where bucket_id = 'franchise-contracts'), 2, 'e baixa os arquivos');

select pg_temp.act_as('00000000-0000-0000-0013-0000000000b1');
select is((select count(*)::int from franchise_contracts), 0, 'titular não vê o contrato da própria franquia');
select is((select count(*)::int from storage.objects where bucket_id = 'franchise-contracts'), 0, 'nem baixa o arquivo');
select pg_temp.act_as('00000000-0000-0000-0013-0000000000a2', 'aal2');
select is((select count(*)::int from franchise_contracts), 0, 'marketing não lê contratos');
select pg_temp.act_as('00000000-0000-0000-0013-0000000000a1', 'aal2');
select ok((select count(*) from audit_logs where entity = 'franchise_contracts' and action = 'insert') >= 2, 'registro entra na trilha de auditoria');
select * from finish();
rollback;
