-- P6 · Mapa de oportunidades: escopo territorial, lugares vistos (só IDs), favoritos privados, notas e listas por
-- franquia, configuração protegida, orçamento e limite diário atômicos, aviso de prospecção compartilhada.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0006-0000000000a1', 'p6.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0006-0000000000a2', 'p6.gestor@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0006-0000000000a3', 'p6.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0006-0000000000b1', 'p6.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0006-0000000000b2', 'p6.equipe.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0006-0000000000c1', 'p6.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0006-00000000000a', 'P6 A'), ('20000000-0000-0000-0006-00000000000b', 'P6 B');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0006-0000000000a1', '00000000-0000-0000-0006-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0006-0000000000a2', '00000000-0000-0000-0006-0000000000a2', null, (select id from roles where key = 'gestor'), 'active'),
  ('30000000-0000-0000-0006-0000000000a3', '00000000-0000-0000-0006-0000000000a3', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0006-0000000000b1', '00000000-0000-0000-0006-0000000000b1', '20000000-0000-0000-0006-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0006-0000000000b2', '00000000-0000-0000-0006-0000000000b2', '20000000-0000-0000-0006-00000000000a', (select id from roles where key = 'equipe'), 'active'),
  ('30000000-0000-0000-0006-0000000000c1', '00000000-0000-0000-0006-0000000000c1', '20000000-0000-0000-0006-00000000000b', (select id from roles where key = 'titular'), 'active');
-- T1: compartilhado por A e B (não exclusivo); T2: exclusivo de B; T3: sem área (não aparece no mapa).
insert into territories (id, name, city, state, center_lat, center_lng, radius_m) values
  ('40000000-0000-0000-0006-0000000000e1', 'P6 Centro', 'Campinas', 'SP', -22.9056, -47.0608, 3000),
  ('40000000-0000-0000-0006-0000000000e2', 'P6 Norte', 'Campinas', 'SP', -22.85, -47.06, 2000);
insert into territories (id, name, city, state) values ('40000000-0000-0000-0006-0000000000e3', 'P6 Sem área', 'Campinas', 'SP');
insert into franchise_territories (franchise_id, territory_id, exclusive) values
  ('20000000-0000-0000-0006-00000000000a', '40000000-0000-0000-0006-0000000000e1', false),
  ('20000000-0000-0000-0006-00000000000b', '40000000-0000-0000-0006-0000000000e1', false),
  ('20000000-0000-0000-0006-00000000000b', '40000000-0000-0000-0006-0000000000e2', true),
  ('20000000-0000-0000-0006-00000000000a', '40000000-0000-0000-0006-0000000000e3', true);

select is((select count(*)::int from role_permissions rp join roles r on r.id = rp.role_id where rp.permission_key = 'map.use'), 4,
  'map.use: superadmin, gestor, titular e equipe');
select throws_ok($$ update territories set radius_m = 100 where id = '40000000-0000-0000-0006-0000000000e1' $$, '23514', null, 'raio mínimo de 500 m');
select throws_ok($$ insert into territories (name, city, state, center_lat) values ('Incompleto', 'Campinas', 'SP', -22.9) $$, '23514', null,
  'área parcial (centro sem raio) é recusada');
select is((select enabled from map_settings), false, 'mapa nasce desligado');

set local role authenticated;

-- ======================================================== escopo territorial
select pg_temp.act_as('00000000-0000-0000-0006-0000000000b2');
select is((select array_agg(name order by name) from map_my_territories()), array['P6 Centro'], 'equipe A só vê o território da franquia com área');
select lives_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e1', '20000000-0000-0000-0006-00000000000a') $$, 'escopo próprio aceito');
select throws_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e2', '20000000-0000-0000-0006-00000000000a') $$, '42501', null,
  'território exclusivo de outra franquia é recusado');
select throws_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e1', '20000000-0000-0000-0006-00000000000b') $$, '42501', null,
  'não usa território compartilhado em nome de outra franquia');
select throws_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e1', null) $$, '42501', null,
  'franqueado não busca como franqueadora (franquia nula)');
select throws_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e3', '20000000-0000-0000-0006-00000000000a') $$, '42501', null,
  'território sem área não é buscável');

select pg_temp.act_as('00000000-0000-0000-0006-0000000000a2', 'aal1');
select is((select count(*)::int from map_my_territories() where territory_id::text like '40000000-0000-0000-0006-%'), 0, 'gestor sem MFA não usa o mapa');
select pg_temp.act_as('00000000-0000-0000-0006-0000000000a2', 'aal2');
select is((select count(*)::int from map_my_territories() where territory_id::text like '40000000-0000-0000-0006-%' and franchise_id is null), 2, 'gestor com MFA vê os territórios com área da rede');
select lives_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e2', null) $$, 'gestor busca como franqueadora');
select pg_temp.act_as('00000000-0000-0000-0006-0000000000a3', 'aal2');
select is((select count(*)::int from map_my_territories() where territory_id::text like '40000000-0000-0000-0006-%'), 0, 'marketing não usa o mapa');

-- ======================================================== configuração e uso (painel)
select pg_temp.act_as('00000000-0000-0000-0006-0000000000b1');
select is((select count(*)::int from map_settings), 0, 'franqueado não lê a configuração de custos');
select throws_ok($$ select map_month_spend() $$, '42501', null, 'franqueado não lê o gasto do mês');
select throws_ok($$ select * from map_usage_summary(30) $$, '42501', null, 'franqueado não lê o uso');
select throws_ok($$ select map_reserve('00000000-0000-0000-0006-0000000000b1', 'search', null, null, 'x') $$, '42501', null,
  'reserva não é chamável pelo usuário');
select throws_ok($$ select map_record_sightings('20000000-0000-0000-0006-00000000000a', '40000000-0000-0000-0006-0000000000e1', array['PlaceInjetado123']) $$,
  '42501', null, 'usuário não registra lugar visto por conta própria');
select throws_ok($$ insert into map_categories(label, query) values ('Hack', 'hack') $$, '42501', null, 'franqueado não cria categoria');
select is((select count(*)::int from map_categories where active), 3, 'franqueado lê as categorias ativas');

select pg_temp.act_as('00000000-0000-0000-0006-0000000000a1', 'aal2');
select throws_ok($$ update map_settings set enabled = true $$, '22023', null, 'não liga o mapa sem informar os preços');
select lives_ok($$ update map_settings set search_price_usd = 0.035, details_price_usd = 0.02, monthly_budget_usd = 0.06, daily_budget_usd = 2, user_daily_requests = 2, enabled = true $$,
  'superadmin liga o mapa com preços, orçamento e limite');
reset role;
update map_settings set monthly_budget_usd = 1000, daily_budget_usd = null;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0006-0000000000a1', 'aal2');
select is((select updated_by from map_settings), '00000000-0000-0000-0006-0000000000a1'::uuid, 'quem alterou fica registrado');

-- ======================================================== reserva atômica (service_role, como a Edge Function)
reset role;
-- Orçamento relativo ao gasto já existente no mês (base local pode ter consultas de outras suítes).
update map_settings set monthly_budget_usd = 0.06 + (select coalesce(sum(case when status = 'reserved' then estimated_cost_usd else cost_usd end), 0) from map_usage_events
  where created_at >= (date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'));
set local role service_role;
create temp table ev (k text primary key, id uuid);
insert into ev values ('r1', map_reserve('00000000-0000-0000-0006-0000000000b2', 'search', '20000000-0000-0000-0006-00000000000a', '40000000-0000-0000-0006-0000000000e1', 'c1'));
select lives_ok($$ select map_finalize((select id from ev where k = 'r1'), 'succeeded', 120, null, 6) $$, 'finaliza com sucesso');
select is((select cost_usd from map_usage_events where id = (select id from ev where k = 'r1')), 0.035::numeric, 'custo registrado pelo preço da busca');
insert into ev values ('r2', map_reserve('00000000-0000-0000-0006-0000000000b2', 'details', '20000000-0000-0000-0006-00000000000a', null, 'c2'));
select map_finalize((select id from ev where k = 'r2'), 'failed', 50, 'Falha simulada', null);
select is((select cost_usd from map_usage_events where id = (select id from ev where k = 'r2')), 0::numeric, 'falha do provedor não custa');
select throws_ok($$ select map_reserve('00000000-0000-0000-0006-0000000000b2', 'search', null, null, 'c3') $$, 'P0001', 'Orçamento mensal do mapa atingido',
  'orçamento mensal barra a próxima busca (0,035 + 0,035 > 0,06)');
update map_settings set monthly_budget_usd = 50;
-- Teto diário relativo ao gasto já existente hoje.
update map_settings set daily_budget_usd = 0.01 + (select coalesce(sum(case when status = 'reserved' then estimated_cost_usd else cost_usd end), 0) from map_usage_events
  where created_at >= (date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'));
select throws_ok($$ select map_reserve('00000000-0000-0000-0006-0000000000b2', 'search', null, null, 'c3d') $$, 'P0001', 'Orçamento diário do mapa atingido. Tente amanhã.',
  'orçamento diário barra a busca que passaria do teto (gasto do dia + 0,035 > teto)');
update map_settings set daily_budget_usd = null;
insert into ev values ('r3', map_reserve('00000000-0000-0000-0006-0000000000b2', 'details', null, null, 'c4'));
select throws_ok($$ select map_reserve('00000000-0000-0000-0006-0000000000b2', 'details', null, null, 'c5') $$, 'P0001', 'Limite diário de consultas ao mapa atingido',
  'limite diário por usuário (falhas não contam; reservas abertas contam)');
update map_usage_events set created_at = now() - interval '20 minutes' where id = (select id from ev where k = 'r3');
select lives_ok($$ select map_reserve('00000000-0000-0000-0006-0000000000b2', 'details', null, null, 'c6') $$, 'reserva órfã expira e libera o limite');
select is((select status || '/' || error from map_usage_events where id = (select id from ev where k = 'r3')), 'failed/Reserva expirada', 'reserva órfã marcada como expirada');
update map_settings set user_daily_requests = 100;

-- lugares vistos
select is(map_record_sightings('20000000-0000-0000-0006-00000000000a', '40000000-0000-0000-0006-0000000000e1', array['PlaceAlpha00001', 'PlaceBeta000002', 'ruim!']), '{}'::text[],
  'modo independente: sem aviso de compartilhamento');
select is((select count(*)::int from opportunity_sightings where franchise_id = '20000000-0000-0000-0006-00000000000a'), 2, 'só IDs válidos são registrados');
select is(map_record_sightings('20000000-0000-0000-0006-00000000000b', '40000000-0000-0000-0006-0000000000e1', array['PlaceAlpha00001']), '{}'::text[], 'B também viu Alpha');
select is(map_record_sightings(null, '40000000-0000-0000-0006-0000000000e1', array['PlaceGamma00003']), '{}'::text[], 'busca da franqueadora não registra lugar');
select is((select count(*)::int from opportunity_sightings where place_id = 'PlaceGamma00003'), 0, 'nada gravado para a franqueadora');
select is((select count(*)::int from information_schema.columns where table_schema = 'public'
  and table_name in ('opportunity_sightings', 'opportunity_favorites', 'opportunity_notes', 'visit_lists', 'visit_list_items')
  and column_name ~ '(name|address|phone|rating|lat|lng|website)'), 1, 'nenhuma coluna de dado licenciado (só visit_lists.name, nome da lista)');
reset role;

-- ======================================================== favoritos, notas e listas
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0006-0000000000b2');
select is(map_can_view_place('20000000-0000-0000-0006-00000000000a', 'PlaceAlpha00001'), true, 'abre ficha de lugar visto pela franquia');
select is(map_can_view_place('20000000-0000-0000-0006-00000000000a', 'PlaceNuncaVisto9'), false, 'não abre ficha de lugar não visto');
select is(map_can_view_place(null, 'PlaceAlpha00001'), false, 'franqueado não abre ficha como franqueadora');
select lives_ok($$ insert into opportunity_favorites(franchise_id, place_id) values ('20000000-0000-0000-0006-00000000000a', 'PlaceAlpha00001') $$, 'favorita lugar visto');
select throws_ok($$ insert into opportunity_favorites(franchise_id, place_id) values ('20000000-0000-0000-0006-00000000000a', 'PlaceNuncaVisto9') $$, '42501', null,
  'não favorita ID não visto pela franquia');
select throws_ok($$ insert into opportunity_favorites(user_id, franchise_id, place_id) values ('00000000-0000-0000-0006-0000000000b1', '20000000-0000-0000-0006-00000000000a', 'PlaceBeta000002') $$,
  '42501', null, 'não favorita em nome de outro usuário');
select lives_ok($$ insert into opportunity_notes(franchise_id, place_id, body) values ('20000000-0000-0000-0006-00000000000a', 'PlaceAlpha00001', 'Dono prefere visita à tarde.') $$,
  'nota em lugar visto');
select throws_ok($$ insert into opportunity_notes(franchise_id, place_id, body) values ('20000000-0000-0000-0006-00000000000b', 'PlaceAlpha00001', 'Intromissão') $$, '42501', null,
  'não anota em nome de outra franquia');
create temp table lst (k text primary key, id uuid);
grant all on lst to authenticated;
with x as (insert into visit_lists(franchise_id, name) values ('20000000-0000-0000-0006-00000000000a', 'Rota de segunda') returning id)
insert into lst select 'l1', id from x;
select lives_ok($$ insert into visit_list_items(list_id, place_id) values ((select id from lst where k = 'l1'), 'PlaceAlpha00001') $$, 'adiciona lugar visto à lista');
select throws_ok($$ insert into visit_list_items(list_id, place_id) values ((select id from lst where k = 'l1'), 'PlaceNuncaVisto9') $$, '42501', null,
  'não adiciona ID não visto à lista');
select throws_ok($$ update visit_lists set franchise_id = '20000000-0000-0000-0006-00000000000b' where id = (select id from lst where k = 'l1') $$, '42501', null,
  'franquia da lista não pode ser trocada');
select lives_ok($$ update visit_list_items set status = 'visitado', visited_at = now() where list_id = (select id from lst where k = 'l1') $$, 'marca visita feita');

select pg_temp.act_as('00000000-0000-0000-0006-0000000000b1');
select is((select count(*)::int from opportunity_favorites), 0, 'favorito é privado do usuário (titular da mesma franquia não vê)');
select is((select count(*)::int from opportunity_notes), 1, 'nota é da franquia: titular vê');
select is((select count(*)::int from visit_lists), 1, 'lista é da franquia: titular vê');
update opportunity_notes set body = 'Editado por outro';
select is((select body from opportunity_notes), 'Dono prefere visita à tarde.', 'só o autor edita a própria nota');
delete from opportunity_notes;
select is((select count(*)::int from opportunity_notes), 1, 'só o autor exclui a própria nota');

select pg_temp.act_as('00000000-0000-0000-0006-0000000000c1');
select is((select count(*)::int from opportunity_notes) + (select count(*)::int from visit_lists) + (select count(*)::int from visit_list_items)
  + (select count(*)::int from opportunity_favorites), 0, 'franquia B não vê nada da franquia A, mesmo no território compartilhado');
select throws_ok($$ insert into visit_lists(franchise_id, name) values ('20000000-0000-0000-0006-00000000000a', 'Lista intrusa') $$, '42501', null,
  'B não cria lista na franquia A');

-- ======================================================== aviso de prospecção compartilhada (configurável)
reset role;
set local role service_role;
update map_settings set overlap_mode = 'flag_shared';
select is(map_record_sightings('20000000-0000-0000-0006-00000000000b', '40000000-0000-0000-0006-0000000000e1', array['PlaceAlpha00001', 'PlaceBeta000002']),
  array['PlaceAlpha00001'], 'flag_shared: B é avisado do lugar na lista de A no território compartilhado');
select is(map_record_sightings('20000000-0000-0000-0006-00000000000a', '40000000-0000-0000-0006-0000000000e1', array['PlaceAlpha00001']), '{}'::text[],
  'a própria lista não gera aviso');
update visit_lists set archived = true;
select is(map_record_sightings('20000000-0000-0000-0006-00000000000b', '40000000-0000-0000-0006-0000000000e1', array['PlaceAlpha00001']), '{}'::text[],
  'lista arquivada não gera aviso');
reset role;

-- ======================================================== revogação
update memberships set status = 'revoked' where id = '30000000-0000-0000-0006-0000000000b2';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0006-0000000000b2');
select is((select count(*)::int from map_my_territories()), 0, 'vínculo revogado: sem território');
select is((select count(*)::int from opportunity_favorites), 0, 'vínculo revogado: não lê os próprios favoritos');
select throws_ok($$ select * from map_check_scope('40000000-0000-0000-0006-0000000000e1', '20000000-0000-0000-0006-00000000000a') $$, '42501', null,
  'vínculo revogado: busca recusada');

select * from finish();
rollback;
