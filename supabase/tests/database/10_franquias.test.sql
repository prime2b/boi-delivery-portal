-- P9 · Franquias completas: validação de CNPJ e dados cadastrais no banco, criação atômica (franquia + territórios),
-- permissões e isolamento dos novos campos.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0010-0000000000a1', 'p10.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0010-0000000000a2', 'p10.gestor@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0010-0000000000a3', 'p10.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0010-0000000000b1', 'p10.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0010-0000000000c1', 'p10.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name, cnpj, legal_name) values
  ('20000000-0000-0000-0010-00000000000a', 'P10 A', '11222333000181', 'P10 A Comércio Ltda'),
  ('20000000-0000-0000-0010-00000000000b', 'P10 B', null, null);
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0010-0000000000a1', '00000000-0000-0000-0010-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0010-0000000000a2', '00000000-0000-0000-0010-0000000000a2', null, (select id from roles where key = 'gestor'), 'active'),
  ('30000000-0000-0000-0010-0000000000a3', '00000000-0000-0000-0010-0000000000a3', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0010-0000000000b1', '00000000-0000-0000-0010-0000000000b1', '20000000-0000-0000-0010-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0010-0000000000c1', '00000000-0000-0000-0010-0000000000c1', '20000000-0000-0000-0010-00000000000b', (select id from roles where key = 'titular'), 'active');
insert into territories (id, name, city, state) values
  ('40000000-0000-0000-0010-000000000001', 'Livre', 'Catanduva', 'SP'),
  ('40000000-0000-0000-0010-000000000002', 'Ocupado', 'Catanduva', 'SP');
insert into franchise_territories (franchise_id, territory_id, exclusive) values ('20000000-0000-0000-0010-00000000000a', '40000000-0000-0000-0010-000000000002', true);

-- ---------- CNPJ
select ok(authz.is_valid_cnpj('11222333000181'), 'CNPJ válido é aceito');
select ok(not authz.is_valid_cnpj('11222333000182'), 'dígito verificador errado é recusado');
select ok(not authz.is_valid_cnpj('11111111111111'), 'dígitos todos iguais são recusados');
select ok(not authz.is_valid_cnpj('1122233300018'), 'tamanho errado é recusado');
select ok(not authz.is_valid_cnpj('11.222.333/0001-81'), 'só dígitos: máscara não passa no banco (a tela normaliza)');
select throws_ok($$insert into franchises(name, cnpj) values ('P10 CNPJ ruim', '11222333000182')$$, '23514', null, 'a coluna recusa CNPJ inválido');
select throws_ok($$insert into franchises(name, cnpj) values ('P10 CNPJ repetido', '11222333000181')$$, '23505', null, 'CNPJ é único');
select lives_ok($$insert into franchises(name) values ('P10 sem CNPJ 1'), ('P10 sem CNPJ 2')$$, 'várias franquias sem CNPJ podem coexistir');

-- ---------- Demais campos
select throws_ok($$insert into franchises(name, contact_phone) values ('P10 tel', '(11) 9999')$$, '23514', null, 'telefone só com 10 ou 11 dígitos');
select throws_ok($$insert into franchises(name, postal_code) values ('P10 cep', '1234567')$$, '23514', null, 'CEP com 8 dígitos');
select throws_ok($$insert into franchises(name, contact_email) values ('P10 mail', 'sem-arroba')$$, '23514', null, 'e-mail de contato válido');
select throws_ok($$insert into franchises(name, state) values ('P10 uf', 'XX')$$, '23514', null, 'UF precisa ser uma das 27');
select lives_ok($$insert into franchises(name, state, contact_phone, postal_code, contact_email) values ('P10 ok', 'SP', '17992004529', '15800000', 'ok@teste.local')$$, 'dados válidos são aceitos');

-- ---------- Criação atômica
select pg_temp.act_as('00000000-0000-0000-0010-0000000000a2', 'aal2');
set local role authenticated;
select lives_ok($$select public.create_franchise(
  '{"name":"P10 Nova","legal_name":"P10 Nova Ltda","cnpj":"45723174000110","contact_email":"Nova@Teste.local","contact_phone":"17992004529","postal_code":"15800000","address":"Rua A, 10","city":"Catanduva","state":"sp","status":"active"}'::jsonb,
  '[{"id":"40000000-0000-0000-0010-000000000001"},{"name":"Zona Norte","city":"Catanduva","state":"sp","notes":"criado no cadastro"}]'::jsonb)$$,
  'gestor cadastra franquia com território existente e um novo');
select is((select count(*)::int from franchises where name = 'P10 Nova'), 1, 'a franquia foi gravada');
select is((select contact_email from franchises where name = 'P10 Nova'), 'nova@teste.local', 'e-mail de contato é normalizado em minúsculas');
select is((select state from franchises where name = 'P10 Nova'), 'SP', 'UF é normalizada em maiúsculas');
select is((select count(*)::int from franchise_territories ft join franchises f on f.id = ft.franchise_id where f.name = 'P10 Nova' and ft.exclusive), 2, 'os dois territórios ficaram vinculados como exclusivos');
select is((select count(*)::int from territories where name = 'Zona Norte' and notes = 'criado no cadastro'), 1, 'o território novo foi criado');

select throws_ok($$select public.create_franchise('{"name":"p10 nova"}'::jsonb)$$, '23505', null, 'nome repetido (sem diferenciar maiúsculas) é recusado');
select throws_ok($$select public.create_franchise('{"name":"P10 Outra","cnpj":"45723174000110"}'::jsonb)$$, '23505', null, 'CNPJ repetido é recusado');
select throws_ok($$select public.create_franchise('{"name":"P10 Conflito"}'::jsonb, '[{"id":"40000000-0000-0000-0010-000000000002"}]'::jsonb)$$, '23505', null, 'território com dono exclusivo não pode ser tomado sem compartilhar');
select is((select count(*)::int from franchises where name = 'P10 Conflito'), 0, 'atomicidade: a franquia não ficou gravada quando o território falhou');
select throws_ok($$select public.create_franchise('{"name":"P10 Zona repetida"}'::jsonb, '[{"name":"zona norte","city":"catanduva","state":"SP"}]'::jsonb)$$, '23505', null, 'território novo com nome já existente na cidade é recusado');
select throws_ok($$select public.create_franchise('{"name":"P10 Inexistente"}'::jsonb, '[{"id":"40000000-0000-0000-0010-0000000000ff"}]'::jsonb)$$, 'P0002', null, 'território inexistente é recusado');
select is((select count(*)::int from franchises where name in ('P10 Zona repetida','P10 Inexistente')), 0, 'atomicidade: nada gravado nesses casos');

select lives_ok($$select public.create_franchise('{"name":"P10 Divide"}'::jsonb, '[{"id":"40000000-0000-0000-0010-000000000002","shared":true}]'::jsonb)$$, 'compartilhar território ocupado é permitido');
select is((select count(*)::int from franchise_territories where territory_id = '40000000-0000-0000-0010-000000000002' and not exclusive), 2, 'ao compartilhar, os dois donos ficam como compartilhados (regra usada pelo Mapa)');
reset role;

-- ---------- Permissões e isolamento
select pg_temp.act_as('00000000-0000-0000-0010-0000000000a3', 'aal2');
set local role authenticated;
select throws_ok($$select public.create_franchise('{"name":"P10 Marketing"}'::jsonb)$$, '42501', null, 'perfil sem network.manage não cadastra franquia');
reset role;
select pg_temp.act_as('00000000-0000-0000-0010-0000000000b1');
set local role authenticated;
select throws_ok($$select public.create_franchise('{"name":"P10 Titular"}'::jsonb)$$, '42501', null, 'titular não cadastra franquia');
select is((select cnpj from franchises where id = '20000000-0000-0000-0010-00000000000a'), '11222333000181', 'titular vê o CNPJ da própria franquia');
select is((select count(*)::int from franchises where id = '20000000-0000-0000-0010-00000000000b'), 0, 'titular NÃO vê a outra franquia nem seus dados cadastrais');
select is((select count(*)::int from franchises), 1, 'titular vê só a própria franquia');
reset role;
select pg_temp.act_as('00000000-0000-0000-0010-0000000000c1');
set local role authenticated;
select is((select count(*)::int from franchises where cnpj is not null), 0, 'titular B não enxerga o CNPJ da franquia A');
reset role;
select pg_temp.act_as('00000000-0000-0000-0010-0000000000a1', 'aal2');
set local role authenticated;
select cmp_ok((select count(*)::int from franchises where name like 'P10%'), '>=', 7, 'superadmin enxerga todas as franquias');
reset role;
select ok(exists (select 1 from public.audit_logs where entity = 'franchises' and entity_id = (select id::text from franchises where name = 'P10 Nova')), 'o cadastro da franquia fica na trilha de auditoria');
select ok(exists (select 1 from public.audit_logs where entity = 'franchise_territories' and franchise_id = (select id from franchises where name = 'P10 Nova')), 'a atribuição de território também');

select * from finish();
rollback;
