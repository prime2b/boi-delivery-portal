-- P2 · Testes de autorização e regras: Documentos, Marketing, Boi Conecta e Atendimento (PRD §11).
-- Independentes de outros dados do banco: contagens limitadas às fixtures.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0002-0000000000a1', 'p2.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0002-0000000000a2', 'p2.mkt@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0002-0000000000a3', 'p2.atend@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0002-0000000000b1', 'p2.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0002-0000000000c1', 'p2.titular.b@teste.local', 'authenticated', 'authenticated');
insert into regions (id, name) values ('10000000-0000-0000-0002-000000000001', 'P2 R1'), ('10000000-0000-0000-0002-000000000002', 'P2 R2');
insert into franchises (id, name, region_id) values
  ('20000000-0000-0000-0002-00000000000a', 'P2 A', '10000000-0000-0000-0002-000000000001'),
  ('20000000-0000-0000-0002-00000000000b', 'P2 B', '10000000-0000-0000-0002-000000000002');
insert into memberships (user_id, franchise_id, role_id, status) values
  ('00000000-0000-0000-0002-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('00000000-0000-0000-0002-0000000000a2', null, (select id from roles where key = 'marketing'), 'active'),
  ('00000000-0000-0000-0002-0000000000a3', null, (select id from roles where key = 'atendimento'), 'active'),
  ('00000000-0000-0000-0002-0000000000b1', '20000000-0000-0000-0002-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('00000000-0000-0000-0002-0000000000c1', '20000000-0000-0000-0002-00000000000b', (select id from roles where key = 'titular'), 'active');
insert into staff_departments (user_id, department_id) values ('00000000-0000-0000-0002-0000000000a3', (select id from departments where name = 'Suporte à rede'));
insert into storage.objects (bucket_id, name) values
  ('documents', '30000000-0000-0000-0002-000000000001/v1/manual.pdf'),
  ('documents', '30000000-0000-0000-0002-000000000001/v2/manual.pdf'),
  ('campaigns', '40000000-0000-0000-0002-000000000001/x/peca.png');

set local role authenticated;

-- ============================================================ DOCUMENTOS
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select throws_ok($$ insert into documents (title) values ('hack') $$, '42501', null, 'franqueado não cria documento');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2'); -- marketing (content.edit)
select lives_ok($$ insert into documents (id, title) values ('30000000-0000-0000-0002-000000000001', 'Manual de operação') $$, 'marketing cria documento (rascunho)');
select lives_ok($$ insert into content_audiences (content_type, content_id, kind, target_id) values ('document', '30000000-0000-0000-0002-000000000001', 'franchise', '20000000-0000-0000-0002-00000000000a') $$, 'marketing define audiência (franquia A)');
select lives_ok($$ select add_document_version('30000000-0000-0000-0002-000000000001', '30000000-0000-0000-0002-000000000001/v1/manual.pdf', 'manual.pdf', 'application/pdf', 1000) $$, 'marketing registra versão 1');
select throws_ok($$ select add_document_version('30000000-0000-0000-0002-000000000001', 'outro/caminho.pdf', 'x.pdf', 'application/pdf', 10) $$, '22023', null, 'caminho fora do documento é recusado');
select throws_ok($$ select add_document_version('30000000-0000-0000-0002-000000000001', '30000000-0000-0000-0002-000000000001/v2/manual.pdf', 'x.exe', 'application/x-msdownload', 10) $$, '22023', null, 'tipo de arquivo não permitido é recusado');
select throws_ok($$ select publish_document('30000000-0000-0000-0002-000000000001', (select id from document_versions where version = 1 and document_id = '30000000-0000-0000-0002-000000000001')) $$, '42501', null, 'marketing sem content.publish não publica');
select throws_ok($$ update document_versions set file_name = 'troca.pdf' $$, '42501', null, 'versão é imutável (sem update)');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from documents where id = '30000000-0000-0000-0002-000000000001'), 0, 'rascunho invisível ao franqueado');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select lives_ok($$ select publish_document('30000000-0000-0000-0002-000000000001', (select id from document_versions where version = 1 and document_id = '30000000-0000-0000-0002-000000000001')) $$, 'superadmin publica v1');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from documents where id = '30000000-0000-0000-0002-000000000001'), 1, 'titular A vê o documento publicado');
select lives_ok($$ select confirm_document_read((select current_version_id from documents where id = '30000000-0000-0000-0002-000000000001')) $$, 'titular A confirma leitura da v1');
select is((select count(*)::int from storage.objects where bucket_id = 'documents' and name like '30000000-0000-0000-0002-000000000001/v1/%'), 1, 'titular A acessa o arquivo da versão vigente');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select is((select count(*)::int from documents where id = '30000000-0000-0000-0002-000000000001'), 0, 'titular B não vê documento da franquia A');
select is((select count(*)::int from document_versions where document_id = '30000000-0000-0000-0002-000000000001'), 0, 'titular B não vê versões');
select is((select count(*)::int from storage.objects where bucket_id = 'documents' and name like '30000000-0000-0000-0002-000000000001/%'), 0, 'titular B não acessa arquivos (Storage)');
select throws_ok($$ select confirm_document_read((select v.id from document_versions v where v.document_id = '30000000-0000-0000-0002-000000000001' limit 1)) $$, '42501', null, 'titular B não confirma leitura alheia');

-- nova versão com leitura obrigatória
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select lives_ok($$ select add_document_version('30000000-0000-0000-0002-000000000001', '30000000-0000-0000-0002-000000000001/v2/manual.pdf', 'manual-v2.pdf', 'application/pdf', 2000, current_date, true) $$, 'marketing registra v2 (leitura obrigatória)');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select lives_ok($$ select publish_document('30000000-0000-0000-0002-000000000001', (select id from document_versions where version = 2 and document_id = '30000000-0000-0000-0002-000000000001')) $$, 'superadmin publica v2');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select results_eq($$ select version from document_versions where document_id = '30000000-0000-0000-0002-000000000001' $$, $$ values (2) $$, 'franqueado vê somente a versão vigente (v2)');
select is((select count(*)::int from storage.objects where bucket_id = 'documents' and name like '30000000-0000-0000-0002-000000000001/v1/%'), 0, 'arquivo da versão antiga deixa de ser acessível');
select is((select count(*)::int from document_reads r join document_versions v on v.id = r.document_version_id where v.version = 2 and r.user_id = '00000000-0000-0000-0002-0000000000b1'), 0, 'leitura é por versão: v2 ainda não confirmada');
select ok(exists (select 1 from notifications where title like 'Leitura obrigatória: Manual de operação'), 'titular A recebe notificação de leitura obrigatória');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select is((select count(*)::int from notifications where title like '%Manual de operação%'), 0, 'titular B não é notificado');

-- ============================================================ MARKETING
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select lives_ok($$ insert into campaigns (id, title, audience_type) values ('40000000-0000-0000-0002-000000000001', 'Campanha R1', 'B2C') $$, 'marketing cria campanha');
select lives_ok($$ insert into campaign_assets (campaign_id, title, storage_path, file_name, mime, size_bytes) values ('40000000-0000-0000-0002-000000000001', 'Feed', '40000000-0000-0000-0002-000000000001/x/peca.png', 'peca.png', 'image/png', 100) $$, 'marketing adiciona peça');
select throws_ok($$ insert into campaign_assets (campaign_id, title, storage_path, file_name, mime, size_bytes) values ('40000000-0000-0000-0002-000000000001', 'x', 'outra/peca.png', 'p.png', 'image/png', 1) $$, '23514', null, 'peça fora da pasta da campanha é recusada');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select throws_ok($$ select publish_campaign('40000000-0000-0000-0002-000000000001') $$, '22023', null, 'publicar sem audiência é recusado');
insert into content_audiences (content_type, content_id, kind, target_id) values ('campaign', '40000000-0000-0000-0002-000000000001', 'region', '10000000-0000-0000-0002-000000000001');
select lives_ok($$ select publish_campaign('40000000-0000-0000-0002-000000000001') $$, 'superadmin publica para a região 1');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from campaigns where id = '40000000-0000-0000-0002-000000000001'), 1, 'franquia da região 1 vê a campanha');
select is((select count(*)::int from storage.objects where bucket_id = 'campaigns' and name like '40000000-0000-0000-0002-000000000001/%'), 1, 'e acessa a peça');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select is((select count(*)::int from campaigns where id = '40000000-0000-0000-0002-000000000001'), 0, 'franquia da região 2 não vê');
select is((select count(*)::int from storage.objects where bucket_id = 'campaigns' and name like '40000000-0000-0000-0002-000000000001/%'), 0, 'nem a peça');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select lives_ok($$ update campaigns set starts_at = now() - interval '10 days', ends_at = now() - interval '1 day' where id = '40000000-0000-0000-0002-000000000001' $$, 'vigência encerrada');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from campaigns where id = '40000000-0000-0000-0002-000000000001'), 0, 'campanha fora da vigência some para o franqueado');

-- ============================================================ BOI CONECTA
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select throws_ok($$ select save_feed_draft(null, 'Post do franqueado', 'texto qualquer', 'comunicado', null, null, false) $$, '42501', null, 'franqueado não cria post (RPC)');
select throws_ok($$ insert into feed_posts (status) values ('published') $$, '42501', null, 'franqueado não cria post (tabela)');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
create temporary table _p (id uuid) on commit drop;
grant all on _p to authenticated;
insert into _p select save_feed_draft(null, 'Comunicado de dezembro', 'Texto oficial da franqueadora.', 'comunicado', null, null, true);
select is((select status from feed_posts where id = (select id from _p)), 'draft', 'rascunho criado');
insert into content_audiences (content_type, content_id, kind) select 'feed_post', id, 'all' from _p;
select lives_ok($$ select submit_feed_post((select id from _p)) $$, 'enviado para revisão');
select throws_ok($$ select review_feed_post((select id from _p), 'approved') $$, '42501', null, 'marketing não aprova');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select lives_ok($$ select review_feed_post((select id from _p), 'approved') $$, 'superadmin aprova a versão');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select lives_ok($$ select save_feed_draft((select id from _p), 'Comunicado de dezembro (ajustado)', 'Texto revisado.', 'comunicado', null, null, true) $$, 'edição após aprovação');
select is((select status || ':' || coalesce(approved_version_id::text, 'null') from feed_posts where id = (select id from _p)), 'draft:null', 'edição invalida a aprovação');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select throws_ok($$ select publish_feed_post((select id from _p)) $$, '22023', null, 'não publica sem nova aprovação');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select lives_ok($$ select submit_feed_post((select id from _p)) $$, 'reenviado');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select lives_ok($$ select review_feed_post((select id from _p), 'approved') $$, 'aprovado novamente');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from feed_posts where id = (select id from _p)), 0, 'aprovado mas não publicado: invisível ao franqueado');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select lives_ok($$ select publish_feed_post((select id from _p)) $$, 'superadmin publica');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select is((select count(*)::int from feed_posts where id = (select id from _p)), 1, 'publicado para toda a rede: titular B vê');
select results_eq($$ select title from feed_post_versions where post_id = (select id from _p) $$, $$ values ('Comunicado de dezembro (ajustado)'::text) $$, 'franqueado vê só a versão publicada');
select is((select count(*)::int from notifications where title = 'Leitura obrigatória: Comunicado de dezembro (ajustado)'), 1, 'notificação única de leitura obrigatória');
select lives_ok($$ select confirm_feed_read((select published_version_id from feed_posts where id = (select id from _p))) $$, 'titular B confirma leitura');

-- nova edição de post publicado: o franqueado continua vendo a versão publicada
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select lives_ok($$ select save_feed_draft((select id from _p), 'Versão nova em revisão', 'Texto novo.', 'comunicado', null, null, false) $$, 'edição de post já publicado');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select results_eq($$ select title from feed_post_versions where post_id = (select id from _p) $$, $$ values ('Comunicado de dezembro (ajustado)'::text) $$, 'rascunho novo não vaza: segue a versão publicada');

-- agendamento
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
create temporary table _s (id uuid) on commit drop;
grant all on _s to authenticated;
insert into _s select save_feed_draft(null, 'Agendado para amanhã', 'Conteúdo agendado.', 'sazonal', null, null, false);
insert into content_audiences (content_type, content_id, kind) select 'feed_post', id, 'all' from _s;
select lives_ok($$ select submit_feed_post((select id from _s)) $$, 'agendado: enviado');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000a1', 'aal2');
select lives_ok($$ select review_feed_post((select id from _s), 'approved') $$, 'agendado: aprovado');
select lives_ok($$ select publish_feed_post((select id from _s), now() + interval '1 day') $$, 'agendado para amanhã');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from feed_posts where id = (select id from _s)), 0, 'agendado ainda não visível');
reset role;
update feed_posts set publish_at = now() - interval '1 minute' where id = (select id from _s);
select is(authz.publish_due_feed_posts(), 1, 'agendador efetiva a publicação no horário');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select status from feed_posts where id = (select id from _s)), 'published', 'agendado publicado e visível');

-- ============================================================ ATENDIMENTO
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
create temporary table _t (id uuid) on commit drop;
grant all on _t to authenticated;
select throws_ok($$ select create_ticket('20000000-0000-0000-0002-00000000000b', (select id from ticket_categories where name = 'Dúvida operacional'), 'Chamado na franquia B', 'texto') $$, '42501', null, 'titular A não abre chamado em nome da franquia B');
insert into _t select create_ticket('20000000-0000-0000-0002-00000000000a', (select id from ticket_categories where name = 'Dúvida operacional'), 'Dúvida sobre credenciamento', 'Como credenciar um açougue?', 'alta');
select ok((select resolution_due_at > first_response_due_at from tickets where id = (select id from _t)), 'SLA calculado (resposta e resolução)');
select throws_ok($$ select reply_ticket((select id from _t), 'tentando nota interna', true) $$, '42501', null, 'solicitante não cria nota interna');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select is((select count(*)::int from tickets where id = (select id from _t)), 0, 'titular B não vê o chamado de A');
select throws_ok($$ select reply_ticket((select id from _t), 'intruso') $$, '42501', null, 'titular B não responde chamado de A');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a2', 'aal2');
select is((select count(*)::int from tickets where id = (select id from _t)), 0, 'marketing (sem tickets.manage) não vê chamados');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000a3', 'aal2');
select is((select count(*)::int from tickets where id = (select id from _t)), 1, 'atendimento do departamento vê o chamado');
select lives_ok($$ select reply_ticket((select id from _t), 'Nota interna: verificar contrato.', true) $$, 'atendente registra nota interna');
select lives_ok($$ select reply_ticket((select id from _t), 'Olá! Envie o CNPJ do estabelecimento.') $$, 'atendente responde');
select lives_ok($$ select change_ticket_status((select id from _t), 'resolvido') $$, 'atendente resolve');

select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from ticket_messages where ticket_id = (select id from _t)), 2, 'solicitante vê 2 mensagens (nota interna oculta)');
select is((select count(*)::int from ticket_messages where ticket_id = (select id from _t) and internal), 0, 'nenhuma nota interna visível ao solicitante');
select ok(exists (select 1 from notifications where title like 'Resposta no chamado #%'), 'solicitante notificado da resposta');
select lives_ok($$ select rate_ticket((select id from _t), 5, 'Ótimo atendimento') $$, 'solicitante avalia');
select pg_temp.act_as('00000000-0000-0000-0002-0000000000c1');
select throws_ok($$ select rate_ticket((select id from _t), 1) $$, '42501', null, 'outro franqueado não avalia');

-- revogação corta o acesso ao chamado
reset role;
update memberships set status = 'revoked' where user_id = '00000000-0000-0000-0002-0000000000b1';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0002-0000000000b1');
select is((select count(*)::int from tickets where id = (select id from _t)), 0, 'solicitante revogado perde acesso ao chamado');
select is((select count(*)::int from documents where id = '30000000-0000-0000-0002-000000000001'), 0, 'e aos documentos');

select * from finish();
rollback;
