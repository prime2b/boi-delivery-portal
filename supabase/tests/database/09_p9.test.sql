-- P9 · Relatórios, Configurações, registro de downloads, busca global e preferências de notificação:
-- permissões, escopo por RLS e regras de obrigatoriedade.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0009-0000000000a1', 'p9.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0009-0000000000a2', 'p9.gestor@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0009-0000000000a3', 'p9.marketing@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0009-0000000000b1', 'p9.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0009-0000000000c1', 'p9.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0009-00000000000a', 'P9 A'), ('20000000-0000-0000-0009-00000000000b', 'P9 B');
insert into memberships (id, user_id, franchise_id, role_id, status) values
  ('30000000-0000-0000-0009-0000000000a1', '00000000-0000-0000-0009-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('30000000-0000-0000-0009-0000000000a2', '00000000-0000-0000-0009-0000000000a2', null, (select id from roles where key = 'gestor'), 'active'),
  ('30000000-0000-0000-0009-0000000000a3', '00000000-0000-0000-0009-0000000000a3', null, (select id from roles where key = 'marketing'), 'active'),
  ('30000000-0000-0000-0009-0000000000b1', '00000000-0000-0000-0009-0000000000b1', '20000000-0000-0000-0009-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('30000000-0000-0000-0009-0000000000c1', '00000000-0000-0000-0009-0000000000c1', '20000000-0000-0000-0009-00000000000b', (select id from roles where key = 'titular'), 'active');

-- Conteúdo de teste (criado como dono do banco): documento publicado para A, outro só para B, rascunho e curso publicado para todos.
insert into documents (id, title, description, status) values
  ('40000000-0000-0000-0009-000000000001', 'Manual Zebrafrita de operação', 'Procedimentos da cozinha', 'draft'),
  ('40000000-0000-0000-0009-000000000002', 'Tabela Zebrafrita exclusiva B', null, 'draft'),
  ('40000000-0000-0000-0009-000000000003', 'Rascunho Zebrafrita interno', null, 'draft');
insert into document_versions (id, document_id, version, storage_path, file_name, mime, size_bytes, requires_read) values
  ('41000000-0000-0000-0009-000000000001', '40000000-0000-0000-0009-000000000001', 1, '40000000-0000-0000-0009-000000000001/v1/a.pdf', 'a.pdf', 'application/pdf', 10, false),
  ('41000000-0000-0000-0009-000000000002', '40000000-0000-0000-0009-000000000002', 1, '40000000-0000-0000-0009-000000000002/v1/b.pdf', 'b.pdf', 'application/pdf', 10, true);
insert into content_audiences (content_type, content_id, kind, target_id) values
  ('document', '40000000-0000-0000-0009-000000000001', 'franchise', '20000000-0000-0000-0009-00000000000a'),
  ('document', '40000000-0000-0000-0009-000000000002', 'franchise', '20000000-0000-0000-0009-00000000000b');
update documents set status = 'published', published_at = now(), current_version_id = '41000000-0000-0000-0009-000000000001' where id = '40000000-0000-0000-0009-000000000001';
update documents set status = 'published', published_at = now(), current_version_id = '41000000-0000-0000-0009-000000000002' where id = '40000000-0000-0000-0009-000000000002';
insert into courses (id, title, description, status, published_at) values ('60000000-0000-0000-0009-000000000001', 'Curso de atendimento', 'Como lidar com a zebrafrita', 'published', now());
insert into content_audiences (content_type, content_id, kind) values ('course', '60000000-0000-0000-0009-000000000001', 'all');

select is((select array_agg(r.key order by r.key) from role_permissions rp join roles r on r.id = rp.role_id where rp.permission_key = 'reports.view'),
  array['gestor', 'superadmin'], 'reports.view: gestor e superadmin');

set local role authenticated;

-- ======================================================== relatórios
select pg_temp.act_as('00000000-0000-0000-0009-0000000000b1');
select throws_ok($$ select admin_usage_report(current_date - 30, current_date) $$, '42501', null, 'franqueado não abre relatórios');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a3', 'aal2');
select throws_ok($$ select admin_usage_report(current_date - 30, current_date) $$, '42501', null, 'marketing não abre relatórios');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a2', 'aal1');
select throws_ok($$ select admin_usage_report(current_date - 30, current_date) $$, '42501', null, 'gestor sem MFA não abre relatórios');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a2', 'aal2');
select ok((select admin_usage_report(current_date - 30, current_date) ? 'users'), 'gestor com MFA abre relatórios');
select is((select admin_usage_report(current_date - 30, current_date) -> 'costs'), 'null'::jsonb, 'gestor não vê custos de IA');
select throws_ok($$ select admin_usage_report(current_date - 400, current_date) $$, '22023', null, 'período acima de um ano é recusado');
select throws_ok($$ select admin_usage_report(current_date, current_date - 1) $$, '22023', null, 'período invertido é recusado');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a1', 'aal2');
select ok(jsonb_typeof(admin_usage_report(current_date - 30, current_date) -> 'costs') = 'object', 'superadmin vê custos');

-- ======================================================== configurações
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a2', 'aal2');
select throws_ok($$ select platform_status() $$, '42501', null, 'gestor não abre o estado da plataforma');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a1', 'aal1');
select throws_ok($$ select platform_status() $$, '42501', null, 'superadmin sem MFA não abre o estado da plataforma');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a1', 'aal2');
select ok((select platform_status() ?& array['modules', 'jobs', 'vault', 'security']), 'superadmin com MFA vê módulos, agendamentos, Vault e segurança');
select is((select count(*)::int from jsonb_array_elements(platform_status() -> 'vault') e where jsonb_typeof(e) <> 'string'), 0, 'Vault: só nomes, nunca valores');
reset role;
update studio_settings set price_per_image_usd = 0;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a1', 'aal2');
select is((platform_status() #>> '{modules,studio,prices_set}')::boolean, false, 'preço zerado aparece como não informado');

-- ======================================================== registro de downloads
select pg_temp.act_as('00000000-0000-0000-0009-0000000000b1');
select lives_ok($$ insert into download_events (content_type, content_id) values ('document_version', '41000000-0000-0000-0009-000000000001') $$, 'franqueado registra download de documento visível');
select throws_ok($$ insert into download_events (content_type, content_id) values ('document_version', '41000000-0000-0000-0009-000000000002') $$, '42501', null, 'não registra download de documento de outra franquia');
select throws_ok($$ insert into download_events (user_id, content_type, content_id) values ('00000000-0000-0000-0009-0000000000c1', 'document_version', '41000000-0000-0000-0009-000000000001') $$, '42501', null, 'não registra em nome de outra pessoa');
select throws_ok($$ select count(*) from download_events $$, '42501', null, 'franqueado não lê o registro de downloads');

-- ======================================================== busca global
select pg_temp.act_as('00000000-0000-0000-0009-0000000000b1');
select is((select array_agg(title order by title) from global_search('zebrafrita', 'portal')), array['Curso de atendimento', 'Manual Zebrafrita de operação'],
  'titular A acha o próprio documento e o curso (inclusive pela descrição), nunca o documento de B nem o rascunho');
select is((select count(*)::int from global_search('zebrafrita', 'admin')), 2, 'pedir a área do painel não amplia o que o franqueado vê');
select is((select count(*)::int from global_search('ZEBRAFRITA DE OPERACAO', 'portal')), 1, 'sem diferença de maiúsculas e acentos');
select is((select count(*)::int from global_search('z', 'portal')), 0, 'termo com menos de 2 letras não busca');
select is((select count(*)::int from global_search('%', 'portal')), 0, 'curingas do LIKE são tratados como texto');
select is((select link from global_search('manual zebrafrita', 'portal')), '/portal/documentos/40000000-0000-0000-0009-000000000001', 'link do portal');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000c1');
select is((select array_agg(title order by title) from global_search('zebrafrita', 'portal')), array['Curso de atendimento', 'Tabela Zebrafrita exclusiva B'], 'titular B só vê o dele');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a3', 'aal2');
select is((select count(*)::int from global_search('zebrafrita', 'admin') where kind = 'document'), 3, 'marketing no painel acha também o rascunho');
select is((select link from global_search('rascunho zebrafrita', 'admin')), '/admin/documentos/40000000-0000-0000-0009-000000000003', 'link do painel');

-- ======================================================== preferências de notificação
select pg_temp.act_as('00000000-0000-0000-0009-0000000000b1');
select lives_ok($$ insert into notification_preferences (category, inbox_enabled) values ('documentos', false), ('marketing', false) $$, 'titular desliga categorias informativas');
select throws_ok($$ insert into notification_preferences (category, inbox_enabled) values ('atendimento', false) $$, '23514', null, 'atendimento não pode ser desligado');
select throws_ok($$ insert into notification_preferences (user_id, category, inbox_enabled) values ('00000000-0000-0000-0009-0000000000c1', 'conecta', false) $$, '42501', null, 'não altera preferência de outra pessoa');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000c1');
select is((select count(*)::int from notification_preferences), 0, 'não lê preferências de outra pessoa');

reset role;
select authz.notify('00000000-0000-0000-0009-0000000000b1', 'campaign:40000000-0000-0000-0009-0000000000ff', 'Nova campanha', null, null);
select authz.notify('00000000-0000-0000-0009-0000000000b1', 'document:41000000-0000-0000-0009-000000000001', 'Documento atualizado', null, null);
select authz.notify('00000000-0000-0000-0009-0000000000b1', 'document:41000000-0000-0000-0009-000000000002', 'Leitura obrigatória', null, null);
select authz.notify('00000000-0000-0000-0009-0000000000b1', 'ticket:40000000-0000-0000-0009-0000000000ff:reply:1', 'Resposta no chamado', null, null);
select authz.notify('00000000-0000-0000-0009-0000000000b1', 'course:60000000-0000-0000-0009-000000000001', 'Novo curso', null, null);
select is((select array_agg(split_part(event_key, ':', 1) order by event_key) from notifications where user_id = '00000000-0000-0000-0009-0000000000b1'),
  array['course', 'document', 'ticket'], 'caixa recebe curso, leitura obrigatória e chamado; campanha e documento informativo foram pulados');
select is((select event_key from notifications where user_id = '00000000-0000-0000-0009-0000000000b1' and event_key like 'document:%'),
  'document:41000000-0000-0000-0009-000000000002', 'leitura obrigatória chega mesmo com Documentos desligado');
select is((select count(*)::int from notification_deliveries where user_id = '00000000-0000-0000-0009-0000000000b1' and status = 'skipped_preference'), 2, 'pulos ficam no registro de entrega');
select is((select count(*)::int from notification_deliveries where user_id = '00000000-0000-0000-0009-0000000000b1' and status = 'delivered'), 3, 'entregas ficam no registro');
select authz.notify('00000000-0000-0000-0009-0000000000b1', 'campaign:40000000-0000-0000-0009-0000000000ff', 'Nova campanha', null, null);
select is((select count(*)::int from notification_deliveries where user_id = '00000000-0000-0000-0009-0000000000b1'), 5, 'evento repetido não duplica o registro');

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0009-0000000000b1');
select is((select count(*)::int from notification_deliveries), 5, 'titular lê o próprio registro de entrega');
select throws_ok($$ select * from admin_notification_history(30) $$, '42501', null, 'franqueado não abre o histórico do painel');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000c1');
select is((select count(*)::int from notification_deliveries), 0, 'não lê o registro de outra pessoa');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a3', 'aal2');
select throws_ok($$ select * from admin_notification_history(30) $$, '42501', null, 'marketing não abre o histórico do painel');
select pg_temp.act_as('00000000-0000-0000-0009-0000000000a2', 'aal2');
select is((select skipped from admin_notification_history(30) where event_key = 'campaign:40000000-0000-0000-0009-0000000000ff'), 1, 'gestor vê o histórico agregado com pulos');
select is((select delivered from admin_notification_history(30) where event_key = 'document:41000000-0000-0000-0009-000000000002'), 1, 'gestor vê entregas por evento');

select * from finish();
rollback;
