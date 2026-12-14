-- P9 · Franquia no CPF do franqueado: validação, unicidade e privacidade (só network.manage lê/grava).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0014-0000000000a1', 'cpf.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0014-0000000000b1', 'cpf.titular@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0014-00000000000a', 'CPF Existente');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0014-0000000000a1', '00000000-0000-0000-0014-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0014-0000000000b1', '00000000-0000-0000-0014-0000000000b1', '20000000-0000-0000-0014-00000000000a', (select id from roles where key = 'titular'), 'active');
insert into franchise_private (franchise_id, cpf) values ('20000000-0000-0000-0014-00000000000a', '11144477735');

select ok(authz.is_valid_cpf('52998224725'), 'CPF válido');
select ok(not authz.is_valid_cpf('52998224726'), 'dígito verificador errado');
select ok(not authz.is_valid_cpf('11111111111'), 'todos iguais');
select ok(not authz.is_valid_cpf('1234'), 'tamanho errado');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0014-0000000000a1', 'aal2');
select throws_ok($$ select create_franchise('{"name":"PF Inválida","cpf":"52998224726"}'::jsonb) $$, '22023', null, 'create_franchise recusa CPF inválido') ;
select throws_ok($$ select create_franchise('{"name":"PF Repetida","cpf":"11144477735"}'::jsonb) $$, '23505', null, 'recusa CPF já usado por outra franquia');
select lives_ok($$ select create_franchise('{"name":"PF Nova","cpf":"52998224725","city":"Catanduva","state":"SP"}'::jsonb) $$, 'cria franquia no CPF do franqueado');
select is((select count(*)::int from franchise_private where cpf = '52998224725'), 1, 'CPF gravado');
select is((select count(*)::int from franchises where name = 'PF Nova' and cnpj is null), 1, 'sem CNPJ, no CPF');

select pg_temp.act_as('00000000-0000-0000-0014-0000000000b1');
select is((select count(*)::int from franchises where id = '20000000-0000-0000-0014-00000000000a'), 1, 'titular lê a própria franquia');
select is((select count(*)::int from franchise_private), 0, 'mas não vê o CPF');
select throws_ok($$ select create_franchise('{"name":"Titular Cria","cpf":"39053344705"}'::jsonb) $$, '42501', null, 'titular não cadastra franquia');
select throws_ok($$ insert into franchise_private (franchise_id, cpf) values ('20000000-0000-0000-0014-00000000000a', '39053344705') $$, '42501', null, 'nem grava CPF');
select * from finish();
rollback;
