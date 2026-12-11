-- P4 · Boi IA: ACL na recuperação (documento, artigo, aula), revogação remove do índice, conversas privadas,
-- configuração restrita, orçamento e limite diário atômicos, gravação do índice só pelo servidor.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

create function pg_temp.act_as(p_uid uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
$$;
-- Vetor unitário no eixo n (embeddings sintéticos e determinísticos para o teste).
create function pg_temp.vec(n int) returns extensions.vector language sql immutable as $$
  select (select array_agg(case when i = n then 1.0 else 0.0 end order by i) from generate_series(1, 1536) i)::real[]::extensions.vector
$$;
grant execute on function pg_temp.vec(int) to authenticated;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0004-0000000000a1', 'p4.super@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0004-0000000000b1', 'p4.titular.a@teste.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0004-0000000000c1', 'p4.titular.b@teste.local', 'authenticated', 'authenticated');
insert into franchises (id, name) values ('20000000-0000-0000-0004-00000000000a', 'P4 A'), ('20000000-0000-0000-0004-00000000000b', 'P4 B');
insert into memberships (user_id, franchise_id, role_id, status) values
  ('00000000-0000-0000-0004-0000000000a1', null, (select id from roles where key = 'superadmin'), 'active'),
  ('00000000-0000-0000-0004-0000000000b1', '20000000-0000-0000-0004-00000000000a', (select id from roles where key = 'titular'), 'active'),
  ('00000000-0000-0000-0004-0000000000c1', '20000000-0000-0000-0004-00000000000b', (select id from roles where key = 'titular'), 'active');

-- Documento privado da franquia A, com versão vigente v1 indexada (como faria a Edge Function, via service role).
insert into documents (id, title, status) values ('70000000-0000-0000-0004-000000000001', 'Manual privado A', 'draft');
insert into document_versions (id, document_id, version, storage_path, file_name, mime, size_bytes) values
  ('71000000-0000-0000-0004-000000000001', '70000000-0000-0000-0004-000000000001', 1, '70000000-0000-0000-0004-000000000001/x/a.pdf', 'a.pdf', 'application/pdf', 10),
  ('71000000-0000-0000-0004-000000000002', '70000000-0000-0000-0004-000000000001', 2, '70000000-0000-0000-0004-000000000001/y/a.pdf', 'a.pdf', 'application/pdf', 10);
update documents set status = 'published', current_version_id = '71000000-0000-0000-0004-000000000001' where id = '70000000-0000-0000-0004-000000000001';
insert into content_audiences (content_type, content_id, kind, target_id) values ('document', '70000000-0000-0000-0004-000000000001', 'franchise', '20000000-0000-0000-0004-00000000000a');
insert into knowledge_chunks (source_type, source_id, document_version_id, chunk_index, page, content, embedding, embedding_model) values
  ('document', '70000000-0000-0000-0004-000000000001', '71000000-0000-0000-0004-000000000001', 0, 3, 'Prazo de reembolso: 7 dias.', pg_temp.vec(1), 'teste');
-- Artigo para toda a rede.
insert into knowledge_articles (id, title, body, status) values ('72000000-0000-0000-0004-000000000001', 'Horário do suporte', 'O suporte atende de segunda a sexta.', 'published');
insert into content_audiences (content_type, content_id, kind) values ('article', '72000000-0000-0000-0004-000000000001', 'all');
insert into knowledge_chunks (source_type, source_id, chunk_index, content, embedding, embedding_model) values
  ('article', '72000000-0000-0000-0004-000000000001', 0, 'O suporte atende de segunda a sexta.', pg_temp.vec(2), 'teste');

set local role authenticated;

-- ======================================================== ACL na recuperação
select pg_temp.act_as('00000000-0000-0000-0004-0000000000b1');
select is((select count(*)::int from match_knowledge(pg_temp.vec(1), 6, 0.5)), 1, 'titular A recupera o trecho do documento da sua franquia');
select results_eq($$ select title, version, page from match_knowledge(pg_temp.vec(1), 6, 0.5) $$, $$ values ('Manual privado A'::text, 1, 3) $$, 'citação traz documento, versão e página');
select is((select count(*)::int from match_knowledge(pg_temp.vec(2), 6, 0.5)), 1, 'artigo para toda a rede é recuperado');
select is((select count(*)::int from match_knowledge(pg_temp.vec(1), 6, 0.99, 'document', '72000000-0000-0000-0004-000000000001')), 0, 'escopo por fonte restringe a busca');

select pg_temp.act_as('00000000-0000-0000-0004-0000000000c1');
select is((select count(*)::int from match_knowledge(pg_temp.vec(1), 12, 0) where source_id = '70000000-0000-0000-0004-000000000001'), 0, 'titular B não recupera o documento de A');
select is((select count(*)::int from match_knowledge(pg_temp.vec(2), 12, 0.5) where source_id = '72000000-0000-0000-0004-000000000001'), 1, 'titular B recupera o artigo geral');
select is((select count(*)::int from knowledge_chunks where source_type = 'document'), 0, 'titular B não lê trechos de A nem por SELECT direto');
select throws_ok($$ insert into knowledge_chunks (source_type, source_id, chunk_index, content, embedding, embedding_model)
  values ('article', '72000000-0000-0000-0004-000000000001', 9, 'injetado', pg_temp.vec(3), 'x') $$, '42501', null, 'usuário não grava no índice');
select is(can_index_source('document', '70000000-0000-0000-0004-000000000001'), false, 'franqueado não pode indexar');
select throws_ok($$ select * from ai_knowledge_status() $$, '42501', null, 'franqueado não vê o painel da base');
select is((select count(*)::int from ai_settings), 0, 'franqueado não lê a configuração');
select throws_ok($$ select ai_reserve('00000000-0000-0000-0004-0000000000c1', 0) $$, '42501', null, 'reserva de orçamento só pelo servidor');

-- ======================================================== revogação remove do índice
reset role;
update documents set current_version_id = '71000000-0000-0000-0004-000000000002' where id = '70000000-0000-0000-0004-000000000001';
select is((select count(*)::int from knowledge_chunks where document_version_id = '71000000-0000-0000-0004-000000000001'), 0, 'nova versão vigente remove os trechos da versão anterior');
insert into knowledge_chunks (source_type, source_id, document_version_id, chunk_index, content, embedding, embedding_model) values
  ('document', '70000000-0000-0000-0004-000000000001', '71000000-0000-0000-0004-000000000002', 0, 'Prazo de reembolso: 10 dias.', pg_temp.vec(1), 'teste');
update documents set status = 'archived' where id = '70000000-0000-0000-0004-000000000001';
select is((select count(*)::int from knowledge_chunks where source_id = '70000000-0000-0000-0004-000000000001'), 0, 'arquivar o documento remove todo o seu índice');
update knowledge_articles set body = 'O suporte atende de segunda a sábado.' where id = '72000000-0000-0000-0004-000000000001';
select is((select count(*)::int from knowledge_chunks where source_id = '72000000-0000-0000-0004-000000000001'), 0, 'editar o artigo invalida o índice antigo');
-- Defesa em profundidade: um trecho de versão não vigente que sobrar no índice nunca é retornado.
update documents set status = 'published' where id = '70000000-0000-0000-0004-000000000001';
insert into knowledge_chunks (source_type, source_id, document_version_id, chunk_index, content, embedding, embedding_model) values
  ('document', '70000000-0000-0000-0004-000000000001', '71000000-0000-0000-0004-000000000001', 5, 'versão antiga', pg_temp.vec(4), 'teste');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0004-0000000000b1');
select is((select count(*)::int from match_knowledge(pg_temp.vec(4), 6, 0.5)), 0, 'trecho de versão não vigente nunca é recuperado');

-- ======================================================== conversas privadas
insert into ai_conversations (id, title) values ('73000000-0000-0000-0004-000000000001', 'Minha dúvida');
reset role;
insert into ai_messages (conversation_id, user_id, role, content) values
  ('73000000-0000-0000-0004-000000000001', '00000000-0000-0000-0004-0000000000b1', 'user', 'pergunta privada'),
  ('73000000-0000-0000-0004-000000000001', '00000000-0000-0000-0004-0000000000b1', 'assistant', 'resposta');
set local role authenticated;
select is((select count(*)::int from ai_messages where conversation_id = '73000000-0000-0000-0004-000000000001'), 2, 'autor lê a própria conversa');
select lives_ok($$ select ai_set_feedback((select id from ai_messages where role = 'assistant' and conversation_id = '73000000-0000-0000-0004-000000000001'), 1::smallint) $$, 'autor avalia a resposta');
select throws_ok($$ insert into ai_messages (conversation_id, user_id, role, content) values ('73000000-0000-0000-0004-000000000001', '00000000-0000-0000-0004-0000000000b1', 'assistant', 'forjada') $$,
  '42501', null, 'usuário não forja mensagens do assistente');
select pg_temp.act_as('00000000-0000-0000-0004-0000000000c1');
select is((select count(*)::int from ai_conversations where id = '73000000-0000-0000-0004-000000000001'), 0, 'outro franqueado não vê a conversa');
select is((select count(*)::int from ai_messages where conversation_id = '73000000-0000-0000-0004-000000000001'), 0, 'outro franqueado não lê as mensagens');
select throws_ok($$ select ai_set_feedback((select id from ai_messages limit 1), 1::smallint) $$, 'P0002', null, 'outro franqueado não avalia mensagem alheia');
select pg_temp.act_as('00000000-0000-0000-0004-0000000000a1', 'aal2');
select is((select count(*)::int from ai_messages where conversation_id = '73000000-0000-0000-0004-000000000001'), 0, 'superadmin não lê conversas privadas');
select ok((select positive from ai_feedback_summary()) >= 1, 'painel vê só o agregado de feedback (inclui a avaliação registrada)');

-- ======================================================== configuração e orçamento
select pg_temp.act_as('00000000-0000-0000-0004-0000000000a1');
select is((select count(*)::int from ai_settings), 0, 'superadmin sem MFA (aal1) não lê a configuração');
select pg_temp.act_as('00000000-0000-0000-0004-0000000000a1', 'aal2');
select lives_ok($$ update ai_settings set enabled = true, user_daily_messages = 2, monthly_budget_usd = 1 $$, 'superadmin com MFA configura');
select is(can_index_source('document', '70000000-0000-0000-0004-000000000001'), true, 'superadmin pode indexar documento publicado');
select is((select count(*)::int from ai_knowledge_status() where source_id = '72000000-0000-0000-0004-000000000001' and chunks = 0), 1, 'painel mostra artigo pendente de reindexação');

reset role;
set local role service_role;
select lives_ok($$ select ai_reserve('00000000-0000-0000-0004-0000000000b1', 0.10) $$, 'reserva 1');
select lives_ok($$ select ai_finalize((select id from ai_usage_events where user_id = '00000000-0000-0000-0004-0000000000b1' and status = 'reserved' limit 1), 'succeeded', 'm', 10, 5, 0.40, 100) $$, 'finaliza com custo real');
select lives_ok($$ select ai_reserve('00000000-0000-0000-0004-0000000000b1', 0.10) $$, 'reserva 2');
select throws_ok($$ select ai_reserve('00000000-0000-0000-0004-0000000000b1', 0.10) $$, 'P0001', 'Limite diário de perguntas atingido', 'limite diário respeitado');
select throws_ok($$ select ai_reserve('00000000-0000-0000-0004-0000000000c1', 0.60) $$, 'P0001', 'Orçamento mensal de IA atingido', 'orçamento mensal respeitado (reservas contam)');
update ai_settings set enabled = false;
select throws_ok($$ select ai_reserve('00000000-0000-0000-0004-0000000000c1', 0) $$, 'P0001', 'Boi IA desativado pela franqueadora', 'IA desligada recusa novas perguntas');
reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0004-0000000000b1');
select results_eq($$ select enabled, daily_limit, used_today from ai_status() $$, $$ values (false, 2, 2) $$, 'status mostra limite e uso do dia sem expor configuração');

-- ======================================================== aulas (tutor do Boi Ensina)
reset role;
insert into courses (id, title, status) values ('74000000-0000-0000-0004-000000000001', 'Curso P4 A', 'published');
insert into content_audiences (content_type, content_id, kind, target_id) values ('course', '74000000-0000-0000-0004-000000000001', 'franchise', '20000000-0000-0000-0004-00000000000a');
insert into course_modules (id, course_id, title) values ('75000000-0000-0000-0004-000000000001', '74000000-0000-0000-0004-000000000001', 'Módulo 1');
insert into lessons (id, course_id, module_id, title, content) values
  ('76000000-0000-0000-0004-000000000001', '74000000-0000-0000-0004-000000000001', '75000000-0000-0000-0004-000000000001', 'Aula 1', 'Cumprimente o cliente.');
insert into knowledge_chunks (source_type, source_id, chunk_index, content, embedding, embedding_model) values
  ('lesson', '76000000-0000-0000-0004-000000000001', 0, 'Cumprimente o cliente.', pg_temp.vec(5), 'teste');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0004-0000000000b1');
select is((select count(*)::int from match_knowledge(pg_temp.vec(5), 6, 0.5) where source_id = '76000000-0000-0000-0004-000000000001'), 1, 'titular A recupera a aula do curso da sua audiência');
select is((select count(*)::int from match_knowledge(pg_temp.vec(5), 6, 0.5, 'course', '74000000-0000-0000-0004-000000000001')), 1, 'escopo do curso recupera as aulas dele');
select pg_temp.act_as('00000000-0000-0000-0004-0000000000c1');
select is((select count(*)::int from match_knowledge(pg_temp.vec(5), 6, 0) where source_id = '76000000-0000-0000-0004-000000000001'), 0, 'titular B não recupera aula de curso fora da sua audiência');
reset role;
update lessons set content = 'Cumprimente o cliente pelo nome.' where id = '76000000-0000-0000-0004-000000000001';
select is((select count(*)::int from knowledge_chunks where source_id = '76000000-0000-0000-0004-000000000001'), 0, 'editar a aula invalida o índice antigo');
insert into knowledge_chunks (source_type, source_id, chunk_index, content, embedding, embedding_model) values
  ('lesson', '76000000-0000-0000-0004-000000000001', 0, 'Cumprimente o cliente pelo nome.', pg_temp.vec(5), 'teste');
update courses set status = 'archived' where id = '74000000-0000-0000-0004-000000000001';
select is((select count(*)::int from knowledge_chunks where source_id = '76000000-0000-0000-0004-000000000001'), 0, 'despublicar o curso remove as aulas do índice');

reset role;
select ok(not has_function_privilege('authenticated', 'public.match_knowledge_eval(extensions.vector, integer, real)', 'execute')
  and not has_function_privilege('anon', 'public.match_knowledge_eval(extensions.vector, integer, real)', 'execute')
  and has_function_privilege('service_role', 'public.match_knowledge_eval(extensions.vector, integer, real)', 'execute'),
  'busca de avaliação (base inteira) executável somente pelo service_role');

select * from finish();
rollback;
